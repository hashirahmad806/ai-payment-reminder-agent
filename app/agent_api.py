"""Routes for the workspace agent: saved conversations and streamed answers."""
from __future__ import annotations

import json
from typing import Any, Callable

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.agent.workspace_chat import conversation_out, is_answering, message_out, start_turn, stream_answer
from app.agent.llm import create_llm
from app.config.settings import get_llm_settings
from app.services.connections import ConnectionProblem, ai_settings_for
from app.database.models import AgentConversation, AgentMessage
from app.services.billing import require_paid
from app.workspaces.dependencies import WorkspaceContext, get_db, get_workspace_context, require_read

MAX_LISTED = 50
MAX_MESSAGES = 200


class AgentQuestion(BaseModel):
    question: str = Field(..., min_length=1, max_length=2000)
    conversation_id: str | None = Field(default=None, max_length=40)


def build_agent_router(session_factory: Callable[[], Session]) -> APIRouter:
    router = APIRouter(prefix="/workspaces/{company_id}/agent", tags=["Workspace Agent"])

    def own_conversation(db: Session, ctx: WorkspaceContext, conversation_id: str) -> AgentConversation:
        found = db.get(AgentConversation, conversation_id)
        # Another person's chat looks the same as one that does not exist.
        if found is None or found.company_id != ctx.company.id or found.user_id != ctx.user.id:
            raise HTTPException(status_code=404, detail="Conversation not found.")
        return found

    @router.get("/conversations")
    def conversations(ctx: WorkspaceContext = Depends(get_workspace_context), db: Session = Depends(get_db)) -> dict[str, Any]:
        require_read(ctx)
        rows = (
            db.query(AgentConversation)
            .filter(AgentConversation.company_id == ctx.company.id, AgentConversation.user_id == ctx.user.id)
            .order_by(AgentConversation.updated_at.desc())
            .limit(MAX_LISTED)
            .all()
        )
        return {"conversations": [conversation_out(row) for row in rows]}

    @router.get("/conversations/{conversation_id}")
    def conversation(conversation_id: str, ctx: WorkspaceContext = Depends(get_workspace_context), db: Session = Depends(get_db)) -> dict[str, Any]:
        require_read(ctx)
        found = own_conversation(db, ctx, conversation_id)
        rows = (
            db.query(AgentMessage)
            .filter(AgentMessage.conversation_id == found.id)
            .order_by(AgentMessage.id.desc())
            .limit(MAX_MESSAGES)
            .all()
        )
        return {"conversation": conversation_out(found), "messages": [message_out(row) for row in reversed(rows)]}

    @router.delete("/conversations/{conversation_id}")
    def delete_conversation(conversation_id: str, ctx: WorkspaceContext = Depends(get_workspace_context), db: Session = Depends(get_db)) -> dict[str, Any]:
        require_read(ctx)
        found = own_conversation(db, ctx, conversation_id)
        db.query(AgentMessage).filter(AgentMessage.conversation_id == found.id).delete()
        db.delete(found)
        db.commit()
        return {"deleted": True}

    @router.post("/chat")
    def chat(payload: AgentQuestion, ctx: WorkspaceContext = Depends(get_workspace_context), db: Session = Depends(get_db)) -> StreamingResponse:
        require_read(ctx)
        require_paid(ctx.company)
        question = payload.question.strip()
        if not question:
            raise HTTPException(status_code=400, detail="Type a question first.")
        try:
            own_ai = ai_settings_for(db, ctx.company.id)
            if own_ai is None:
                get_llm_settings(require_configured=True)
        except ConnectionProblem as exc:
            raise HTTPException(status_code=exc.status_code, detail=str(exc)) from exc
        except ValueError as exc:
            raise HTTPException(status_code=503, detail=str(exc)) from exc
        found = own_conversation(db, ctx, payload.conversation_id) if payload.conversation_id else None
        if is_answering(db, ctx.company.id, ctx.user.id):
            raise HTTPException(status_code=409, detail="The agent is still answering your last question.")
        saved, asked, answer, history = start_turn(db, ctx.company.id, ctx.user.id, found, question)
        opening = {"type": "start", "conversation": conversation_out(saved), "question": message_out(asked), "answer": message_out(answer)}
        rest = stream_answer(
            session_factory=session_factory,
            company_id=ctx.company.id,
            company_name=ctx.company.name,
            currency=ctx.company.currency or "PKR",
            answer_id=answer.id,
            question=question,
            history=history,
            model=None if own_ai is None else create_llm(own_ai),
            can_draft=ctx.role in {"owner", "admin", "operator"},
        )

        def lines():
            yield json.dumps(opening) + "\n"
            for event in rest:
                yield json.dumps(event) + "\n"

        # Proxies must not hold the reply back.
        return StreamingResponse(lines(), media_type="application/x-ndjson", headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})

    return router
