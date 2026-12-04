# Demo Video Script — Tongtu Voice Hotline (< 3 minutes)

**Format:** screen recording + live phone call, English narration, captions on.
**Target length:** 2 min 30 s. **Total budget for the take:** one Twilio trial call (~3 min of the 75 free minutes) + optional LLM cost ~$0.03.
**Fallback if the live call fails on the day:** record the same three turns against `http://localhost:3000` (the browser demo page) and say so in the voiceover — do not fake a phone call.

## Shot list

| # | Time | Visual | Narration (exact) |
|---|---|---|---|
| 1 | 0:00–0:15 | Title card: “Tongtu Voice Hotline — an AI phone agent for freight forwarding. Track 1.” Cut to phone dialling the Twilio number. | “Every day, freight forwarders miss calls from customers asking the same three questions: where is my shipment, how much does it cost, and can I book it? We built an AI hotline that answers all three — on a real phone call.” |
| 2 | 0:15–0:50 | **Live call, speaker on.** Caller: “Where is shipment TT250001?” Agent answers with status + ETA. Show the shipment record on screen as the agent speaks. | “First, tracking. The agent looks up the real shipment — never guesses. Shanghai to Los Angeles, in transit, arriving December sixteenth.” |
| 3 | 0:50–1:25 | **Live call continues.** Caller: “Quote Shanghai to Los Angeles, ocean, one 40HQ container.” Agent: ~$1,850, ~18 days. Show the rate table on screen. | “Second, quotes. Prices come from our published lane table, so the number the caller hears is the number we charge. Eighteen-fifty, eighteen days, customs included.” |
| 4 | 1:25–1:50 | **Live call continues.** Caller: “I want to book it.” Agent asks origin, destination, container. Caller confirms; agent reads the booking back. | “Third, booking. The agent collects the details and reads them back before anything is confirmed — no silent mistakes.” |
| 5 | 1:50–2:10 | Screen: architecture diagram (`docs/architecture.svg`) + code (repo, `src/freight.js`, `src/relay.js`). Highlight: “LLM never invents prices.” | “Under the hood: Twilio Conversation Relay handles speech. Our server routes every turn — tracking and quotes are deterministic lookups, the LLM only handles open conversation. And it speaks English and Chinese.” |
| 6 | 2:10–2:30 | Screen: terminal running `npm test` (all green) + the repo README. End card: repo URL, “Built by Baize — Jiangxi Tongtu Supply Chain.” | “Twenty automated tests, no API key required to run them. The code is open source — link below. Thanks for watching.” |

## Recording checklist

- [ ] Twilio number live, webhook set to `POST https://<PUBLIC_HOST>/voice` (test-call once before recording).
- [ ] Phone on speaker, quiet room; record system audio for the agent side if possible.
- [ ] Have the three caller lines written on a card: TT250001 tracking; Shanghai→LA 40HQ quote; booking confirmation.
- [ ] If the LLM key is set, keep answers short — the system prompt caps replies at ~60 words.
- [ ] Upload to YouTube as **Unlisted**, title: “Tongtu Voice Hotline — AI Phone Agent for Freight (Twilio Voice AI Hackathon 2027)”, description links the GitHub repo.
- [ ] Paste the YouTube URL into the Devpost submission (see SUBMISSION-CHECKLIST.md).
