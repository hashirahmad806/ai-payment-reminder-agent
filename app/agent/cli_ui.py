import os
import sys
import threading
import time
from typing import Any, TextIO


def configure_terminal(stream: TextIO | None = None) -> bool:
    """Configure UTF-8 output and ANSI virtual terminal support; return TTY/color readiness."""
    target = stream or sys.stdout
    if hasattr(target, "reconfigure"):
        try:
            target.reconfigure(encoding="utf-8", errors="replace")
        except Exception:
            pass

    if not getattr(target, "isatty", lambda: False)():
        return False

    if os.name == "nt":
        try:
            import ctypes

            kernel32 = ctypes.windll.kernel32
            handle = kernel32.GetStdHandle(-11)  # STD_OUTPUT_HANDLE
            mode = ctypes.c_uint32()
            if kernel32.GetConsoleMode(handle, ctypes.byref(mode)):
                enable_vt = 0x0004
                kernel32.SetConsoleMode(handle, mode.value | enable_vt)
        except Exception:
            return False

    return True


class AnsiTheme:
    """Minimal ANSI styling helper that degrades cleanly when color is disabled."""

    def __init__(self, enabled: bool) -> None:
        self.enabled = enabled

    def wrap(self, code: str, text: str) -> str:
        if not self.enabled:
            return text
        return f"\x1b[{code}m{text}\x1b[0m"

    def bold(self, text: str) -> str:
        return self.wrap("1", text)

    def dim(self, text: str) -> str:
        return self.wrap("2", text)

    def cyan(self, text: str) -> str:
        return self.wrap("36", text)

    def green(self, text: str) -> str:
        return self.wrap("32", text)

    def yellow(self, text: str) -> str:
        return self.wrap("33", text)

    def red(self, text: str) -> str:
        return self.wrap("31", text)


class TerminalSpinner:
    """Non-blocking terminal spinner that updates a single line while waiting."""

    FRAMES = ("⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏")

    def __init__(self, stream: TextIO, theme: AnsiTheme, enabled: bool) -> None:
        self._stream = stream
        self._theme = theme
        self._enabled = enabled
        self._label = "Thinking..."
        self._running = False
        self._lock = threading.Lock()
        self._thread: threading.Thread | None = None

    def start(self, label: str = "Thinking...") -> None:
        with self._lock:
            self._label = label
            if not self._enabled or self._running:
                return
            self._running = True
            self._thread = threading.Thread(target=self._spin, daemon=True)
            self._thread.start()

    def update(self, label: str) -> None:
        with self._lock:
            self._label = label

    def stop(self) -> None:
        thread: threading.Thread | None = None
        with self._lock:
            if not self._running:
                return
            self._running = False
            thread = self._thread
            self._thread = None

        if thread is not None:
            thread.join(timeout=0.3)

        if self._enabled:
            self._stream.write("\r\x1b[2K")
            self._stream.flush()

    def _spin(self) -> None:
        idx = 0
        while True:
            with self._lock:
                if not self._running:
                    break
                label = self._label
            frame = self.FRAMES[idx % len(self.FRAMES)]
            line = f"\r\x1b[2K  {self._theme.cyan(frame)} {self._theme.dim(label)}"
            self._stream.write(line)
            self._stream.flush()
            idx += 1
            time.sleep(0.08)


