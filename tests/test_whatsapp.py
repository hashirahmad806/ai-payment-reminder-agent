from datetime import date
import json

import httpx
import pytest
from pydantic import SecretStr
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.config.settings import WhatsAppSettings, get_whatsapp_settings
from app.database.models import Base, Customer, Payment, Reminder
from app.integrations.whatsapp.client import WhatsAppAPIError, WhatsAppClient
from app.integrations.whatsapp.templates import (
    build_template_message_payload,
    build_text_message_payload,
    normalize_whatsapp_phone,
)
from app.services.reminder_service import send_approved_reminders


def test_get_whatsapp_settings_normalizes_version_and_masks_token(monkeypatch) -> None:
    monkeypatch.setattr("app.config.settings.load_dotenv", lambda *args, **kwargs: False)
    monkeypatch.setenv("WHATSAPP_ACCESS_TOKEN", "super-secret-token-value")
    monkeypatch.setenv("WHATSAPP_PHONE_NUMBER_ID", "123456789012345")
    monkeypatch.setenv("WHATSAPP_API_VERSION", "21.0")

    settings = get_whatsapp_settings(require_configured=True)

    assert settings.is_configured is True
    assert settings.api_version == "v21.0"
    assert settings.messages_url == "https://graph.facebook.com/v21.0/123456789012345/messages"
    assert "super-secret-token-value" not in repr(settings)


def test_get_whatsapp_settings_raises_when_missing(monkeypatch) -> None:
    monkeypatch.setattr("app.config.settings.load_dotenv", lambda *args, **kwargs: False)
    monkeypatch.delenv("WHATSAPP_ACCESS_TOKEN", raising=False)
    monkeypatch.delenv("WHATSAPP_PHONE_NUMBER_ID", raising=False)

    with pytest.raises(ValueError, match="WHATSAPP_ACCESS_TOKEN, WHATSAPP_PHONE_NUMBER_ID"):
        get_whatsapp_settings(require_configured=True)


@pytest.mark.parametrize(
    ("raw_phone", "expected"),
    [
        ("+92 300-1234567", "923001234567"),
        ("03001234567", "923001234567"),
        ("00923001234567", "923001234567"),
        ("923009876543", "923009876543"),
    ],
)
def test_normalize_whatsapp_phone(raw_phone: str, expected: str) -> None:
    assert normalize_whatsapp_phone(raw_phone) == expected


@pytest.mark.parametrize("bad_phone", ["", "   ", "abc123", "123"])
def test_normalize_whatsapp_phone_rejects_invalid(bad_phone: str) -> None:
    with pytest.raises(ValueError):
        normalize_whatsapp_phone(bad_phone)


def test_build_text_and_template_payloads() -> None:
    text_payload = build_text_message_payload("03001234567", "  Hello Ali!  ")
    assert text_payload == {
        "messaging_product": "whatsapp",
        "recipient_type": "individual",
        "to": "923001234567",
        "type": "text",
        "text": {"preview_url": False, "body": "Hello Ali!"},
    }

    template_payload = build_template_message_payload(
        "+92 300 9876543",
        "payment_reminder",
        language_code="en",
        body_parameters=["Ahmed Raza", "PKR 24,500.00"],
    )
    assert template_payload == {
        "messaging_product": "whatsapp",
        "to": "923009876543",
        "type": "template",
        "template": {
            "name": "payment_reminder",
            "language": {"code": "en"},
            "components": [
                {
                    "type": "body",
                    "parameters": [
                        {"type": "text", "text": "Ahmed Raza"},
                        {"type": "text", "text": "PKR 24,500.00"},
                    ],
                }
            ],
        },
    }


def test_whatsapp_client_send_text_and_template_mocked() -> None:
    captured_requests: list[tuple[str, dict[str, str], dict]] = []

    def handler(request: httpx.Request) -> httpx.Response:
        captured_requests.append(
            (
                str(request.url),
                dict(request.headers),
                json.loads(request.content.decode("utf-8")),
            )
        )
        return httpx.Response(
            200,
            json={
                "messaging_product": "whatsapp",
                "messages": [{"id": "wamid.test123"}],
            },
        )

    settings = WhatsAppSettings(
        access_token=SecretStr("secret-test-token"),
        phone_number_id="9988776655",
        api_version="v22.0",
    )
    http_client = httpx.Client(transport=httpx.MockTransport(handler))
    client = WhatsAppClient(settings=settings, http_client=http_client)

    text_res = client.send_text_message("03001234567", "Reminder text")
    template_res = client.send_template_message("923009876543", "hello_world")

    assert text_res.success is True
    assert text_res.message_id == "wamid.test123"
    assert text_res.recipient == "923001234567"
    assert template_res.message_id == "wamid.test123"
    assert len(captured_requests) == 2

    url, headers, body = captured_requests[0]
    assert url == "https://graph.facebook.com/v22.0/9988776655/messages"
    assert headers["authorization"] == "Bearer secret-test-token"
    assert body["type"] == "text"


