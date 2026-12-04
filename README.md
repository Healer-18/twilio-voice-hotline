# Tongtu Voice Hotline — AI Phone Agent for Freight Forwarding

**Track 1, Twilio Voice AI Hackathon 2027** · by **Baize** · Jiangxi Tongtu Supply Chain

A real, callable phone hotline: customers dial a Twilio number and talk to an AI agent that **tracks shipments, quotes ocean/air freight, and starts bookings** — in English or Chinese — built on **Twilio Conversation Relay** with a pluggable LLM.

> No Twilio account yet? The same agent runs over HTTP (`POST /simulate`) and in the browser at `http://localhost:3000` — try it without a phone.

## What it does

| Caller says | Agent does |
|---|---|
| “Where is shipment TT250001?” | Looks up the real shipment record — status, location, ETA |
| “Quote Shanghai to Los Angeles, ocean, one 40HQ” | Prices it from the published lane table (~$1,850, ~18 days) |
| “I want to book” / “Speak to a human” | Collects booking details / offers transfer to a human agent |
| Press **1 / 2 / 3** | DTMF menu: tracking / quote / human agent |
| Anything else | LLM answers (short, phone-friendly); falls back to a safe menu when no LLM key is set |

**Design rule:** the LLM never invents a tracking status or a price. Tracking and quote answers are always composed from real data (`src/freight.js` + `data/shipments.json`). The LLM only handles open conversation.

## Architecture

```
Caller ──PSTN──▶ Twilio number ──POST /voice──▶ this server (TwiML)
                     │                                  │
                     │  <ConversationRelay url=wss://…/ws>
                     ▼                                  ▼
              Conversation Relay ◀──WebSocket──▶ src/relay.js
              (STT + TTS, Google)        │  intent router (src/freight.js)
                                          ├─▶ tracking / quote tables (deterministic)
                                          └─▶ LLM, OpenAI-compatible, streamed
                                              (src/llm.js — optional; $0 fallback)
```

See [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) and [`docs/architecture.svg`](docs/architecture.svg).

## Quick start (local, $0, no Twilio account)

```bash
npm install
npm test            # 24 tests: freight logic, agent, TwiML, HTTP + live WebSocket
npm start           # http://localhost:3000
curl -X POST localhost:3000/simulate \
  -H 'Content-Type: application/json' \
  -d '{"text":"Where is shipment TT250001?"}'
```

Demo shipments: `TT250001`–`TT250006`. Published lanes: Shanghai→Los Angeles (sea/air), Shenzhen→New York, Ningbo→Rotterdam, Guangzhou→Sydney, Shenzhen→Chicago (air).

## Going live with Twilio (main thread — see SUBMISSION-CHECKLIST.md)

1. Create a **free Twilio trial account** (no credit card; includes 75 min of calls). Apply for the **$25 hackathon promo code** before 2027-01-22 12:00 PT — Conversation Relay is **not** available on a plain trial account, the promo credit unlocks it.
2. Expose this server publicly (ngrok for a demo, or `fly launch` — `fly.toml` + `Dockerfile` included), set `PUBLIC_HOST` to that domain.
3. Buy/claim a Twilio phone number, set its Voice webhook to `POST https://<PUBLIC_HOST>/voice`.
4. Call the number. That is the whole demo — no other setup.
5. Optional: set `LLM_API_KEY` (+ `LLM_MODEL`, `LLM_BASE_URL`) for open-conversation replies. Without it the hotline still fully works for tracking, quotes and bookings.

```bash
cp .env.example .env   # fill in PUBLIC_HOST, LLM_API_KEY …
npm start
```

## Cost (demo budget)

| Item | Cost |
|---|---|
| Twilio trial | $0 (75 min included) |
| $25 promo code | $0, unlocks Conversation Relay |
| LLM `gpt-4o-mini` | ~$0.01–0.03 per 3-minute call; **$0 in fallback mode** |
| Fly.io smallest VM | ~$0 when suspended (`auto_stop_machines = "suspend"`) |
| **Total for the demo video + judging calls** | **≈ $0–1** |

## Project layout

```
server.js              Express + WebSocket entry point
src/
  freight.js           tracking lookup, rate-quote engine, intent router (pure, tested)
  agent.js             conversation logic; deterministic facts + LLM for open chat
  llm.js               OpenAI-compatible streaming client (no SDK)
  relay.js             Conversation Relay WebSocket protocol handler
  twiml.js             <ConversationRelay> TwiML builder
data/shipments.json    demo shipment records (6 shipments)
public/index.html      browser demo of the agent (no phone needed)
tests/                 node --test suites (offline, no keys, no network)
docs/ARCHITECTURE.md   design decisions, sequence diagrams, failure modes
docs/demo-video-script.md   <3-minute demo video script (English, shot-by-shot)
SUBMISSION-CHECKLIST.md     Devpost checklist with status per item
```

## Testing

`npm test` runs 24 tests with Node's built-in runner — no keys, no network:

- **Freight logic**: tracking normalisation, quote maths per lane/container, unknown-lane refusal (no invented prices).
- **Agent**: tracking/quote/human/goodbye/hours/booking turns, safe fallback without an LLM.
- **TwiML**: `<ConversationRelay>` points at `wss://…/ws`, DTMF on.
- **Server (live)**: `/health`, `/voice`, `/simulate`, `/track/:ref`, plus a mock Conversation Relay WebSocket client that sends `setup` → `prompt (last:true)` and expects a spoken answer, and verifies partial prompts (`last:false`) trigger no reply.

What is **not** yet tested live (needs a Twilio number — see checklist): an actual PSTN call through Conversation Relay, real STT/TTS audio quality, and the human-transfer path (`HUMAN_AGENT_NUMBER` is unset on the trial account, so the agent offers a callback instead).

## License

MIT — see [LICENSE](LICENSE).
