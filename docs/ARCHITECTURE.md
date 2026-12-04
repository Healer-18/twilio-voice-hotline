# Architecture — Tongtu Voice Hotline

## Why this shape

A freight hotline is a bad place for an LLM to improvise: a wrong ETA or a
wrong price costs real money. So the system is split in two:

1. **Deterministic core** (`src/freight.js`) — tracking lookup, rate quotes,
   intent routing. Pure functions, 100% unit-tested, no network. This is the
   only place facts come from.
2. **Conversational layer** (`src/agent.js` + `src/llm.js`) — the LLM handles
   greetings, small talk and phrasing, with the factual context injected. If
   no LLM key is configured, the agent degrades gracefully to the
   deterministic core instead of failing — the hotline still tracks, quotes
   and books, at $0.

## Call flow

```
Caller dials Twilio number
  │  PSTN
  ▼
Twilio ──POST /voice──▶ server.js ──▶ buildTwiml()
  │                                     <Connect><ConversationRelay url="wss://HOST/ws" …>
  │                                     welcomeGreeting, Google TTS voice en-US-Neural2-F,
  │                                     Google STT, dtmfDetection=true
  ▼
Conversation Relay opens WebSocket to /ws (src/relay.js)
  │  setup    → session id, callSid, from/to logged to data/calls.jsonl
  │  prompt    → transcript; only last=true is answered (partials ignored)
  │  dtmf      → 1 tracking / 2 quote / 3 human / 0 repeat menu
  │  interrupt → caller spoke over TTS; next finished prompt is answered
  ▼
Intent router (detectIntent)
  ├─ tracking → lookupShipment() → factual spoken answer
  ├─ quote    → quoteRate()       → priced from the published lane table
  ├─ booking / hours / human / goodbye → scripted replies
  └─ general  → LLM streamed token-by-token → text tokens to Relay → speech
                (no LLM key → safe menu fallback)
```

## Files

| File | Responsibility |
|---|---|
| `server.js` | Express app: `/voice`, `/ws`, `/simulate`, `/health`, `/track/:ref`, static demo page |
| `src/twiml.js` | `<ConversationRelay>` TwiML; plain-`<Say>` fallback if Relay is unavailable |
| `src/relay.js` | WebSocket protocol: setup/prompt/dtmf/interrupt/error; streams LLM tokens as `text` messages |
| `src/agent.js` | Turn handling, system prompt, booking/human/goodbye scripts |
| `src/freight.js` | Shipment data access, quote engine, intent detection, DTMF menu |
| `src/llm.js` | OpenAI-compatible streaming chat client (plain `fetch`, no SDK) |
| `data/shipments.json` | 6 demo shipments across the 5 published lanes |

## Key decisions

- **Node.js, 2 dependencies** (`express`, `ws`). Small surface, easy to review, runs anywhere — including Fly.io's free tier and a laptop behind ngrok.
- **No vendor LLM SDK.** Plain `fetch` against any OpenAI-compatible endpoint (OpenAI, DeepSeek, Groq, Ollama). Swap providers by changing two env vars.
- **Streaming replies.** LLM tokens are forwarded to Conversation Relay as they arrive (`last:false` … final `last:true`), so the caller hears speech in well under a second instead of waiting for a full response.
- **Bilingual by design.** `transcriptionLanguage` starts at `en-US`; the agent detects Chinese characters / `lang` from the prompt message and answers in Chinese. Freight customers in China and the US call the same number.
- **DTMF as a safety net.** If speech recognition struggles (accents, noisy warehouse), the caller can press 1/2/3. Every voice path has a keypad equivalent.
- **No secrets in the repo.** `.env.example` only; real keys live in `.env` (git-ignored).

## Failure modes

| Failure | Behaviour |
|---|---|
| No `LLM_API_KEY` | Deterministic fallback; tracking/quotes/bookings still work |
| LLM request fails mid-call | Logged, caller hears “Sorry, I missed that — could you say it once more?” |
| Caller interrupts TTS | Relay stops playback; the finished prompt is answered normally |
| Unknown tracking number | Agent says so plainly and offers a human — never invents a status |
| Unknown lane for a quote | Agent lists the published lanes and offers a human quote |
| Conversation Relay unavailable on the account | `buildFallbackTwiml()` answers with a polite `<Say>` + hangup; fix = apply the $25 promo code (see checklist) |
| WebSocket drops | Relay reconnects if `applicationReconnect` is enabled in TwiML; session state is per-call, so a reconnect resumes cleanly |

## Cost envelope (demo)

Trial account: 75 free minutes. $25 promo code unlocks Conversation Relay.
LLM at `gpt-4o-mini` ≈ $0.01–0.03 per 3-minute call. A 3-minute demo video +
a few judging calls stays well under $1 total; in fallback mode it is $0.