def test_whatsapp_client_error_does_not_leak_token() -> None:
    def handler(_request: httpx.Request) -> httpx.Response:
        return httpx.Response(
            401,
            json={"error": {"message": "Invalid OAuth access token."}},
        )

    settings = WhatsAppSettings(
        access_token=SecretStr("top-secret-bearer-value"),
        phone_number_id="9988776655",
        api_version="v22.0",
    )
    http_client = httpx.Client(transport=httpx.MockTransport(handler))
    client = WhatsAppClient(settings=settings, http_client=http_client)

    with pytest.raises(WhatsAppAPIError) as exc_info:
        client.send_text_message("923001234567", "Hello")

    assert exc_info.value.status_code == 401
    assert "Invalid OAuth access token." in str(exc_info.value)
    assert "top-secret-bearer-value" not in str(exc_info.value)


def _create_in_memory_session_factory():
    engine = create_engine("sqlite:///:memory:")
    Base.metadata.create_all(bind=engine)
    return sessionmaker(bind=engine, autoflush=False, autocommit=False, expire_on_commit=False)


def test_send_approved_reminders_dry_run_and_live_mocked() -> None:
    session_factory = _create_in_memory_session_factory()
    with session_factory() as session:
        session.add_all(
            [
                Customer(customer_id="C1", full_name="Ali Khan", phone="03001234567", email=None),
                Customer(customer_id="C2", full_name="Sara Malik", phone="923012345678", email=None),
            ]
        )
        session.add_all(
            [
                Payment(
                    payment_id="P1",
                    customer_id="C1",
                    invoice_number="INV-1",
                    amount=15000.0,
                    currency="PKR",
                    due_date=date(2026, 12, 1),
                    status="pending",
                ),
                Payment(
                    payment_id="P2",
                    customer_id="C2",
                    invoice_number="INV-2",
                    amount=25000.0,
                    currency="PKR",
                    due_date=date(2026, 11, 25),
                    status="overdue",
                ),
            ]
        )
        session.add_all(
            [
                Reminder(customer_id="C1", payment_id="P1", reminder_type="due_today", status="approved"),
                Reminder(customer_id="C2", payment_id="P2", reminder_type="overdue", status="approved"),
                Reminder(customer_id="C2", payment_id="P2", reminder_type="upcoming", status="pending"),
            ]
        )
        session.commit()

    # Dry run does not mutate approved statuses
    dry_summary = send_approved_reminders(dry_run=True, session_factory=session_factory)
    assert dry_summary.total == 2
    assert dry_summary.sent == 2
    assert dry_summary.failed == 0

    call_count = 0

    def handler(_request: httpx.Request) -> httpx.Response:
        nonlocal call_count
        call_count += 1
        if call_count == 1:
            return httpx.Response(200, json={"messages": [{"id": "wamid.ok1"}]})
        return httpx.Response(400, json={"error": {"message": "Recipient not registered"}})

    settings = WhatsAppSettings(
        access_token=SecretStr("mock-token"),
        phone_number_id="123456",
        api_version="v22.0",
    )
    client = WhatsAppClient(
        settings=settings,
        http_client=httpx.Client(transport=httpx.MockTransport(handler)),
    )

    live_summary = send_approved_reminders(
        dry_run=False,
        client=client,
        session_factory=session_factory,
    )
    assert live_summary.total == 2
    assert live_summary.sent == 1
    assert live_summary.failed == 1

    with session_factory() as session:
        r1 = session.query(Reminder).filter_by(payment_id="P1").one()
        r2 = session.query(Reminder).filter_by(payment_id="P2", reminder_type="overdue").one()
        r3 = session.query(Reminder).filter_by(payment_id="P2", reminder_type="upcoming").one()

        assert r1.status == "sent"
        assert r1.sent_at is not None
        assert r1.whatsapp_message_id == "wamid.ok1"
        assert r1.delivery_status == "accepted"
        assert r1.failure_reason is None
        assert r2.status == "failed"
        assert r2.sent_at is None
        assert r2.delivery_status == "failed"
        assert r2.failure_reason and "Recipient not registered" in r2.failure_reason
        assert r3.status == "pending"


