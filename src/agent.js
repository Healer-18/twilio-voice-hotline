// Conversation agent: deterministic freight facts + LLM for open conversation.
//
// Design rule that matters for a phone agent: the LLM NEVER invents a
// tracking status or a price. Intent routing runs first (src/freight.js);
// tracking and quote answers are composed from real data. The LLM only
// handles greetings, general questions and phrasing — and it gets the
// factual context injected into its system prompt.

import {
  detectIntent, extractTrackingRef, lookupShipment, quoteRate,
  trackingReply, WELCOME, MENU_REPEAT,
} from "./freight.js";
import { chatOnce, llmConfigured, streamChat } from "./llm.js";

export const SYSTEM_PROMPT = `You are "Tongtu", the AI phone agent for Jiangxi Tongtu Supply Chain, a freight forwarder in Shangrao, Jiangxi, China, specialising in China–USA ocean and air freight (Temu / cross-border e-commerce sellers are a core customer group).
Rules for phone speech:
- Answer in short spoken sentences, one idea at a time. Never read out long lists or URLs.
- Never invent a tracking status, ETA or price. If you do not know a shipment or a rate, say so and offer a human agent.
- If the caller speaks Chinese, answer in Chinese; otherwise answer in English. The caller may mix both.
- Keep every reply under 60 words unless the caller asks for detail.
- Never ask for payment details, passwords or ID numbers on the phone.
- If the caller wants a human, say you will transfer them and stop.`;

const HOURS_REPLY =
  "Our hotline is staffed Monday to Saturday, 9 a.m. to 6 p.m. Beijing time. " +
  "This AI line answers 24 hours a day for tracking, quotes and bookings.";

const BOOKING_REPLY =
  "Happy to start a booking. I need three things: origin city, destination city, " +
  "and either the number of containers for ocean freight, or the weight in kilograms for air freight. " +
  "What are you shipping, and from where to where?";

const HUMAN_REPLY =
  "Of course — I'll transfer you to a human agent now. " +
  "If nobody picks up within a minute, leave your number after the tone and we will call you back within one working hour.";

const GOODBYE_REPLY =
  "Thank you for calling Tongtu Supply Chain. Have a good day — goodbye!";

const GREETING_REPLY =
  "Hello, this is Tongtu Supply Chain. I can track your shipment, quote ocean or air freight, " +
  "or start a booking. What do you need today?";

/** Parse a rough quote request out of free text (best effort; asks follow-ups when vague). */
function parseQuote(text) {
  const t = text.toLowerCase();
  const mode = /\bair\b/.test(t) ? "air" : "sea";
  const cities = ["shanghai", "shenzhen", "ningbo", "guangzhou", "los angeles", "new york", "rotterdam", "sydney", "chicago"];
  const found = cities.filter((c) => t.includes(c));
  const weight = (t.match(/(\d[\d,]*)\s*(kg|kilo)/) || [])[1];
  const containers = (t.match(/(\d+)\s*(x|containers?|40hq|40gp|20gp)/) || [])[1];
  const type = (t.match(/40hq|40gp|20gp/) || [])[0];
  return { mode, found, weightKg: weight ? parseFloat(weight.replace(/,/g, "")) : undefined,
           containers: containers ? parseInt(containers, 10) : undefined, containerType: type };
}

/**
 * Deterministic reply for one caller turn. Returns { text, endCall?, transfer? }.
 * `history` is [{role, content}] for LLM context. Pure except for the optional LLM call.
 */
export async function handleTurn(text, history = [], { lang = "en-US" } = {}) {
  const { intent, zh, ref } = detectIntent(text, lang);

  switch (intent) {
    case "greeting": return { text: GREETING_REPLY };
    case "hours": return { text: HOURS_REPLY };
    case "booking": return { text: BOOKING_REPLY };
    case "human": return { text: HUMAN_REPLY, transfer: true };
    case "goodbye": return { text: GOODBYE_REPLY, endCall: true };
    case "tracking": {
      const r = ref || extractTrackingRef(text);
      if (!r) return { text: "Sure — what is the tracking number? It starts with T T followed by six digits." };
      return { text: trackingReply(r) };
    }
    case "quote": {
      const q = parseQuote(text);
      if (q.found.length >= 2) {
        const res = quoteRate({ mode: q.mode, origin: cap(q.found[0]), destination: cap(q.found[1]),
                                weightKg: q.weightKg, containers: q.containers, containerType: q.containerType });
        if (res.ok) return { text: res.reply };
        return { text: res.reason };
      }
      return { text: "Happy to quote. Which cities, and is it ocean or air freight? For example: Shanghai to Los Angeles, ocean, one 40HQ container." };
    }
    default: break;
  }

  // General conversation: LLM when available, safe fallback otherwise.
  if (llmConfigured()) {
    try {
      const reply = await chatOnce([
        { role: "system", content: SYSTEM_PROMPT },
        ...history.slice(-8),
        { role: "user", content: text },
      ]);
      if (reply.trim()) return { text: reply.trim() };
    } catch (err) {
      console.error("[agent] LLM failed, using fallback:", err.message);
    }
  }
  return {
    text: "I can help with three things: track a shipment — just say the tracking number; " +
          "quote ocean or air freight — say the two cities; or start a booking. " +
          "You can also press 3 to speak with a human agent. What would you like to do?",
  };
}

function cap(s) {
  return s.split(" ").map((w) => w[0].toUpperCase() + w.slice(1)).join(" ");
}

export { WELCOME, MENU_REPEAT, lookupShipment };
