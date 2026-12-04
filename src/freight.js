// Freight domain logic: shipment tracking + rate quotes.
// Pure functions, no network access — fully unit-testable offline.
// Data lives in ../data/shipments.json (demo dataset for Jiangxi Tongtu
// Supply Chain's US-bound ocean/air lanes).

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const __dirname = dirname(fileURLToPath(import.meta.url));
const SHIPMENTS = JSON.parse(
  readFileSync(join(__dirname, "..", "data", "shipments.json"), "utf8")
);

// ---------------------------------------------------------------------------
// Tracking
// ---------------------------------------------------------------------------

/** Normalise a spoken / typed tracking reference, e.g. "TT 2500 01" -> "TT250001". */
export function normalizeTrackingRef(text = "") {
  return String(text).toUpperCase().replace(/[^A-Z0-9]/g, "");
}

/** Find a tracking reference anywhere inside free text. Returns null if none. */
export function extractTrackingRef(text = "") {
  const compact = normalizeTrackingRef(text);
  // Our references look like TT + 6 digits; also accept a bare 6-digit number.
  const m = compact.match(/TT\d{6}/) || compact.match(/\d{6}/);
  if (!m) return null;
  const ref = m[0].startsWith("TT") ? m[0] : `TT${m[0]}`;
  return SHIPMENTS.some((s) => s.id === ref) ? ref : ref; // return even unknown refs
}

export function lookupShipment(ref) {
  const id = normalizeTrackingRef(ref);
  return SHIPMENTS.find((s) => s.id === id) || null;
}

export function trackingReply(ref) {
  const s = lookupShipment(ref);
  if (!s) {
    return (
      `I couldn't find shipment ${normalizeTrackingRef(ref)} in our system. ` +
      `Please check the number — it starts with T T followed by six digits — ` +
      `or press 3 to speak with a human agent.`
    );
  }
  return (
    `Shipment ${s.id}, ${s.service} from ${s.origin} to ${s.destination}, ` +
    `is currently ${s.status}. ${s.locationDetail} ` +
    `Estimated arrival ${s.eta}. ` +
    `${s.containers} container${s.containers > 1 ? "s" : ""}, ${s.weightKg.toLocaleString("en-US")} kilograms. ` +
    `Anything else I can help with — a rate quote, or a new booking?`
  );
}

// ---------------------------------------------------------------------------
// Rate quotes (deterministic, transparent pricing — no invented rates)
// ---------------------------------------------------------------------------

export const LANES = [
  { origin: "Shanghai", destination: "Los Angeles", mode: "sea", baseUsd: 1850, perKgUsd: 0.0, transitDays: 18, perContainerUsd: 1850 },
  { origin: "Shenzhen", destination: "New York", mode: "sea", baseUsd: 2650, perKgUsd: 0.0, transitDays: 28, perContainerUsd: 2650 },
  { origin: "Ningbo", destination: "Rotterdam", mode: "sea", baseUsd: 2100, perKgUsd: 0.0, transitDays: 30, perContainerUsd: 2100 },
  { origin: "Guangzhou", destination: "Sydney", mode: "sea", baseUsd: 1450, perKgUsd: 0.0, transitDays: 16, perContainerUsd: 1450 },
  { origin: "Shanghai", destination: "Los Angeles", mode: "air", baseUsd: 120, perKgUsd: 4.8, transitDays: 4, perContainerUsd: 0 },
  { origin: "Shenzhen", destination: "Chicago", mode: "air", baseUsd: 150, perKgUsd: 5.6, transitDays: 5, perContainerUsd: 0 },
];

const CONTAINER_TYPES = ["20GP", "40GP", "40HQ"];

/**
 * Quote a lane. `opts`: { origin, destination, mode ('sea'|'air'),
 * weightKg, containers, containerType }.
 * Sea is priced per container; air per kilogram (100 kg minimum billable).
 * Returns { ok, ... } — ok:false carries a human-readable reason.
 */
