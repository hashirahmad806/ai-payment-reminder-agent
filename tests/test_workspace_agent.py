"""The workspace agent: saved conversations, streaming, privacy and company isolation."""
import json
import time
from datetime import datetime, timedelta

import pytest
from fastapi.testclient import TestClient
from langchain_core.language_models import BaseChatModel
from langchain_core.messages import AIMessage
from langchain_core.outputs import ChatGeneration, ChatResult
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app import agent_api
from app.agent import workspace_chat
from app.database.models import AgentMessage, Base
from app.main import create_app
from conftest import activation_code


class Script(BaseChatModel):
    """Plays back prepared replies and remembers what it was asked."""

    replies: list
    seen: list = []

    @property
    def _llm_type(self) -> str:
        return "script"

    def bind_tools(self, tools, **kwargs):
        return self

    def _generate(self, messages, stop=None, run_manager=None, **kwargs):
        self.seen.append(list(messages))
        reply = self.replies.pop(0)
        if isinstance(reply, Exception):
            raise reply
        return ChatResult(generations=[ChatGeneration(message=reply)])


def call(name, **args):
    return AIMessage(content="", tool_calls=[{"name": name, "args": args, "id": f"call_{name}"}])


@pytest.fixture
def factory(tmp_path):
    engine = create_engine(f"sqlite:///{tmp_path / 'agent.db'}", connect_args={"check_same_thread": False})
    Base.metadata.create_all(engine)
    yield sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)
    engine.dispose()


@pytest.fixture
def client(factory, monkeypatch):
    monkeypatch.setattr(agent_api, "get_llm_settings", lambda **_: None)
    app = create_app(session_factory=factory, target_engine=factory.kw["bind"], seed_from_excel=False, api_key="")
    with TestClient(app) as http:
        yield http


def use(monkeypatch, *replies):
    model = Script(replies=list(replies))
    monkeypatch.setattr(workspace_chat, "create_llm", lambda: model)
    return model


def register(client, email="owner@example.com", code=None):
    body = client.post(
        "/auth/register",
        json={"email": email, "password": "test-password-1", "full_name": "Test", "company_name": "Demo", "currency": "PKR", "activation_code": code},
    ).json()
    return {"Authorization": f"Bearer {body['token']}"}, f"/workspaces/{body['workspaces'][0]['id']}"


def add_loan(client, company, name, phone="+923001234567", amount=45000):
    headers, base = company
    customer = client.post(f"{base}/customers", json={"full_name": name, "phone": phone}, headers=headers).json()["customer"]
    due = str(datetime.utcnow().date() - timedelta(days=5))
    made = client.post(f"{base}/payments", json={"customer_id": customer["customer_id"], "amount": amount, "due_date": due}, headers=headers)
    assert made.status_code == 200, made.text


def ask(client, company, question, conversation_id=None):
    headers, base = company
    response = client.post(f"{base}/agent/chat", json={"question": question, "conversation_id": conversation_id}, headers=headers)
    assert response.status_code == 200, response.text
    return [json.loads(line) for line in response.text.splitlines()]


def saved(client, company, conversation_id):
    headers, base = company
    return client.get(f"{base}/agent/conversations/{conversation_id}", headers=headers).json()["messages"]


def test_answer_streams_uses_tools_and_is_saved(client, monkeypatch):
    company = register(client)
    add_loan(client, company, "Ayesha Khan")
    model = use(monkeypatch, call("list_loans", which="overdue"), AIMessage(content="Ayesha Khan is overdue."))

    events = ask(client, company, "Who is overdue?")

    assert events[0]["type"] == "start" and events[-1]["type"] == "done"
    assert any(e["type"] == "step" and e["done"] for e in events)
    assert "".join(e["text"] for e in events if e["type"] == "token") == "Ayesha Khan is overdue."
    assert "Ayesha Khan" in str(model.seen[1][-1].content)  # the tool result reached the model

    # A refresh reads the same conversation back.
    question, answer = saved(client, company, events[0]["conversation"]["id"])
    assert question["content"] == "Who is overdue?"
    assert answer["status"] == "done" and answer["content"] == "Ayesha Khan is overdue."
    assert answer["steps"] == [{"label": "Looking through the loans"}]
    assert answer["references"][0]["name"] == "Ayesha Khan"
    headers, base = company
    listed = client.get(f"{base}/agent/conversations", headers=headers).json()["conversations"]
    assert [c["title"] for c in listed] == ["Who is overdue?"]


