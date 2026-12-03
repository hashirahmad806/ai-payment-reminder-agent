from datetime import date, timedelta
import hashlib
import hmac
import json

from fastapi.testclient import TestClient
import httpx
from langchain_core.messages import AIMessage, AIMessageChunk, ToolMessage
from pydantic import SecretStr
from sqlalchemy import create_engine, inspect, text
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.config.settings import WhatsAppSettings
from app.database.models import Base, Customer, Payment, Reminder
from app.integrations.whatsapp.client import WhatsAppClient
from app.main import create_app, ensure_database_ready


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


def test_whatsapp_webhook_verification_and_async_delivery_status_updates(monkeypatch) -> None:
    test_engine, session_factory = _make_memory_db()
    monkeypatch.setenv("WHATSAPP_WEBHOOK_VERIFY_TOKEN", "verify-secret-123")
    monkeypatch.setenv("WHATSAPP_APP_SECRET", "app-secret-xyz")

    with session_factory() as session:
        session.add(Customer(customer_id="C022", full_name="Awais Ahmad", phone="+923294222504", email=None))
        session.add(
            Payment(
                payment_id="P022",
                customer_id="C022",
                invoice_number="INV-2026-022",
                amount=20000.0,
                currency="PKR",
                due_date=date.today() + timedelta(days=1),
                status="pending",
            )
        )
        session.add(
            Reminder(
                customer_id="C022",
                payment_id="P022",
                reminder_type="upcoming",
                status="sent",
                whatsapp_message_id="wamid.async123",
                delivery_status="accepted",
            )
        )
        session.commit()

    webhook_app = create_app(
        session_factory=session_factory,
        target_engine=test_engine,
        seed_from_excel=False,
        api_key="",
    )

    with TestClient(webhook_app) as client:
        # Verification fails on wrong token, succeeds on match
        bad_verify = client.get(
            "/webhooks/whatsapp",
            params={"hub.mode": "subscribe", "hub.verify_token": "wrong", "hub.challenge": "999"},
        )
        assert bad_verify.status_code == 403

        ok_verify = client.get(
            "/webhooks/whatsapp",
            params={"hub.mode": "subscribe", "hub.verify_token": "verify-secret-123", "hub.challenge": "999"},
        )
        assert ok_verify.status_code == 200
        assert ok_verify.text == "999"

        # Invalid HMAC signature rejected
        delivered_payload = json.dumps(
            {
                "object": "whatsapp_business_account",
                "entry": [
                    {
                        "changes": [
                            {
                                "value": {
                                    "statuses": [
                                        {
                                            "id": "wamid.async123",
                                            "status": "delivered",
                                        }
                                    ]
                                }
                            }
                        ]
                    }
                ],
            }
        ).encode("utf-8")

        bad_sig = client.post(
            "/webhooks/whatsapp",
            content=delivered_payload,
            headers={"X-Hub-Signature-256": "sha256=deadbeef"},
        )
        assert bad_sig.status_code == 403

        def sign(raw: bytes) -> str:
            return "sha256=" + hmac.new(b"app-secret-xyz", raw, hashlib.sha256).hexdigest()

        # Valid 'delivered' callback marks delivery_status='delivered'
        ok_deliv = client.post(
            "/webhooks/whatsapp",
            content=delivered_payload,
            headers={"X-Hub-Signature-256": sign(delivered_payload)},
        )
        assert ok_deliv.status_code == 200
        assert ok_deliv.json()["updated"] == 1

        # Async Meta 'failed' callback (131047 outside 24h window) flips reminder to failed with reason
        failed_payload = json.dumps(
            {
                "object": "whatsapp_business_account",
                "entry": [
                    {
                        "changes": [
                            {
                                "value": {
                                    "statuses": [
                                        {
                                            "id": "wamid.async123",
                                            "status": "failed",
                                            "errors": [
                                                {
                                                    "code": 131047,
                                                    "title": "Re-engagement message",
                                                    "error_data": {
                                                        "details": "More than 24 hours have passed since customer replied."
                                                    },
                                                }
                                            ],
                                        }
                                    ]
                                }
                            }
                        ]
                    }
                ],
            }
        ).encode("utf-8")

        ok_fail = client.post(
            "/webhooks/whatsapp",
            content=failed_payload,
            headers={"X-Hub-Signature-256": sign(failed_payload)},
        )
        assert ok_fail.status_code == 200
        assert ok_fail.json()["failed_updates"] == 1

        history_res = client.get("/reminders", params={"status": "failed"})
        assert history_res.status_code == 200
        reminders = history_res.json()["reminders"]
        assert len(reminders) == 1
        assert reminders[0]["whatsapp_message_id"] == "wamid.async123"
        assert reminders[0]["delivery_status"] == "failed"
        assert "131047" in reminders[0]["failure_reason"]


