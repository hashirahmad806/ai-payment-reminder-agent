from datetime import date, timedelta
import json

from fastapi.testclient import TestClient
import httpx
from langchain_core.messages import AIMessage, AIMessageChunk, ToolMessage
from pydantic import SecretStr
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.config.settings import WhatsAppSettings
from app.database.models import Base, Customer, Payment
from app.integrations.whatsapp.client import WhatsAppClient
from app.main import create_app


def _make_memory_db():
    test_engine = create_engine(
        "sqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(bind=test_engine)
    session_factory = sessionmaker(
        bind=test_engine,
        autoflush=False,
        autocommit=False,
        expire_on_commit=False,
    )
    return test_engine, session_factory


def test_lifespan_seeds_from_excel_and_health_endpoints() -> None:
    test_engine, session_factory = _make_memory_db()
    test_app = create_app(
        session_factory=session_factory,
        target_engine=test_engine,
        seed_from_excel=True,
        api_key="",
    )

    with TestClient(test_app) as client:
        root_res = client.get("/")
        assert root_res.status_code == 200
        root_body = root_res.json()
        assert root_body["status"] == "ok"
        assert root_body["docs"] == "/docs"
        assert root_body["api_key_protected"] is False

        health_res = client.get("/health")
        assert health_res.status_code == 200
        assert health_res.json()["status"] == "healthy"
        assert health_res.json()["database"] == "ok"

        customers_res = client.get("/customers")
        assert customers_res.status_code == 200
        assert customers_res.json()["count"] >= 20

        cors_res = client.options(
            "/customers",
            headers={
                "Origin": "http://localhost:5173",
                "Access-Control-Request-Method": "GET",
                "Access-Control-Request-Headers": "X-API-Key",
            },
        )
        assert cors_res.status_code == 200
        assert cors_res.headers.get("access-control-allow-origin") == "*"


def test_api_key_protection_and_reminder_workflow() -> None:
    test_engine, session_factory = _make_memory_db()
    today = date.today()
    with session_factory() as session:
        session.add(
            Customer(
                customer_id="C001",
                full_name="Hashir Ahmad",
                phone="03705105561",
                email="hashir@example.com",
            )
        )
        session.add_all(
            [
                Payment(
                    payment_id="P001",
                    customer_id="C001",
                    invoice_number="INV-100",
                    amount=15000.0,
                    currency="PKR",
                    due_date=today - timedelta(days=1),
                    status="overdue",
                ),
                Payment(
                    payment_id="P002",
                    customer_id="C001",
                    invoice_number="INV-200",
                    amount=20000.0,
                    currency="PKR",
                    due_date=today + timedelta(days=2),
                    status="pending",
                ),
            ]
        )
        session.commit()

    def wa_handler(_request: httpx.Request) -> httpx.Response:
        return httpx.Response(200, json={"messages": [{"id": "wamid.render123"}]})

    wa_client = WhatsAppClient(
        settings=WhatsAppSettings(
            access_token=SecretStr("wa-secret"),
            phone_number_id="123456",
            api_version="v22.0",
        ),
        http_client=httpx.Client(transport=httpx.MockTransport(wa_handler)),
    )

    test_app = create_app(
        session_factory=session_factory,
        target_engine=test_engine,
        whatsapp_client=wa_client,
        seed_from_excel=False,
        api_key="super-secret-api-key",
    )

    with TestClient(test_app) as client:
        # /health remains public for Render health checks; operational routes enforce X-API-Key
        assert client.get("/health").status_code == 200
        assert client.get("/customers").status_code == 401

        headers = {"X-API-Key": "super-secret-api-key"}
        due_res = client.get("/payments/due", params={"reminder_type": "upcoming"}, headers=headers)
        assert due_res.status_code == 200
        assert due_res.json()["count"] == 1
        assert due_res.json()["eligible_payments"][0]["payment_id"] == "P002"

        drafts_res = client.post("/reminders/drafts", json={"upcoming_days": 3}, headers=headers)
        assert drafts_res.status_code == 200
        assert drafts_res.json()["new_reminders"] == 2

        # Approval requires reviewer_confirmed=True
        blocked_approval = client.post(
            "/reminders/1/approval",
            json={"decision": "approved", "reviewer_confirmed": False},
            headers=headers,
        )
        assert blocked_approval.status_code == 400

        ok_approval = client.post(
            "/reminders/2/approval",
            json={"decision": "approved", "reviewer_confirmed": True},
            headers=headers,
        )
        assert ok_approval.status_code == 200
        assert ok_approval.json()["status"] == "approved"

        # Live send targets only approved reminder #2 via mocked Meta API
        send_res = client.post(
            "/reminders/send",
            json={"dry_run": False, "reminder_id": 2},
            headers=headers,
        )
        assert send_res.status_code == 200
        send_body = send_res.json()
        assert send_body["sent"] == 1
        assert send_body["failed"] == 0
        assert send_body["results"][0]["message_id"] == "wamid.render123"

        summary_res = client.get("/reports/summary", headers=headers)
        assert summary_res.status_code == 200
        assert summary_res.json()["reminders_by_status"]["sent"] == 1


def test_agent_chat_endpoint_handles_replies_and_provider_errors(monkeypatch) -> None:
    test_engine, session_factory = _make_memory_db()

    class StubAgent:
        def __init__(self) -> None:
            self.calls = 0

        def invoke(self, inputs, **_kwargs):
            self.calls += 1
            text = inputs["messages"][-1]["content"]
            if text == "parse_fail":
                raise RuntimeError("Parsing failed: tool_use_failed")
            if text == "rate_limit":
                raise RuntimeError("Error code: 413 rate_limit_exceeded")
            return {"messages": [{"role": "assistant", "content": f"Echo: {text}"}]}

    stub_agent = StubAgent()
    app_with_agent = create_app(
        session_factory=session_factory,
        target_engine=test_engine,
        agent=stub_agent,
        seed_from_excel=False,
        api_key="",
    )

    with TestClient(app_with_agent) as client:
        ok = client.post("/agent/chat", json={"instruction": "Status please"})
        assert ok.status_code == 200
        assert ok.json()["reply"] == "Echo: Status please"

        rate = client.post("/agent/chat", json={"instruction": "rate_limit"})
        assert rate.status_code == 429
        assert "Token rate limit reached" in rate.json()["detail"]

        parsed = client.post("/agent/chat", json={"instruction": "parse_fail"})
        assert parsed.status_code == 502
        assert stub_agent.calls >= 3  # includes single automatic retry on parse_fail

    # Unconfigured LLM env returns clean 503 instead of crashing app import
    monkeypatch.setattr("app.config.settings.load_dotenv", lambda *a, **k: False)
    for var in ("OPENAI_API_KEY", "GROQ_API_KEY", "MODEL_PROVIDER"):
        monkeypatch.delenv(var, raising=False)

    unconfigured_app = create_app(
        session_factory=session_factory,
        target_engine=test_engine,
        seed_from_excel=False,
        api_key="",
    )
    with TestClient(unconfigured_app) as client:
        missing_key = client.post("/agent/chat", json={"instruction": "Hello"})
        assert missing_key.status_code == 503


def test_agent_chat_stream_emits_sse_lifecycle_events() -> None:
    test_engine, session_factory = _make_memory_db()

    class StreamingStubAgent:
        def stream(self, _inputs, **_kwargs):
            yield (
                "messages",
                (
                    AIMessageChunk(
                        content="",
                        tool_call_chunks=[
                            {"name": "get_summary_report_tool", "id": "call_1", "index": 0}
                        ],
                    ),
                    {"langgraph_node": "model"},
                ),
            )
            yield (
                "updates",
                {
                    "tools": {
                        "messages": [
                            ToolMessage(
                                content='{"total_reminders": 0}',
                                name="get_summary_report_tool",
                                tool_call_id="call_1",
                            )
                        ]
                    }
                },
            )
            yield ("messages", (AIMessageChunk(content="**Report**\n\n"), {"langgraph_node": "model"}))
            yield ("messages", (AIMessageChunk(content="| Item | Count |\n| --- | --- |\n| Reminders | 0 |"), {"langgraph_node": "model"}))
            yield ("updates", {"model": {"messages": [AIMessage(content="**Report**\n\n| Item | Count |\n| --- | --- |\n| Reminders | 0 |")]}})

    streaming_app = create_app(
        session_factory=session_factory,
        target_engine=test_engine,
        agent=StreamingStubAgent(),
        seed_from_excel=False,
        api_key="",
    )

    with TestClient(streaming_app) as client:
        with client.stream("POST", "/agent/chat/stream", json={"instruction": "Summary"}) as res:
            assert res.status_code == 200
            events = []
            for line in res.iter_lines():
                if line.startswith("data: "):
                    events.append(json.loads(line[6:]))

    event_types = [e["type"] for e in events]
    assert "status" in event_types
    assert "tool_start" in event_types
    assert "tool_done" in event_types
    assert "token" in event_types
    assert event_types[-1] == "done"
    done_event = events[-1]
    assert done_event["tool_count"] == 1
    assert "| Item | Count |" in done_event["reply"]