def test_follow_up_question_carries_the_saved_history(client, monkeypatch):
    company = register(client)
    model = use(monkeypatch, AIMessage(content="Nobody is late."), AIMessage(content="Nothing next week either."))
    first = ask(client, company, "Who is late?")[0]["conversation"]["id"]
    ask(client, company, "And next week?", first)
    assert [m.content for m in model.seen[1][1:]] == ["Who is late?", "Nobody is late.", "And next week?"]


def test_a_failed_answer_is_kept_with_the_question(client, monkeypatch):
    company = register(client)
    use(monkeypatch, RuntimeError("secret detail sk-123"))
    events = ask(client, company, "Who is late?")
    answer = events[-1]["message"]
    assert answer["status"] == "failed" and "sk-123" not in answer["content"]
    assert [m["role"] for m in saved(client, company, events[0]["conversation"]["id"])] == ["user", "assistant"]


def test_tools_and_conversations_stay_inside_one_company_and_person(client, factory, monkeypatch):
    owner = register(client)
    add_loan(client, owner, "Ayesha Khan")
    code = activation_code(client, owner[0], "other@example.com")
    other = register(client, "other@example.com", code)
    add_loan(client, other, "Bilal Ahmed", "+923009999999", 777)

    company_id = other[1].rsplit("/", 1)[1]
    tools = {t.name: t for t in workspace_chat.build_tools(factory, company_id)}
    everything = str([tools[name].invoke({}) for name in ("portfolio_totals", "list_loans", "list_reminder_drafts", "survey_answers")])
    everything += str(tools["find_borrowers"].invoke({"name": "a"}))
    assert "Bilal Ahmed" in everything and "Ayesha" not in everything

    use(monkeypatch, AIMessage(content="Hello."))
    mine = ask(client, owner, "Hi")[0]["conversation"]["id"]
    headers, base = other
    assert client.get(f"{base}/agent/conversations/{mine}", headers=headers).status_code == 404
    assert client.delete(f"{base}/agent/conversations/{mine}", headers=headers).status_code == 404
    assert client.get(f"{owner[1]}/agent/conversations", headers=headers).status_code == 404
    assert client.post(f"{base}/agent/chat", json={"question": "Hi", "conversation_id": mine}, headers=headers).status_code == 404


def test_one_answer_at_a_time_and_old_ones_show_as_interrupted(client, factory, monkeypatch):
    company = register(client)
    use(monkeypatch, AIMessage(content="Hello."))
    conversation = ask(client, company, "Hi")[0]["conversation"]["id"]
    with factory() as db:
        answer = db.query(AgentMessage).filter(AgentMessage.role == "assistant").one()
        answer.status, answer.content = "working", ""
        db.commit()
    headers, base = company
    busy = client.post(f"{base}/agent/chat", json={"question": "Again"}, headers=headers)
    assert busy.status_code == 409
    with factory() as db:
        answer = db.query(AgentMessage).filter(AgentMessage.role == "assistant").one()
        answer.created_at = datetime.utcnow() - timedelta(minutes=10)
        db.commit()
    assert saved(client, company, conversation)[-1]["status"] == "failed"


def test_answer_is_saved_even_when_nobody_waits_for_it(client, factory, monkeypatch):
    company = register(client)
    use(monkeypatch, AIMessage(content="Done later."))
    company_id = company[1].rsplit("/", 1)[1]
    with factory() as db:
        from app.database.models import User

        user_id = db.query(User.id).first()[0]
        _, _, answer, history = workspace_chat.start_turn(db, company_id, user_id, None, "Hi")
    # The stream is created and thrown away, as when a tab is closed.
    workspace_chat.stream_answer(
        session_factory=factory, company_id=company_id, company_name="Demo", currency="PKR",
        answer_id=answer.id, question="Hi", history=history,
    )
    for _ in range(100):
        with factory() as db:
            if db.get(AgentMessage, answer.id).status != "working":
                break
        time.sleep(0.05)
    with factory() as db:
        assert db.get(AgentMessage, answer.id).content == "Done later."


def test_delete_removes_the_conversation(client, monkeypatch):
    company = register(client)
    use(monkeypatch, AIMessage(content="Hello."))
    conversation = ask(client, company, "Hi")[0]["conversation"]["id"]
    headers, base = company
    assert client.delete(f"{base}/agent/conversations/{conversation}", headers=headers).status_code == 200
    assert client.get(f"{base}/agent/conversations", headers=headers).json()["conversations"] == []
