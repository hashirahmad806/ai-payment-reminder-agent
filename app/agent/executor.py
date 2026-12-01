import sys
import time
from typing import Any, TextIO

from langchain_core.messages import BaseMessage, ToolMessage

from app.agent.agent import build_payment_reminder_agent
from app.agent.cli_ui import (
    AnsiTheme,
    StreamMarkdownRenderer,
    TerminalSpinner,
    configure_terminal,
    render_banner,
    render_help_panel,
    render_status_panel,
)
from app.config.settings import get_llm_settings, get_whatsapp_settings
from app.tools.report_tools import generate_reminder_report


def _content_to_text(content: Any) -> str:
    """Normalize string or content-block list into plain text."""
    if isinstance(content, str):
        return content
    if isinstance(content, list):
        parts = [
            block.get("text", "") if isinstance(block, dict) else str(block)
            for block in content
        ]
        return "".join(parts)
    return str(content) if content is not None else ""


def extract_final_reply(result: dict[str, Any]) -> str:
    """Extract readable assistant text from a compiled agent invocation result."""
    messages = result.get("messages", [])
    if not messages:
        return ""

    last_message = messages[-1]
    content = (
        last_message.content
        if isinstance(last_message, BaseMessage)
        else last_message.get("content", "")
    )
    return _content_to_text(content).strip()


def run_agent_instruction(
    instruction: str,
    agent: Any = None,
    history: list[dict[str, Any] | BaseMessage] | None = None,
    thread_id: str | None = None,
) -> str:
    """Run a single natural-language instruction through the payment reminder agent."""
    cleaned = instruction.strip()
    if not cleaned:
        raise ValueError("Instruction must not be empty.")

    compiled_agent = agent or build_payment_reminder_agent()
    messages: list[Any] = list(history) if history else []
    messages.append({"role": "user", "content": cleaned})

    invoke_kwargs: dict[str, Any] = {}
    if thread_id:
        invoke_kwargs["config"] = {"configurable": {"thread_id": thread_id}}

    result = compiled_agent.invoke({"messages": messages}, **invoke_kwargs)
    return extract_final_reply(result)


