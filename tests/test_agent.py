from datetime import date, timedelta
import io
import json

import httpx
import pytest
from langchain_core.language_models.fake_chat_models import GenericFakeChatModel
from langchain_core.messages import AIMessage, AIMessageChunk, HumanMessage, ToolMessage
from langchain_core.outputs import ChatGenerationChunk
from pydantic import SecretStr
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.agent import (
    SYSTEM_PROMPT,
    build_agent_system_prompt,
    build_agent_tools,
    build_payment_reminder_agent,
    create_llm,
    run_agent_instruction,
    stream_agent_instruction,
)
from app.agent.executor import _format_cli_error, compact_history
from app.agent.cli_ui import (
    AnsiTheme,
    StreamMarkdownRenderer,
    render_banner,
    render_status_panel,
)
from app.config.settings import WhatsAppSettings, get_llm_settings
from app.database.models import Base, Customer, Payment, Reminder
from app.integrations.whatsapp.client import WhatsAppClient


class ToolReadyFakeChatModel(GenericFakeChatModel):
    """Fake chat model supporting bind_tools and tool-call streaming for offline tests."""

    def bind_tools(self, tools, *, tool_choice=None, **kwargs):
        return self

    def _stream(self, messages, stop=None, run_manager=None, **kwargs):
        chat_result = self._generate(messages, stop=stop, run_manager=run_manager, **kwargs)
        message = chat_result.generations[0].message
        if isinstance(message, AIMessage) and message.tool_calls and not message.content:
            yield ChatGenerationChunk(
                message=AIMessageChunk(
                    content="",
                    id=message.id,
                    tool_call_chunks=[
                        {
                            "name": tc["name"],
                            "args": json.dumps(tc.get("args", {})),
                            "id": tc.get("id"),
                            "index": idx,
                            "type": "tool_call_chunk",
                        }
                        for idx, tc in enumerate(message.tool_calls)
                    ],
                )
            )
            return
        # Restore message back to iterator so super()._stream pops it cleanly
        self.messages = iter([message, *list(self.messages)])
        yield from super()._stream(messages, stop=stop, run_manager=run_manager, **kwargs)


def _create_agent_test_db():
    engine = create_engine(
        "sqlite:///:memory:",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )
    Base.metadata.create_all(bind=engine)
    session_factory = sessionmaker(
        bind=engine,
        autoflush=False,
        autocommit=False,
        expire_on_commit=False,
    )
    with session_factory() as session:
        session.add(
            Customer(
                customer_id="C001",
                full_name="Ali Khan",
                phone="03001234567",
                email="ali@example.com",
            )
        )
        session.add(
            Payment(
                payment_id="P001",
                customer_id="C001",
                invoice_number="INV-100",
                amount=15000.0,
                currency="PKR",
                due_date=date(2026, 11, 25),
                status="overdue",
            )
        )
        session.add(
            Reminder(
                customer_id="C001",
                payment_id="P001",
                reminder_type="overdue",
                status="pending",
            )
        )
        session.commit()
    return session_factory


def test_prompts_and_llm_settings(monkeypatch) -> None:
    prompt = build_agent_system_prompt(current_date=date(2026, 12, 2))
    assert "# ROLE: AI WhatsApp Payment Reminder Agent" in SYSTEM_PROMPT
    assert "Current system date: 2026-12-02" in prompt

    monkeypatch.setattr("app.config.settings.load_dotenv", lambda *a, **k: False)
    for var in (
        "OPENAI_API_KEY",
        "GROQ_API_KEY",
        "MODEL_PROVIDER",
        "MODEL",
        "OPENAI_MODEL",
        "OPENAI_BASE_URL",
    ):
        monkeypatch.delenv(var, raising=False)

    with pytest.raises(ValueError, match="OPENAI_API_KEY"):
        get_llm_settings(require_configured=True)

    monkeypatch.setenv("OPENAI_API_KEY", "sk-test-secret")
    monkeypatch.setenv("OPENAI_MODEL", "gpt-4o-mini")
    llm = create_llm()
    assert llm.model_name == "gpt-4o-mini"
    assert "sk-test-secret" not in repr(llm)


