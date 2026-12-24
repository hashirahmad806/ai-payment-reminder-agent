# Agent memory and company settings plan

## Part 1: the agent

Problem: the chat lived only in the browser tab, so a refresh lost it. The agent also read the whole loan book for every question, which does not scale.

- Conversations are saved in the database, private to each person inside each company. A refresh or another device shows them again.
- An answer keeps being written and is saved even if the page is closed halfway.
- The agent is a LangGraph agent with read-only tools (totals, borrowers, loans, reminders, survey answers). It fetches only what the question needs. Every tool is locked to one company.
- Replies stream in, with each lookup shown as it happens.
- The agent still cannot approve, send or change anything.

Kept in our own tables rather than a LangGraph checkpointer: it works on both SQLite and PostgreSQL with no new packages, and a conversation can be listed and deleted.

## Part 2: company settings

Each company connects its own accounts in Company Settings (owner or admin only).

| Connection | Choice | Without it |
|---|---|---|
| AI model | OpenAI, Google Gemini or Groq key | The website's built-in AI is used |
| WhatsApp | The company's own number: Green-API, or Meta Cloud API | Nothing is sent. The owner's number is never shared |

Rules:

- Keys are encrypted before they are saved, with a secret that only the server has (`SETTINGS_ENCRYPTION_KEY`). Without that secret, saving a key is refused.
- A saved key is never shown again, only its last four characters.
- A key is checked with the provider before it is saved.
- Replies and delivery receipts from a company's number reach that company only.

## Data must survive restarts

A server that keeps its database in a local file loses everything when it restarts on temporary disk. The owner sees a warning in Settings when that is the case.