def stream_agent_instruction(
    instruction: str,
    agent: Any = None,
    history: list[dict[str, Any] | BaseMessage] | None = None,
    thread_id: str | None = None,
    stream: TextIO | None = None,
    use_ansi: bool | None = None,
    show_tool_events: bool = True,
) -> tuple[str, list[Any]]:
    """Stream agent reasoning status, tool progress, and response tokens in real time."""
    cleaned = instruction.strip()
    if not cleaned:
        raise ValueError("Instruction must not be empty.")

    out = stream or sys.stdout
    ansi_enabled = configure_terminal(out) if use_ansi is None else use_ansi
    theme = AnsiTheme(ansi_enabled)
    spinner = TerminalSpinner(out, theme, enabled=ansi_enabled)
    renderer = StreamMarkdownRenderer(out, ansi_enabled=ansi_enabled)

    compiled_agent = agent or build_payment_reminder_agent()
    messages: list[Any] = list(history) if history else []
    messages.append({"role": "user", "content": cleaned})

    stream_kwargs: dict[str, Any] = {"stream_mode": ["messages", "updates"]}
    if thread_id:
        stream_kwargs["config"] = {"configurable": {"thread_id": thread_id}}

    collected_parts: list[str] = []
    new_messages: list[Any] = []
    tool_starts: dict[str, float] = {}
    tool_count = 0
    header_printed = False
    turn_start = time.perf_counter()

    spinner.start("Thinking...")
    try:
        for mode, data in compiled_agent.stream({"messages": messages}, **stream_kwargs):
            if mode == "messages":
                chunk, meta = data
                if meta.get("langgraph_node") != "model":
                    continue

                for tc in getattr(chunk, "tool_call_chunks", None) or []:
                    tool_name = tc.get("name")
                    if tool_name:
                        tool_id = tc.get("id") or tool_name
                        tool_starts.setdefault(tool_id, time.perf_counter())
                        spinner.update(f"Running {tool_name}...")

                text_piece = _content_to_text(getattr(chunk, "content", ""))
                if text_piece:
                    if not header_printed:
                        spinner.stop()
                        out.write(f"\n{theme.green(theme.bold('Agent'))} {theme.dim('▸')} ")
                        out.flush()
                        header_printed = True
                    renderer.write(text_piece)
                    collected_parts.append(text_piece)

            elif mode == "updates" and isinstance(data, dict):
                for node_name, payload in data.items():
                    if not isinstance(payload, dict):
                        continue
                    node_msgs = payload.get("messages", [])
                    new_messages.extend(node_msgs)

                    if node_name == "tools" and show_tool_events:
                        spinner.stop()
                        for msg in node_msgs:
                            if isinstance(msg, ToolMessage):
                                tool_name = msg.name or "tool"
                                start_t = tool_starts.pop(
                                    msg.tool_call_id or tool_name,
                                    turn_start,
                                )
                                elapsed = time.perf_counter() - start_t
                                tool_count += 1
                                out.write(
                                    f"\n  {theme.green('✓')} "
                                    f"{theme.dim(f'{tool_name} ({elapsed:.2f}s)')}"
                                )
                        out.flush()
                        if not header_printed:
                            spinner.start("Composing response...")
    finally:
        spinner.stop()
        renderer.flush()

    final_text = "".join(collected_parts).strip()
    if not final_text and new_messages:
        final_text = extract_final_reply({"messages": new_messages})
        if final_text and not header_printed:
            out.write(f"\n{theme.green(theme.bold('Agent'))} {theme.dim('▸')} ")
            renderer.write(final_text)
            renderer.flush()
            header_printed = True

    if header_printed:
        total_elapsed = time.perf_counter() - turn_start
        tool_label = f"{tool_count} tool" if tool_count == 1 else f"{tool_count} tools"
        out.write(f"\n  {theme.dim(f'⏱ {total_elapsed:.1f}s · {tool_label}')}\n")
        out.flush()

    return final_text, new_messages


def run_interactive_cli() -> None:
    """Start a real-time streaming terminal UI for the AI Payment Reminder Agent."""
    ansi_enabled = configure_terminal(sys.stdout)
    theme = AnsiTheme(ansi_enabled)

    try:
        llm_settings = get_llm_settings(require_configured=True)
        whatsapp_settings = get_whatsapp_settings(require_configured=False)
        agent = build_payment_reminder_agent()
    except ValueError as error:
        print(theme.red(f"Agent configuration error: {error}"))
        return

    print(
        render_banner(
            theme=theme,
            provider=llm_settings.provider,
            model=llm_settings.model,
            whatsapp_ready=whatsapp_settings.is_configured,
        )
    )

    history: list[dict[str, Any] | BaseMessage] = []

    while True:
        try:
            sys.stdout.write(f"\n{theme.cyan(theme.bold('You'))} {theme.dim('▸')} ")
            sys.stdout.flush()
            user_input = input().strip()
        except (EOFError, KeyboardInterrupt):
            print(f"\n{theme.dim('Session ended. Goodbye.')}")
            break

        if not user_input:
            continue

        lowered = user_input.lower()
        if lowered in {"exit", "quit", "/exit", "/quit"}:
            print(theme.dim("Goodbye."))
            break
        if lowered == "/help":
            print(render_help_panel(theme))
            continue
        if lowered == "/clear":
            history.clear()
            print(theme.dim("  Conversation history cleared."))
            continue
        if lowered == "/status":
            print(render_status_panel(theme, generate_reminder_report()))
            continue

        try:
            _, turn_messages = stream_agent_instruction(
                user_input,
                agent=agent,
                history=history,
                stream=sys.stdout,
                use_ansi=ansi_enabled,
            )
            history.extend([{"role": "user", "content": user_input}, *turn_messages])
        except KeyboardInterrupt:
            print(f"\n{theme.yellow('Response interrupted.')}")
        except Exception as error:
            print(f"\n{theme.red(f'Error: {error}')}")


if __name__ == "__main__":
    run_interactive_cli()