def test_groq_llm_settings_and_client(monkeypatch) -> None:
    monkeypatch.setattr("app.config.settings.load_dotenv", lambda *a, **k: False)
    for var in ("OPENAI_API_KEY", "OPENAI_MODEL", "OPENAI_BASE_URL"):
        monkeypatch.delenv(var, raising=False)

    monkeypatch.setenv("GROQ_API_KEY", "gsk-test-secret")
    monkeypatch.setenv("MODEL_PROVIDER", "groq")
    monkeypatch.setenv("MODEL", "openai/gpt-oss-120b")

    settings = get_llm_settings(require_configured=True)
    assert settings.provider == "groq"
    assert settings.model == "openai/gpt-oss-120b"
    assert settings.base_url == "https://api.groq.com/openai/v1"

    llm = create_llm(settings=settings)
    assert llm.model_name == "openai/gpt-oss-120b"
    assert "gsk-test-secret" not in repr(llm)


def test_agent_tools_enforce_approval_and_mocked_send() -> None:
    session_factory = _create_agent_test_db()

    def handler(_request: httpx.Request) -> httpx.Response:
        return httpx.Response(200, json={"messages": [{"id": "wamid.agent123"}]})

    wa_client = WhatsAppClient(
        settings=WhatsAppSettings(
            access_token=SecretStr("wa-secret"),
            phone_number_id="123456",
            api_version="v22.0",
        ),
        http_client=httpx.Client(transport=httpx.MockTransport(handler)),
    )

    tools = {
        tool_obj.name: tool_obj
        for tool_obj in build_agent_tools(
            session_factory=session_factory,
            whatsapp_client=wa_client,
        )
    }

    # Cannot approve without explicit human confirmation flag
    blocked = tools["record_human_approval_tool"].invoke(
        {"reminder_id": 1, "decision": "approved", "reviewer_confirmed": False}
    )
    assert "error" in blocked

    # Sending before approval finds 0 approved reminders
    nothing_sent = tools["send_approved_reminders_tool"].invoke({"dry_run": False})
    assert nothing_sent == {
        "dry_run": False,
        "total": 0,
        "sent": 0,
        "failed": 0,
        "errors": [],
        "results": [],
    }

    # Explicit confirmation approves reminder #1, then live send succeeds
    approved = tools["record_human_approval_tool"].invoke(
        {"reminder_id": 1, "decision": "approved", "reviewer_confirmed": True}
    )
    assert approved["status"] == "approved"

    dispatched = tools["send_approved_reminders_tool"].invoke({"dry_run": False})
    assert dispatched["dry_run"] is False
    assert dispatched["total"] == 1
    assert dispatched["sent"] == 1
    assert dispatched["failed"] == 0
    assert dispatched["delivery_confirmed"] is False
    assert "delivery_summary_note" in dispatched
    assert "check_whatsapp_status_tool" in tools
    assert dispatched["errors"] == []
    assert len(dispatched["results"]) == 1
    first_result = dispatched["results"][0]
    assert first_result["reminder_id"] == 1
    assert first_result["customer_name"] == "Ali Khan"
    assert first_result["recipient"] == "923001234567"
    assert first_result["status"] == "sent"
    assert first_result["delivery_status"] == "accepted"
    assert first_result["dispatch_mode"] == "text"
    assert first_result["message_id"] == "wamid.agent123"
    assert "24h customer reply window" in first_result["delivery_note"]

    history = tools["get_reminder_history_tool"].invoke({"status": "sent"})
    assert history["count"] == 1
    assert history["reminders"][0]["payment_id"] == "P001"

    # Regression check: empty query results must always serialize as string ToolMessage.content
    for tool_name, args in [
        ("lookup_customer_tool", {"query": "NONEXISTENT"}),
        ("get_customer_payments_tool", {"customer_id": "C999"}),
        ("draft_reminder_messages_tool", {"reminder_id": 9999}),
        ("get_reminder_history_tool", {"status": "rejected"}),
    ]:
        tm = tools[tool_name].invoke(
            {"name": tool_name, "args": args, "id": "call_empty", "type": "tool_call"}
        )
        assert isinstance(tm.content, str) and len(tm.content) > 0