def test_hello_world_template_omits_body_params_and_default_template_setting() -> None:
    session_factory = _create_in_memory_session_factory()
    with session_factory() as session:
        session.add(Customer(customer_id="C1", full_name="Awais Ahmad", phone="03294222504", email=None))
        session.add(
            Payment(
                payment_id="P1",
                customer_id="C1",
                invoice_number="INV-2026-022",
                amount=20000.0,
                currency="PKR",
                due_date=date(2026, 12, 4),
                status="pending",
            )
        )
        session.add_all(
            [
                Reminder(customer_id="C1", payment_id="P1", reminder_type="upcoming", status="approved"),
                Reminder(customer_id="C1", payment_id="P1", reminder_type="due_today", status="approved"),
            ]
        )
        session.commit()

    captured_payloads: list[dict] = []

    def handler(request: httpx.Request) -> httpx.Response:
        captured_payloads.append(httpx.Response(200, content=request.content).json())
        return httpx.Response(200, json={"messages": [{"id": f"wamid.tpl{len(captured_payloads)}"}]})

    settings = WhatsAppSettings(
        access_token=SecretStr("mock-token"),
        phone_number_id="1453181304549741",
        api_version="v27.0",
        default_template_name="hello_world",
        default_template_language="en_US",
    )
    client = WhatsAppClient(
        settings=settings,
        http_client=httpx.Client(transport=httpx.MockTransport(handler)),
    )

    # First reminder uses env default_template_name='hello_world' -> no body components!
    summary1 = send_approved_reminders(
        dry_run=False,
        reminder_id=1,
        client=client,
        session_factory=session_factory,
    )
    assert summary1.results[0]["dispatch_mode"] == "template"
    assert captured_payloads[0]["type"] == "template"
    assert captured_payloads[0]["template"]["name"] == "hello_world"
    assert "components" not in captured_payloads[0]["template"]

    # Custom template receives the 4 dynamic reminder parameters
    summary2 = send_approved_reminders(
        dry_run=False,
        reminder_id=2,
        template_name="payment_due_v1",
        client=client,
        session_factory=session_factory,
    )
    assert summary2.results[0]["dispatch_mode"] == "template"
    assert captured_payloads[1]["template"]["name"] == "payment_due_v1"
    assert len(captured_payloads[1]["template"]["components"][0]["parameters"]) == 4


