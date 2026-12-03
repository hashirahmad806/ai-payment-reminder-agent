from collections.abc import Callable, Sequence
from typing import Any

from langchain.agents import create_agent
from langchain_core.language_models import BaseChatModel
from langchain_core.tools import BaseTool
from sqlalchemy.orm import Session

from app.agent.llm import create_llm
from app.agent.prompts import build_agent_system_prompt
from app.agent.tools import build_agent_tools
from app.database.connection import SessionLocal
from app.integrations.whatsapp import GreenAPIClient, WhatsAppClient


def build_payment_reminder_agent(
    model: str | BaseChatModel | None = None,
    tools: Sequence[BaseTool | Callable[..., Any]] | None = None,
    system_prompt: str | None = None,
    checkpointer: Any = None,
    session_factory: Callable[[], Session] = SessionLocal,
    whatsapp_client: WhatsAppClient | GreenAPIClient | None = None,
):
    """Build the compiled LangChain agent graph for payment reminder operations."""
    resolved_model = model if model is not None else create_llm()
    resolved_tools = (
        list(tools)
        if tools is not None
        else build_agent_tools(
            session_factory=session_factory,
            whatsapp_client=whatsapp_client,
        )
    )
    resolved_prompt = system_prompt or build_agent_system_prompt()

    return create_agent(
        model=resolved_model,
        tools=resolved_tools,
        system_prompt=resolved_prompt,
        checkpointer=checkpointer,
        name="payment_reminder_agent",
    )