def test_agent_graph_executes_tool_call_loop_offline() -> None:
    session_factory = _create_agent_test_db()
    fake_llm = ToolReadyFakeChatModel(
        messages=iter(
            [
                AIMessage(
                    content="",
                    tool_calls=[
                        {
                            "name": "get_summary_report_tool",
                            "args": {},
                            "id": "call_report_1",
                        }
                    ],
                ),
                AIMessage(
                    content="Report retrieved: 1 payment (PKR 15,000.00 outstanding) and 1 pending reminder."
                ),
            ]
        )
    )

    agent = build_payment_reminder_agent(
        model=fake_llm,
        session_factory=session_factory,
    )
    reply = run_agent_instruction("Show me the reminder summary report.", agent=agent)

    assert "1 pending reminder" in reply
    # Ensure tool execution actually occurred inside the graph
    with session_factory() as session:
        assert session.query(Reminder).count() == 1


def test_stream_markdown_renderer_and_ui_panels() -> None:
    buf = io.StringIO()
    renderer = StreamMarkdownRenderer(buf, ansi_enabled=True)
    for token in ["**Sum", "mary**\n", "* ", "Item `P001`"]:
        renderer.write(token)
    renderer.flush()

    rendered = buf.getvalue()
    assert "\x1b[1mSummary\x1b[22m" in rendered
    assert "  • Item \x1b[36mP001\x1b[39m" in rendered

    theme = AnsiTheme(enabled=False)
    banner = render_banner(theme, "groq", "openai/gpt-oss-120b", whatsapp_ready=True)
    assert "AI WhatsApp Payment Reminder Agent" in banner
    assert "WhatsApp Connected" in banner

    panel = render_status_panel(
        theme,
        {
            "total_payments": 20,
            "payments_by_status": {"overdue": 7, "pending": 8, "paid": 5},
            "total_outstanding_amount": 366500.0,
            "total_reminders": 14,
            "reminders_by_status": {"pending": 10, "mock_sent": 4},
        },
    )
    assert "PKR 366,500.00" in panel
    assert "pending=10" in panel


def test_stream_agent_instruction_streams_tools_and_text_offline() -> None:
    session_factory = _create_agent_test_db()
    fake_llm = ToolReadyFakeChatModel(
        messages=iter(
            [
                AIMessage(
                    content="",
                    tool_calls=[
                        {
                            "name": "get_summary_report_tool",
                            "args": {},
                            "id": "call_stream_1",
                        }
                    ],
                ),
                AIMessage(content="**Status**\n* Pending: 1\n* Overdue: 1"),
            ]
        )
    )

    agent = build_payment_reminder_agent(
        model=fake_llm,
        session_factory=session_factory,
    )
    out = io.StringIO()
    reply, turn_messages = stream_agent_instruction(
        "Status?",
        agent=agent,
        stream=out,
        use_ansi=False,
    )

    terminal_text = out.getvalue()
    assert "**Status**" in reply
    assert "✓ get_summary_report_tool" in terminal_text
    assert "Agent ▸ Status" in terminal_text
    assert "  • Pending: 1" in terminal_text
    assert "1 tool" in terminal_text
    assert len(turn_messages) >= 2


def test_compact_history_drops_tool_blobs_and_caps_size() -> None:
    session_factory = _create_agent_test_db()
    tools = {
        t.name: t
        for t in build_agent_tools(session_factory=session_factory)
    }
    history_res = tools["get_reminder_history_tool"].invoke({"status": "all"})
    assert "message" not in history_res["reminders"][0]
    drafts_res = tools["draft_reminder_messages_tool"].invoke({})
    assert "message" in drafts_res["drafts"][0]

    raw_history = [
        HumanMessage(content="turn 1"),
        AIMessage(content="", tool_calls=[{"name": "t", "args": {}, "id": "1"}]),
        ToolMessage(content="x" * 5000, name="t", tool_call_id="1"),
        AIMessage(content="A" * 1500),
        {"role": "user", "content": "turn 2"},
        {"role": "assistant", "content": "short reply"},
    ]
    compacted = compact_history(raw_history, max_messages=4, max_entry_chars=200)
    assert all(item["role"] in {"user", "assistant"} for item in compacted)
    assert len(compacted) == 4
    assert compacted[1]["content"].endswith("...[truncated]")
    assert len(compacted[1]["content"]) <= 220