class StreamMarkdownRenderer:
    """Token-by-token stream formatter for **bold**, `code`, and bullet lists."""

    def __init__(self, stream: TextIO, ansi_enabled: bool) -> None:
        self._stream = stream
        self._ansi = ansi_enabled
        self._at_line_start = True
        self._pending_star = False
        self._pending_bullet_star = False
        self._pending_dash = False
        self._in_bold = False
        self._in_code = False

    def write(self, chunk: str) -> None:
        """Render a streamed chunk immediately to the output stream."""
        if not chunk:
            return

        output: list[str] = []
        for ch in chunk:
            if self._pending_bullet_star:
                self._pending_bullet_star = False
                if ch == " ":
                    output.append("  • ")
                    self._at_line_start = False
                    continue
                if ch == "*":
                    self._toggle_bold(output)
                    self._at_line_start = False
                    continue
                output.append("*" + ch)
                self._at_line_start = ch == "\n"
                continue

            if self._pending_dash:
                self._pending_dash = False
                if ch == " ":
                    output.append("  • ")
                    self._at_line_start = False
                    continue
                output.append("-" + ch)
                self._at_line_start = ch == "\n"
                continue

            if self._pending_star:
                self._pending_star = False
                if ch == "*":
                    self._toggle_bold(output)
                    self._at_line_start = False
                    continue
                output.append("*" + ch)
                self._at_line_start = ch == "\n"
                continue

            if self._at_line_start and ch in ("*", "-"):
                if ch == "*":
                    self._pending_bullet_star = True
                else:
                    self._pending_dash = True
                continue

            if ch == "*":
                self._pending_star = True
                continue

            if ch == "`":
                self._toggle_code(output)
                self._at_line_start = False
                continue

            output.append(ch)
            self._at_line_start = ch == "\n"

        if output:
            self._stream.write("".join(output))
            self._stream.flush()

    def flush(self) -> None:
        """Flush any buffered single marker and reset open ANSI styles."""
        output: list[str] = []
        if self._pending_bullet_star or self._pending_star:
            output.append("*")
            self._pending_bullet_star = False
            self._pending_star = False
        if self._pending_dash:
            output.append("-")
            self._pending_dash = False
        if self._ansi and (self._in_bold or self._in_code):
            output.append("\x1b[0m")
        self._in_bold = False
        self._in_code = False

        if output:
            self._stream.write("".join(output))
            self._stream.flush()

    def _toggle_bold(self, output: list[str]) -> None:
        self._in_bold = not self._in_bold
        if self._ansi:
            output.append("\x1b[1m" if self._in_bold else "\x1b[22m")

    def _toggle_code(self, output: list[str]) -> None:
        self._in_code = not self._in_code
        if self._ansi:
            output.append("\x1b[36m" if self._in_code else "\x1b[39m")


def render_banner(
    theme: AnsiTheme,
    provider: str,
    model: str,
    whatsapp_ready: bool,
) -> str:
    """Build a compact branded terminal header for the interactive CLI."""
    wa_badge = (
        theme.green("WhatsApp Connected")
        if whatsapp_ready
        else theme.yellow("WhatsApp Not Configured")
    )
    title = theme.bold("AI WhatsApp Payment Reminder Agent")
    meta = f"{theme.cyan(provider)} · {model} · {wa_badge}"
    hints = theme.dim("Commands: /status  /help  /clear  exit")
    divider = theme.dim("─" * 62)
    return f"\n{divider}\n  {title}\n  {meta}\n  {hints}\n{divider}"


def render_help_panel(theme: AnsiTheme) -> str:
    """Return quick command and prompt examples for the user."""
    lines = [
        f"\n{theme.bold('Available Commands')}",
        f"  {theme.cyan('/status')}  Show live database payment & reminder counts",
        f"  {theme.cyan('/clear')}   Reset current conversation history",
        f"  {theme.cyan('/help')}    Show this help guide",
        f"  {theme.cyan('exit')}     Quit the agent session",
        f"\n{theme.bold('Example Requests')}",
        "  • Show me overdue payments and total outstanding amount",
        "  • Create pending reminder records for today",
        "  • Show draft messages waiting for approval",
        "  • Approve reminder #12 (confirmed) and run a dry-run send",
    ]
    return "\n".join(lines)


def render_status_panel(theme: AnsiTheme, report: dict[str, Any]) -> str:
    """Format a quick summary panel from generate_reminder_report()."""
    payments = report.get("payments_by_status", {})
    reminders = report.get("reminders_by_status", {})
    outstanding = float(report.get("total_outstanding_amount", 0.0))

    lines = [
        f"\n{theme.bold('Database Status Snapshot')}",
        (
            f"  Payments  ({report.get('total_payments', 0)}): "
            f"overdue={payments.get('overdue', 0)}, "
            f"pending={payments.get('pending', 0)}, "
            f"paid={payments.get('paid', 0)}"
        ),
        f"  Outstanding: {theme.yellow(f'PKR {outstanding:,.2f}')}",
        (
            f"  Reminders ({report.get('total_reminders', 0)}): "
            f"pending={reminders.get('pending', 0)}, "
            f"approved={reminders.get('approved', 0)}, "
            f"mock_sent={reminders.get('mock_sent', 0)}, "
            f"sent={reminders.get('sent', 0)}, "
            f"failed={reminders.get('failed', 0)}"
        ),
    ]
    return "\n".join(lines)