export function quoteRate(opts = {}) {
  const mode = (opts.mode || "sea").toLowerCase();
  if (!["sea", "air"].includes(mode)) {
    return { ok: false, reason: "Mode must be sea or air freight." };
  }
  const lane = LANES.find(
    (l) =>
      l.mode === mode &&
      l.origin.toLowerCase() === String(opts.origin || "").toLowerCase() &&
      l.destination.toLowerCase() === String(opts.destination || "").toLowerCase()
  );
  if (!lane) {
    const known = LANES.filter((l) => l.mode === mode)
      .map((l) => `${l.origin} to ${l.destination}`)
      .join("; ");
    return {
      ok: false,
      reason:
        `We don't have a published ${mode} rate for that lane yet. ` +
        `Our published ${mode} lanes are: ${known}. ` +
        `For other lanes, press 3 and a human agent will quote you within one working day.`,
    };
  }
  if (mode === "sea") {
    const containers = Math.max(1, parseInt(opts.containers || 1, 10) || 1);
    const type = CONTAINER_TYPES.includes(String(opts.containerType || "").toUpperCase())
      ? String(opts.containerType).toUpperCase()
      : "40HQ";
    const unit = Math.round(lane.perContainerUsd * (type === "20GP" ? 0.55 : type === "40GP" ? 0.9 : 1.0));
    const total = unit * containers;
    return {
      ok: true, mode, origin: lane.origin, destination: lane.destination,
      containers, containerType: type, transitDays: lane.transitDays,
      totalUsd: total, unitUsd: Math.round(unit),
      reply:
        `${mode === "sea" ? "Ocean" : "Air"} freight, ${lane.origin} to ${lane.destination}: ` +
        `${containers} times ${type} at ${Math.round(unit).toLocaleString("en-US")} dollars each, ` +
        `total about ${total.toLocaleString("en-US")} US dollars, transit about ${lane.transitDays} days, ` +
        `port to door, customs clearance included. ` +
        `Shall I start a booking for this, or would you like another quote?`,
    };
  }
  const weightKg = Math.max(100, parseFloat(opts.weightKg || 100) || 100);
  const total = Math.round(lane.baseUsd + lane.perKgUsd * weightKg);
  return {
    ok: true, mode, origin: lane.origin, destination: lane.destination,
    weightKg, transitDays: lane.transitDays, totalUsd: total,
    reply:
      `Air freight, ${lane.origin} to ${lane.destination}, ${weightKg.toLocaleString("en-US")} kilograms: ` +
      `about ${total.toLocaleString("en-US")} US dollars, transit about ${lane.transitDays} days, ` +
      `airport to door. Shall I start a booking for this, or would you like another quote?`,
  };
}

// ---------------------------------------------------------------------------
// Intent routing (deterministic first pass — the LLM never invents
// tracking statuses or prices; facts always come from here)
// ---------------------------------------------------------------------------

export function detectIntent(text = "", lang = "en-US") {
  const t = String(text).toLowerCase();
  const zh = /[\u4e00-\u9fff]/.test(text) || lang.startsWith("zh");
  if (/\b(human|agent|person|representative|operator)\b/.test(t) || t.trim() === "3" || /人工|客服|转接/.test(text)) return { intent: "human", zh };
  if (/\b(book|booking|reserve|ship it|place an order)\b/.test(t) || /订舱|下单|预订|发货/.test(text)) return { intent: "booking", zh };
  if (/\b(quote|price|rate|cost|how much|shipping cost)\b/.test(t) || /报价|运价|多少钱|费用/.test(text)) return { intent: "quote", zh };
  if (/\btrack|tracking|where is|status of\b/.test(t) || /查询|追踪|货物在哪|到哪/.test(text) || extractTrackingRef(text)) return { intent: "tracking", zh, ref: extractTrackingRef(text) };
  if (/\b(hello|hi\b|hey|good morning|good afternoon)\b/.test(t) || /你好|您好/.test(text)) return { intent: "greeting", zh };
  if (/\b(hours|open|working hours|when.*open)\b/.test(t) || /营业时间|几点/.test(text)) return { intent: "hours", zh };
  if (/\b(bye|goodbye|thank|that's all)\b/.test(t) || /再见|谢谢|就这样/.test(text)) return { intent: "goodbye", zh };
  if (t.trim() === "1") return { intent: "tracking", zh };
  if (t.trim() === "2") return { intent: "quote", zh };
  return { intent: "general", zh };
}

export const WELCOME =
  "Hello, this is Tongtu Supply Chain, your freight hotline. " +
  "I can track a shipment, quote ocean or air freight, or start a booking. " +
  "Press 1 for tracking, 2 for a quote, or 3 to speak with a human agent — or just tell me what you need.";

export const MENU_REPEAT =
  "Press 1 to track a shipment, 2 for a rate quote, or 3 to speak with a human agent. Or just tell me what you need.";