def test_classify_due_payments_tool_filters_by_reminder_type() -> None:
    session_factory = _create_agent_test_db()
    today = date.today()
    with session_factory() as session:
        session.query(Reminder).delete()
        session.query(Payment).delete()
        session.add_all(
            [
                Payment(
                    payment_id="P101",
                    customer_id="C001",
                    invoice_number="INV-101",
                    amount=5000.0,
                    currency="PKR",
                    due_date=today - timedelta(days=2),
                    status="pending",
                ),
                Payment(
                    payment_id="P102",
                    customer_id="C001",
                    invoice_number="INV-102",
                    amount=6000.0,
                    currency="PKR",
                    due_date=today,
                    status="pending",
                ),
                Payment(
                    payment_id="P103",
                    customer_id="C001",
                    invoice_number="INV-103",
                    amount=7000.0,
                    currency="PKR",
                    due_date=today + timedelta(days=2),
                    status="pending",
                ),
                Payment(
                    payment_id="P104",
                    customer_id="C001",
                    invoice_number="INV-104",
                    amount=8000.0,
                    currency="PKR",
                    due_date=today + timedelta(days=10),
                    status="pending",
                ),
            ]
        )
        session.commit()

    tools = {t.name: t for t in build_agent_tools(session_factory=session_factory)}

    upcoming_only = tools["classify_due_payments_tool"].invoke(
        {"reminder_type": "upcoming"}
    )
    assert upcoming_only["reminder_type"] == "upcoming"
    assert upcoming_only["count"] == 1
    assert upcoming_only["eligible_payments"][0]["payment_id"] == "P103"

    all_eligible = tools["classify_due_payments_tool"].invoke({"reminder_type": "all"})
    assert all_eligible["count"] == 3

    invalid = tools["classify_due_payments_tool"].invoke({"reminder_type": "unknown"})
    assert "error" in invalid


def test_send_approved_reminders_tool_targets_single_id_and_retry_failed(capsys) -> None:
    session_factory = _create_agent_test_db()
    with session_factory() as session:
        session.add(
            Customer(
                customer_id="C002",
                full_name="Hashir Ahmad",
                phone="03705105561",
                email="hashir@example.com",
            )
        )
        session.add(
            Payment(
                payment_id="P002",
                customer_id="C002",
                invoice_number="INV-200",
                amount=20000.0,
                currency="PKR",
                due_date=date(2026, 12, 2),
                status="pending",
            )
        )
        session.query(Reminder).filter(Reminder.reminder_id == 1).update({"status": "approved"})
        session.add(
            Reminder(
                customer_id="C002",
                payment_id="P002",
                reminder_type="due_today",
                status="approved",
            )
        )
        session.commit()

    response_state = {"status_code": 401}

    def handler(_request: httpx.Request) -> httpx.Response:
        if response_state["status_code"] == 401:
            return httpx.Response(
                401,
                json={"error": {"message": "Error validating access token: Session has expired"}},
            )
        return httpx.Response(200, json={"messages": [{"id": "wamid.single2"}]})

    wa_client = WhatsAppClient(
        settings=WhatsAppSettings(
            access_token=SecretStr("wa-secret"),
            phone_number_id="123456",
            api_version="v22.0",
        ),
        http_client=httpx.Client(transport=httpx.MockTransport(handler)),
    )
    tools = {
        t.name: t
        for t in build_agent_tools(
            session_factory=session_factory,
            whatsapp_client=wa_client,
        )
    }

    # Targeting reminder #2 on 401 keeps reminder #1 untouched and captures detailed errors quietly
    failed_res = tools["send_approved_reminders_tool"].invoke(
        {"dry_run": False, "reminder_id": 2}
    )
    assert capsys.readouterr().out == ""
    assert failed_res["total"] == 1
    assert failed_res["sent"] == 0
    assert failed_res["failed"] == 1
    assert "401" in failed_res["errors"][0]
    assert failed_res["results"][0]["reminder_id"] == 2
    assert failed_res["results"][0]["status"] == "failed"
    assert "401" in failed_res["results"][0]["error"]

    with session_factory() as session:
        assert session.get(Reminder, 1).status == "approved"
        assert session.get(Reminder, 2).status == "failed"

    # Re-approving a failed reminder requires allow_retry_failed=True
    blocked_retry = tools["record_human_approval_tool"].invoke(
        {"reminder_id": 2, "decision": "approved", "reviewer_confirmed": True}
    )
    assert "error" in blocked_retry

    reapproved = tools["record_human_approval_tool"].invoke(
        {
            "reminder_id": 2,
            "decision": "approved",
            "reviewer_confirmed": True,
            "allow_retry_failed": True,
        }
    )
    assert reapproved["status"] == "approved"

    # After refreshing token / returning 200 OK, sending reminder #2 alone still leaves #1 untouched
    response_state["status_code"] = 200
    retried_res = tools["send_approved_reminders_tool"].invoke(
        {"dry_run": False, "reminder_id": 2}
    )
    assert retried_res["total"] == 1
    assert retried_res["sent"] == 1
    assert retried_res["failed"] == 0
    assert retried_res["results"][0]["message_id"] == "wamid.single2"

    with session_factory() as session:
        assert session.get(Reminder, 1).status == "approved"
        assert session.get(Reminder, 2).status == "sent"


