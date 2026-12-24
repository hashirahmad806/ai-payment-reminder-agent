# Late-payment surveys

Approved by the owner on 2026-12-24 ("When payment is late").

**Why:** learn what is holding a late payment up and when the borrower expects to pay.
**Approaches:** WhatsApp replies (chosen) or a web form (simpler, but borrowers may distrust a link about money).

## Behaviour
- One survey per late payment. A person approves the exact text; a test run is the default and live sending is confirmed separately.
- Replies 1 to 4: already paid, will pay soon, need more time, problem with the amount. 2 and 3 get one follow-up, "What date can you pay?". Approving the survey approves the follow-up.
- STOP opts the phone number out of all future surveys.
- A reply never changes a payment. Unclear replies, voice notes and images go to a person.
- "Needs attention": says paid, disputes the amount, asks for more time, unclear reply, failed follow-up, or a promised date that passed unpaid.

## My calls
- One open survey per phone at a time (14 days), so a plain "2" cannot be matched to the wrong payment.
- Replies are matched by fixed rules, not AI. Dates are read day first.
- Replies are read only when the webhook secret is set (`WHATSAPP_APP_SECRET` or `GREEN_API_WEBHOOK_TOKEN`); live sending is refused until then.
- Provider retries are ignored by message id, so nobody gets the follow-up twice.

## Setup
- **Green-API:**
  1. On the server, set `GREEN_API_WEBHOOK_TOKEN` to a long random value.
  2. In the Green-API console, set the webhook URL (`webhookUrl`) to `https://<server>/webhooks/green-api`.
  3. Set the Webhook URL Token (`webhookUrlToken`) to `Bearer <the same value>`.
  4. Turn on incoming messages (`incomingWebhook`) and outgoing message statuses (`outgoingWebhook`).
  5. Saving restarts the instance; settings apply within 5 minutes. The free Developer plan works with 3 chats only.
- **Meta:** set `WHATSAPP_APP_SECRET`, subscribe `/webhooks/whatsapp` to `messages`, get the template below approved, then set `WHATSAPP_SURVEY_TEMPLATE_NAME` (and `WHATSAPP_SURVEY_TEMPLATE_LANGUAGE`, default `en`).

```
Hello {{1}}, your payment of {{2}} was due on {{3}}. What best describes your situation?
1. I have already paid
2. I will pay soon
3. I need more time
4. There is a problem with the amount

Reply with a number, or STOP to opt out of surveys.
```
