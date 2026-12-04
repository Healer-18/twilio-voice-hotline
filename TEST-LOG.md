# Test Log — Tongtu Voice Hotline

**Date:** 2026-12-04 (UTC 03:18, Beijing 11:18) · **Env:** Node v24.22.1, no LLM key, no Twilio account
**Command:** `npm install && npm test` — **24 / 24 pass** (2.4 s)

## Suites

| Suite | Tests | Covers |
|---|---|---|
| `tests/freight.test.js` | 11 | tracking normalisation/extraction/lookup, quote maths per lane & container type, unknown-lane refusal, intent routing, lane table |
| `tests/agent.test.js` | 9 | tracking/quote/human/goodbye/hours/booking turns, safe fallback without LLM (no invented shipments), TwiML builder + fallback TwiML |
| `tests/server.test.js` | 4 | `GET /health`, `POST /voice` (ConversationRelay TwiML), `POST /simulate`, `GET /track/:ref` (200/404), **live mock Conversation Relay WebSocket**: `setup` → `prompt last:true` → final spoken answer; partial prompts (`last:false`) trigger no reply; DTMF 2 → quote flow |

## Live smoke test (real server, `node server.js`, 2026-12-04 03:18 UTC)

- `GET /health` → `{"ok":true,"llm":false}` (deterministic fallback mode, $0)
- `POST /simulate` “Where is shipment TT250001?” → correct status + ETA Dec 16, 2026
- `POST /simulate` “Quote Shanghai to Los Angeles, ocean, one 40HQ” → $1,850, 18 days
- `POST /simulate` “I want to book a shipment” → booking intake questions
- `POST /voice` → `<ConversationRelay url="wss://localhost:3000/ws" …>` TwiML

## Bugs found & fixed during this run

1. `node --test tests/` failed on Node 24 (directory treated as module) → test script now `NODE_ENV=test node --test tests/*.test.js`.
2. Server auto-listened on :3000 at import, breaking the test server → auto-listen skipped when `NODE_ENV=test`.
3. Intent router misrouted “I want to book a shipment” to tracking (bare word “shipment” matched) → booking/quote now checked before tracking; tracking needs a track-word or a reference.
4. 20GP rounding: unit rounded first, then multiplied (was 2035 vs 2036 for 2×20GP).

## NOT tested live (needs Twilio account + number — main-thread steps A–E)

- Real PSTN call through Conversation Relay (STT/TTS audio, barge-in, latency).
- Human-transfer path (`HUMAN_AGENT_NUMBER` unset; agent offers a callback instead).
- Promo-code unlock of Conversation Relay on a trial account.
- LLM streaming path (`streamChat`) — code-reviewed only; no LLM key was available in this environment, so the streamed branch is exercised only by unit-level fallback tests. Recommend one live call with `LLM_API_KEY` set before recording the demo video.