def test_stream_agent_instruction_retries_parse_failure_and_formats_cli_errors() -> None:
    class ParseFailOnceFakeChatModel(ToolReadyFakeChatModel):
        pending_failures: list[Exception]

        def _stream(self, messages, stop=None, run_manager=None, **kwargs):
            if self.pending_failures:
                raise self.pending_failures.pop(0)
            yield from super()._stream(messages, stop=stop, run_manager=run_manager, **kwargs)

    session_factory = _create_agent_test_db()
    fake_llm = ParseFailOnceFakeChatModel(
        pending_failures=[
            RuntimeError(
                "Error code: 400 - {'error': {'message': 'Parsing failed. "
                "The model generated output that could not be parsed.', 'code': 'tool_use_failed'}}"
            )
        ],
        messages=iter([AIMessage(content="Recovered response.")]),
    )
    agent = build_payment_reminder_agent(
        model=fake_llm,
        session_factory=session_factory,
    )
    out = io.StringIO()
    reply, _ = stream_agent_instruction(
        "send it",
        agent=agent,
        stream=out,
        use_ansi=False,
    )
    assert reply == "Recovered response."
    assert fake_llm.pending_failures == []

    assert "Token rate limit reached" in _format_cli_error(RuntimeError("Error code: 413 rate_limit"))
    assert "Model tool-call formatting failed" in _format_cli_error(
        RuntimeError("Parsing failed. code tool_use_failed")
    )
    assert "unavailable tool" in _format_cli_error(
        RuntimeError(
            "Error code: 400 - Tool call validation failed: attempted to call tool "
            "'repo_browser.open_file' which was not in request.tools"
        )
    )
    assert _format_cli_error(RuntimeError("boom")) == "Error: boom"


def test_agent_retries_unregistered_tool_validation_error_with_guidance() -> None:
    seen_calls: list[list[str]] = []

    class ValidationFailOnceFakeChatModel(ToolReadyFakeChatModel):
        pending_failures: list[Exception]

        def _stream(self, messages, stop=None, run_manager=None, **kwargs):
            seen_calls.append([str(getattr(m, "content", "")) for m in messages])
            if self.pending_failures:
                raise self.pending_failures.pop(0)
            yield from super()._stream(messages, stop=stop, run_manager=run_manager, **kwargs)

    session_factory = _create_agent_test_db()
    fake_llm = ValidationFailOnceFakeChatModel(
        pending_failures=[
            RuntimeError(
                "Error code: 400 - Tool call validation failed: tool call validation failed: "
                "attempted to call tool 'repo_browser.open_file' which was not in request.tools"
            )
        ],
        messages=iter([AIMessage(content="Customer found via lookup_customer_tool.")]),
    )
    agent = build_payment_reminder_agent(
        model=fake_llm,
        session_factory=session_factory,
    )
    out = io.StringIO()
    reply, _ = stream_agent_instruction(
        "hashir ahmad data",
        agent=agent,
        stream=out,
        use_ansi=False,
    )
    assert reply == "Customer found via lookup_customer_tool."
    assert len(seen_calls) == 2
    assert any("lookup_customer_tool" in part for part in seen_calls[1])
    assert "lookup_customer_tool" in build_agent_system_prompt()
    assert "repo_browser" in build_agent_system_prompt()
