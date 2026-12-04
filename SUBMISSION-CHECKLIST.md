# Devpost Submission Checklist — Twilio Voice AI Hackathon 2027 (Track 1)

**Project:** Tongtu Voice Hotline — AI phone agent for freight forwarding
**Entrant:** Baize (Jiangxi Tongtu Supply Chain) · **Track:** 1 — Voice AI Agent / Automated Phone Hotline
**Rules:** https://twilio.devpost.com/rules · **Deadline:** 2027-01-25 17:00 PT
**Repo:** https://github.com/Healer-18/twilio-voice-hotline

## Done by this package (subagent, 2026-12-04)

| # | Devpost requirement | Status | Evidence |
|---|---|---|---|
| 1 | Built with Twilio Conversation Relay (or Agent Connect / Media Streams / Elastic SIP Trunking) | ✅ Done | `src/twiml.js` (`<ConversationRelay>`), `src/relay.js` (WebSocket protocol) |
| 2 | Real-time interactive voice AI agent, any LLM | ✅ Done | `src/llm.js` (OpenAI-compatible streaming) + deterministic fallback when no key is set |
| 3 | Public GitHub repo with open-source licence | ✅ Done — pushed 2026-12-04 | https://github.com/Healer-18/twilio-voice-hotline — public, MIT `LICENSE`, `main` branch |
| 4 | Working code, runnable | ✅ Done, tested | `npm test` — 24 tests pass offline (freight, agent, TwiML, HTTP + live WebSocket). Run log: `TEST-LOG.md` |
| 5 | Architecture diagram | ✅ Done | `docs/architecture.svg` + `docs/ARCHITECTURE.md` |
| 6 | Demo video script (< 3 min, English) | ✅ Done | `docs/demo-video-script.md` (2 min 30 s, shot-by-shot) |
| 7 | README (English) with setup + cost | ✅ Done | `README.md` |
| 8 | Submission text draft (Devpost “About” fields) | ✅ Done | Below in this file |
| 9 | Bilingual (EN/ZH) support | ✅ Done | Intent + language detection in `src/freight.js` / `src/agent.js` |

## Still to do — main thread (needs accounts / a real phone number)

| # | Task | How | Deadline |
|---|---|---|---|
| A | **Create free Twilio trial account** (no credit card; 75 min included) | twilio.com/try-twilio — do NOT enter card details | before recording |
| B | **Apply for the $25 hackathon promo code** (unlocks Conversation Relay; trial accounts don't have it) | Devpost hackathon page → promo-code form, before **2027-01-22 12:00 PT** (no processing Dec 23–Jan 4) | ASAP, before 2027-01-22 |
| C | **Deploy the server publicly** | `fly launch` (config in `fly.toml` + `Dockerfile`) or ngrok for the recording; set `PUBLIC_HOST` | before recording |
| D | **Get a Twilio phone number, set Voice webhook to `POST https://<PUBLIC_HOST>/voice`** | Twilio Console → Phone Numbers | before recording |
| E | **Live test call** (the one thing not yet verified — see TEST-LOG.md) | Dial the number; run the 3 turns from the video script; check `data/calls.jsonl` | before recording |
| F | **Record + upload demo video (< 3 min) to YouTube (Unlisted)** | Follow `docs/demo-video-script.md` | before 2027-01-25 |
| G | **Submit on Devpost** (Track 1) with repo link, video link, phone number / outbound-trigger instructions | twilio.devpost.com — paste the text draft below | **2027-01-25 17:00 PT** |
| H | (Optional) Set `LLM_API_KEY` for open-conversation replies | `.env` — without it the hotline still works in fallback mode | any time |

## Not yet verified live (honest statement for the submission)

- No real PSTN call through Conversation Relay has been made yet — there is no Twilio account or number. The full relay flow **is** verified locally: `tests/server.test.js` drives a mock Conversation Relay WebSocket client (`setup` → `prompt last:true` → spoken answer; partial prompts ignored; DTMF 2 → quote flow). See `TEST-LOG.md`.
- Real STT/TTS audio quality, interrupt behaviour on a live line, and the human-transfer path are untested until step E. The transfer path currently offers a callback because `HUMAN_AGENT_NUMBER` is unset on a trial account.
- The $25 promo code has **not** been applied for — Conversation Relay is not available on a plain trial account, so step B is on the critical path.

## Devpost submission text (draft — paste into Devpost)

**Title:** Tongtu Voice Hotline — AI Phone Agent for Freight Forwarding

**Tagline:** Call a freight forwarder's hotline and talk to an AI that really tracks shipments, quotes rates, and books cargo.

**About (short):**
Small freight forwarders miss calls — and every missed call is a missed booking. Tongtu Voice Hotline is a real phone agent built on Twilio Conversation Relay: customers dial a number and, in English or Chinese, track a shipment (“Where is TT250001?”), get a binding rate quote from a published lane table, or start a booking. Press 1/2/3 works too, for noisy warehouses where speech recognition struggles.

**What makes it different:** the LLM never invents a tracking status or a price. Tracking and quotes are deterministic lookups; the LLM only handles open conversation, streamed token-by-token for sub-second replies. With no LLM key at all the hotline still fully works — tracking, quotes and bookings — at $0.

**Built with:** Twilio Conversation Relay, Node.js (Express + ws), OpenAI-compatible LLM (gpt-4o-mini default), Fly.io / ngrok.

**Try it:** call [+1 number — fill in after step D] and say “Where is shipment TT250001?”, or try the same agent in your browser at the deployed demo URL. Demo shipments TT250001–TT250006; lanes Shanghai→Los Angeles, Shenzhen→New York, Ningbo→Rotterdam, Guangzhou→Sydney, Shenzhen→Chicago.