def test_ensure_database_ready_migrates_legacy_reminders_table() -> None:
    legacy_engine = create_engine(
        "sqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    with legacy_engine.begin() as conn:
        conn.execute(
            text(
                "CREATE TABLE customers (customer_id VARCHAR(20) PRIMARY KEY, full_name VARCHAR(100), phone VARCHAR(20), email VARCHAR(120))"
            )
        )
        conn.execute(
            text(
                "CREATE TABLE payments (payment_id VARCHAR(20) PRIMARY KEY, customer_id VARCHAR(20), invoice_number VARCHAR(50), amount FLOAT, currency VARCHAR(10), due_date DATE, status VARCHAR(20), paid_date DATE)"
            )
        )
        conn.execute(
            text(
                "CREATE TABLE reminders (reminder_id INTEGER PRIMARY KEY, customer_id VARCHAR(20), payment_id VARCHAR(20), reminder_type VARCHAR(30), sent_at DATETIME, status VARCHAR(20))"
            )
        )

    ensure_database_ready(target_engine=legacy_engine, seed_from_excel=False)
    col_names = {col["name"] for col in inspect(legacy_engine).get_columns("reminders")}
    assert {"whatsapp_message_id", "delivery_status", "failure_reason"}.issubset(col_names)


def test_whatsapp_status_endpoint_and_retry_unconfirmed_approval(monkeypatch) -> None:
    test_engine, session_factory = _make_memory_db()
    monkeypatch.setenv("WHATSAPP_WEBHOOK_VERIFY_TOKEN", "")
    monkeypatch.setenv("WHATSAPP_DEFAULT_TEMPLATE_NAME", "")

    with session_factory() as session:
        session.add(Customer(customer_id="C022", full_name="Awais Ahmad", phone="+923294222504", email=None))
        session.add(
            Payment(
                payment_id="P022",
                customer_id="C022",
                invoice_number="INV-2026-022",
                amount=20000.0,
                currency="PKR",
                due_date=date.today() + timedelta(days=1),
                status="pending",
            )
        )
        session.add_all(
            [
                Reminder(
                    customer_id="C022",
                    payment_id="P022",
                    reminder_type="upcoming",
                    status="sent",
                    whatsapp_message_id="wamid.stuck1",
                    delivery_status="accepted",
                ),
                Reminder(
                    customer_id="C022",
                    payment_id="P022",
                    reminder_type="due_today",
                    status="sent",
                    whatsapp_message_id="wamid.deliv2",
                    delivery_status="delivered",
                ),
            ]
        )
        session.commit()

    def meta_handler(request: httpx.Request) -> httpx.Response:
        if "/message_templates" in str(request.url):
            return httpx.Response(
                200,
                json={"data": [{"name": "hello_world", "status": "APPROVED", "language": "en_US", "category": "UTILITY", "components": []}]},
            )
        return httpx.Response(
            200,
            json={
                "id": "1453181304549741",
                "display_phone_number": "+1 555-169-1116",
                "verified_name": "Test Number",
                "health_status": {
                    "can_send_message": "BLOCKED",
                    "entities": [
                        {
                            "entity_type": "WABA",
                            "id": "2231449417718160",
                            "can_send_message": "BLOCKED",
                            "errors": [{"error_code": 141006, "error_description": "Payment method error"}],
                        },
                        {
                            "entity_type": "APP",
                            "id": "2115067172468507",
                            "additional_info": ["Your app is not subscribed to the message webhook."],
                        },
                    ],
                },
            },
        )

    wa_client = WhatsAppClient(
        settings=WhatsAppSettings(
            access_token=SecretStr("wa-secret"),
            phone_number_id="1453181304549741",
            api_version="v27.0",
        ),
        http_client=httpx.Client(transport=httpx.MockTransport(meta_handler)),
    )

    test_app = create_app(
        session_factory=session_factory,
        target_engine=test_engine,
        whatsapp_client=wa_client,
        seed_from_excel=False,
        api_key="",
    )

    with TestClient(test_app) as client:
        status_res = client.get("/whatsapp/status")
        assert status_res.status_code == 200
        diag = status_res.json()
        assert diag["can_send_message"] == "BLOCKED"
        assert diag["is_test_number"] is True
        assert diag["meta_webhook_subscribed"] is False
        assert diag["blockers"][0]["error_code"] == 141006
        assert diag["templates"][0]["name"] == "hello_world"

        # Unconfirmed sent reminder #1 can be re-approved when allow_retry_unconfirmed=True
        retry_ok = client.post(
            "/reminders/1/approval",
            json={
                "decision": "approved",
                "reviewer_confirmed": True,
                "allow_retry_unconfirmed": True,
            },
        )
        assert retry_ok.status_code == 200
        assert retry_ok.json()["status"] == "approved"
        assert retry_ok.json()["delivery_status"] is None

        # Webhook-confirmed delivered reminder #2 cannot be re-queued
        retry_blocked = client.post(
            "/reminders/2/approval",
            json={
                "decision": "approved",
                "reviewer_confirmed": True,
                "allow_retry_unconfirmed": True,
            },
        )
        assert retry_blocked.status_code == 400


def test_green_api_status_and_webhook_endpoint(monkeypatch) -> None:
    from app.config.settings import GreenAPISettings
    from app.integrations.whatsapp.green_api import GreenAPIClient

    test_engine, session_factory = _make_memory_db()
    monkeypatch.setenv("WHATSAPP_PROVIDER", "green_api")
    monkeypatch.setenv("GREEN_API_WEBHOOK_TOKEN", "green-hook-secret")

    with session_factory() as session:
        session.add(Customer(customer_id="C021", full_name="Hashir Ahmad", phone="+923705105561", email=None))
        session.add(
            Payment(
                payment_id="P021",
                customer_id="C021",
                invoice_number="INV-2026-021",
                amount=25000.0,
                currency="PKR",
                due_date=date.today(),
                status="pending",
            )
        )
        session.add(
            Reminder(
                customer_id="C021",
                payment_id="P021",
                reminder_type="due_today",
                status="sent",
                whatsapp_message_id="BAE5GREEN99",
                delivery_status="accepted",
            )
        )
        session.commit()

    def green_handler(request: httpx.Request) -> httpx.Response:
        url = str(request.url)
        if "/getStateInstance/" in url:
            return httpx.Response(200, json={"stateInstance": "authorized"})
        if "/getWaSettings/" in url:
            return httpx.Response(200, json={"phone": "923294222504"})
        if "/getSettings/" in url:
            return httpx.Response(
                200,
                json={
                    "wid": "923294222504@c.us",
                    "webhookUrl": "https://example.com/webhooks/green-api",
                    "outgoingMessageWebhook": "yes",
                },
            )
        if "/lastOutgoingMessages/" in url:
            return httpx.Response(
                200,
                json=[{"idMessage": "BAE5GREEN99", "statusMessage": "read"}],
            )
        return httpx.Response(404)

    green_client = GreenAPIClient(
        settings=GreenAPISettings(
            api_url="https://7107.api.greenapi.com",
            id_instance="710722822859",
            api_token_instance=SecretStr("green-secret"),
            webhook_token=SecretStr("green-hook-secret"),
        ),
        http_client=httpx.Client(transport=httpx.MockTransport(green_handler)),
    )

    test_app = create_app(
        session_factory=session_factory,
        target_engine=test_engine,
        whatsapp_client=green_client,
        seed_from_excel=False,
        api_key="",
    )

    with TestClient(test_app) as client:
        status_res = client.get("/whatsapp/status")
        assert status_res.status_code == 200
        diag = status_res.json()
        assert diag["provider"] == "green_api"
        assert diag["can_send_message"] == "AVAILABLE"
        assert diag["ready_for_live_delivery"] is True
        assert diag["display_phone_number"] == "+923294222504"

        # Invalid Bearer token blocked
        bad_wh = client.post(
            "/webhooks/green-api",
            json={"typeWebhook": "outgoingMessageStatus", "idMessage": "BAE5GREEN99", "status": "delivered"},
            headers={"Authorization": "Bearer wrong-token"},
        )
        assert bad_wh.status_code == 403

        # Valid delivered status updates delivery_status cleanly
        ok_wh = client.post(
            "/webhooks/green-api",
            json={"typeWebhook": "outgoingMessageStatus", "idMessage": "BAE5GREEN99", "status": "delivered"},
            headers={"Authorization": "Bearer green-hook-secret"},
        )
        assert ok_wh.status_code == 200
        assert ok_wh.json()["updated"] == 1

        # noAccount callback marks reminder failed cleanly
        fail_wh = client.post(
            "/webhooks/green-api",
            json={"typeWebhook": "outgoingMessageStatus", "idMessage": "BAE5GREEN99", "status": "noAccount"},
            headers={"Authorization": "Bearer green-hook-secret"},
        )
        assert fail_wh.status_code == 200
        assert fail_wh.json()["failed_updates"] == 1

        hist = client.get("/reminders", params={"status": "failed"}).json()["reminders"]
        assert len(hist) == 1
        assert "noaccount" in hist[0]["failure_reason"]

        # Re-approve failed reminder and test manual Green-API journal sync endpoint
        client.post(
            "/reminders/1/approval",
            json={"decision": "approved", "reviewer_confirmed": True, "allow_retry_failed": True},
        )
        with session_factory() as session:
            r = session.get(Reminder, 1)
            r.status = "sent"
            r.whatsapp_message_id = "BAE5GREEN99"
            r.delivery_status = "sent"
            session.commit()

        sync_res = client.post("/reminders/sync-delivery")
        assert sync_res.status_code == 200
        assert sync_res.json()["provider"] == "green_api"
        assert sync_res.json()["updated"] == 1
        synced_hist = client.get("/reminders", params={"status": "sent"}).json()["reminders"]
        assert synced_hist[0]["delivery_status"] == "read"