def test_named_template_payload_and_meta_health_blocker_preflight() -> None:
    named_payload = build_template_message_payload(
        "+92 329 422 2504",
        "reminder",
        language_code="en",
        body_parameters={
            "customer_name": "Awais Ahmad",
            "amount": "PKR 20,000.00",
        },
    )
    assert named_payload["template"]["language"] == {"code": "en"}
    assert named_payload["template"]["components"][0]["parameters"] == [
        {"type": "text", "parameter_name": "customer_name", "text": "Awais Ahmad"},
        {"type": "text", "parameter_name": "amount", "text": "PKR 20,000.00"},
    ]

    session_factory = _create_in_memory_session_factory()
    with session_factory() as session:
        session.add(Customer(customer_id="C1", full_name="Awais Ahmad", phone="03294222504", email=None))
        session.add(
            Payment(
                payment_id="P1",
                customer_id="C1",
                invoice_number="INV-2026-022",
                amount=20000.0,
                currency="PKR",
                due_date=date(2026, 12, 4),
                status="pending",
            )
        )
        session.add(Reminder(customer_id="C1", payment_id="P1", reminder_type="upcoming", status="approved"))
        session.commit()

    calls: list[tuple[str, str]] = []

    def blocked_handler(request: httpx.Request) -> httpx.Response:
        calls.append((request.method, str(request.url)))
        if request.method == "GET" and "/message_templates" in str(request.url):
            return httpx.Response(200, json={"data": []})
        if request.method == "GET":
            return httpx.Response(
                200,
                json={
                    "id": "1453181304549741",
                    "display_phone_number": "+1 555-169-1116",
                    "verified_name": "Test Number",
                    "account_mode": "LIVE",
                    "status": "CONNECTED",
                    "health_status": {
                        "can_send_message": "BLOCKED",
                        "entities": [
                            {
                                "entity_type": "WABA",
                                "id": "2231449417718160",
                                "can_send_message": "BLOCKED",
                                "errors": [
                                    {
                                        "error_code": 141006,
                                        "error_description": "There is an error with the payment method. This will block business initiated conversations.",
                                        "possible_solution": "Add a payment method.",
                                    }
                                ],
                            }
                        ],
                    },
                },
            )
        raise AssertionError("POST /messages must NOT be called when Meta health_status is BLOCKED")

    settings = WhatsAppSettings(
        access_token=SecretStr("mock-token"),
        phone_number_id="1453181304549741",
        api_version="v27.0",
    )
    blocked_client = WhatsAppClient(
        settings=settings,
        http_client=httpx.Client(transport=httpx.MockTransport(blocked_handler)),
        check_health_before_send=True,
    )
    blocked_summary = send_approved_reminders(
        dry_run=False,
        reminder_id=1,
        template_name="reminder",
        client=blocked_client,
        session_factory=session_factory,
    )
    assert blocked_summary.sent == 0
    assert blocked_summary.failed == 1
    assert "141006" in blocked_summary.errors[0]
    assert not any(method == "POST" for method, _ in calls)

    with session_factory() as session:
        r = session.get(Reminder, 1)
        assert r is not None
        assert r.status == "failed"
        assert r.delivery_status == "blocked"
        assert r.failure_reason and "141006" in r.failure_reason
        # Reset to approved to verify healthy named-template auto-resolution
        r.status = "approved"
        r.delivery_status = None
        r.failure_reason = None
        session.commit()

    posted_bodies: list[dict] = []

    def healthy_handler(request: httpx.Request) -> httpx.Response:
        if request.method == "GET" and "/message_templates" in str(request.url):
            return httpx.Response(
                200,
                json={
                    "data": [
                        {
                            "name": "reminder",
                            "status": "APPROVED",
                            "category": "MARKETING",
                            "language": "en",
                            "components": [
                                {
                                    "type": "BODY",
                                    "text": "Hello {{customer_name}} for {{amount}} {{invoice_number}} {{due_date}}",
                                    "example": {
                                        "body_text_named_params": [
                                            {"param_name": "customer_name"},
                                            {"param_name": "amount"},
                                            {"param_name": "invoice_number"},
                                            {"param_name": "due_date"},
                                        ]
                                    },
                                }
                            ],
                        }
                    ]
                },
            )
        if request.method == "GET":
            return httpx.Response(
                200,
                json={
                    "id": "1453181304549741",
                    "display_phone_number": "+1 555-169-1116",
                    "verified_name": "Test Number",
                    "health_status": {
                        "can_send_message": "AVAILABLE",
                        "entities": [{"entity_type": "WABA", "id": "2231449417718160", "can_send_message": "AVAILABLE"}],
                    },
                },
            )
        posted_bodies.append(json.loads(request.content.decode("utf-8")))
        return httpx.Response(200, json={"messages": [{"id": "wamid.namedok"}]})

    healthy_client = WhatsAppClient(
        settings=settings,
        http_client=httpx.Client(transport=httpx.MockTransport(healthy_handler)),
        check_health_before_send=True,
    )
    ok_summary = send_approved_reminders(
        dry_run=False,
        reminder_id=1,
        template_name="reminder",
        client=healthy_client,
        session_factory=session_factory,
    )
    assert ok_summary.sent == 1
    assert ok_summary.results[0]["accepted_by_meta"] is True
    assert ok_summary.results[0]["delivery_confirmed"] is False
    assert posted_bodies[0]["template"]["language"] == {"code": "en"}
    assert posted_bodies[0]["template"]["components"][0]["parameters"][0] == {
        "type": "text",
        "parameter_name": "customer_name",
        "text": "Awais Ahmad",
    }

    # Expired/invalidated Meta token (401 OAuthException 190) surfaces cleanly as BLOCKED in diagnostics
    from app.services.whatsapp_diagnostics import get_whatsapp_diagnostics

    def expired_handler(_request: httpx.Request) -> httpx.Response:
        return httpx.Response(
            401,
            json={
                "error": {
                    "message": "Error validating access token: The session has been invalidated.",
                    "code": 190,
                    "error_subcode": 460,
                }
            },
        )

    expired_client = WhatsAppClient(
        settings=settings,
        http_client=httpx.Client(transport=httpx.MockTransport(expired_handler)),
    )
    expired_diag = get_whatsapp_diagnostics(client=expired_client, include_live_check=True)
    assert expired_diag["can_send_message"] == "BLOCKED"
    assert expired_diag["blockers"][0]["entity_type"] == "AUTH"
    assert expired_diag["blockers"][0]["error_code"] == 190


