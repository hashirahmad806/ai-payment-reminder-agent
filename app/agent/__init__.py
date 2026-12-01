from importlib import import_module
from typing import Any

_EXPORTS = {
    "DEFAULT_AGENT_TOOLS": ("app.agent.tools", "DEFAULT_AGENT_TOOLS"),
    "SYSTEM_PROMPT": ("app.agent.prompts", "SYSTEM_PROMPT"),
    "build_agent_system_prompt": ("app.agent.prompts", "build_agent_system_prompt"),
    "build_agent_tools": ("app.agent.tools", "build_agent_tools"),
    "build_payment_reminder_agent": ("app.agent.agent", "build_payment_reminder_agent"),
    "create_llm": ("app.agent.llm", "create_llm"),
    "extract_final_reply": ("app.agent.executor", "extract_final_reply"),
    "run_agent_instruction": ("app.agent.executor", "run_agent_instruction"),
    "stream_agent_instruction": ("app.agent.executor", "stream_agent_instruction"),
}

__all__ = list(_EXPORTS)


def __getattr__(name: str) -> Any:
    if name not in _EXPORTS:
        raise AttributeError(f"module {__name__!r} has no attribute {name!r}")
    module_name, attr_name = _EXPORTS[name]
    value = getattr(import_module(module_name), attr_name)
    globals()[name] = value
    return value