def test_green_api_client_send_quota_preflight_and_token_scrubbing(monkeypatch) -> None:
    from app.config.settings import GreenAPISettings, get_whatsapp_provider
    from app.integrations.whatsapp.green_api import GreenAPIClient
    from app.services.whatsapp_diagnostics import get_whatsapp_diagnostics

    monkeypatch.setattr("app.config.settings.load_dotenv", lambda *args, **kwargs: False)
    monkeypatch.setenv("WHATSAPP_PROVIDER", "green_api")
    assert get_whatsapp_provider() == "green_api"

    secret_token = "green-secret-token-xyz-999"
    settings = GreenAPISettings(
        api_url="https://7107.api.greenapi.com",
        id_instance="710722822859",
        api_token_instance=SecretStr(secret_token),
    )
    assert secret_token not in repr(settings)
    assert settings.endpoint("sendMessage").endswith(f"/waInstance710722822859/sendMessage/{secret_token}")

    def quota_and_leak_handler(request: httpx.Request) -> httpx.Response:
        if "sendMessage" in str(request.url):
            return httpx.Response(466, json={"invokeStatus": {"status": "QUOTA_EXCEEDED"}})
        raise httpx.ConnectError(f"Failed connecting to {request.url}")

    err_client = GreenAPIClient(
        settings=settings,
        http_client=httpx.Client(transport=httpx.MockTransport(quota_and_leak_handler)),
    )
    with pytest.raises(WhatsAppAPIError) as quota_exc:
        err_client.send_text_message("03705105561", "Hello Hashir")
    assert quota_exc.value.status_code == 466
    assert "3 unique recipient chats" in str(quota_exc.value)
    assert secret_token not in str(quota_exc.value)

    with pytest.raises(WhatsAppAPIError) as net_exc:
        err_client.fetch_account_diagnostics()
    assert secret_token not in str(net_exc.value)

    session_factory = _create_in_memory_session_factory()
    with session_factory() as session:
        session.add(Customer(customer_id="C1", full_name="Hashir Ahmad", phone="03705105561", email=None))
        session.add(
            Payment(
                payment_id="P1",
                customer_id="C1",
                invoice_number="INV-2026-021",
                amount=18000.0,
                currency="PKR",
                due_date=date(2026, 12, 5),
                status="pending",
            )
        )
        session.add(Reminder(customer_id="C1", payment_id="P1", reminder_type="upcoming", status="approved"))
        session.commit()

    captured_green_posts: list[dict] = []
    state_value = {"state": "notAuthorized"}

    def green_handler(request: httpx.Request) -> httpx.Response:
        url = str(request.url)
        if "/getStateInstance/" in url:
            return httpx.Response(200, json={"stateInstance": state_value["state"]})
        if "/getWaSettings/" in url:
            return httpx.Response(200, json={"phone": "923294222504"})
        if "/getSettings/" in url:
            return httpx.Response(200, json={"wid": "923294222504@c.us", "webhookUrl": "", "outgoingMessageWebhook": "no"})
        if "/sendMessage/" in url:
            captured_green_posts.append(json.loads(request.content.decode("utf-8")))
            return httpx.Response(200, json={"idMessage": "BAE5GREEN123"})
        return httpx.Response(404)

    green_client = GreenAPIClient(
        settings=settings,
        http_client=httpx.Client(transport=httpx.MockTransport(green_handler)),
        check_health_before_send=True,
    )

    # Blocks cleanly when instance is notAuthorized
    blocked_res = send_approved_reminders(
        dry_run=False,
        reminder_id=1,
        client=green_client,
        session_factory=session_factory,
    )
    assert blocked_res.sent == 0
    assert blocked_res.failed == 1
    assert captured_green_posts == []

    with session_factory() as session:
        r = session.get(Reminder, 1)
        assert r is not None
        assert r.status == "failed"
        assert r.delivery_status == "blocked"
        r.status = "approved"
        r.delivery_status = None
        r.failure_reason = None
        session.commit()

    # Succeeds directly with full personalized reminder text when authorized
    state_value["state"] = "authorized"
    diag = get_whatsapp_diagnostics(client=green_client, include_live_check=True)
    assert diag["provider"] == "green_api"
    assert diag["can_send_message"] == "AVAILABLE"
    assert diag["ready_for_live_delivery"] is True
    assert diag["display_phone_number"] == "+923294222504"

    ok_res = send_approved_reminders(
        dry_run=False,
        reminder_id=1,
        client=green_client,
        session_factory=session_factory,
    )
    assert ok_res.sent == 1
    assert ok_res.results[0]["provider"] == "green_api"
    assert ok_res.results[0]["delivery_status"] == "sent"
    assert ok_res.results[0]["message_id"] == "BAE5GREEN123"
    assert captured_green_posts[0]["chatId"] == "923705105561@c.us"
    assert "INV-2026-021" in captured_green_posts[0]["message"]
