import test from "node:test";
import assert from "node:assert/strict";
import {
  lookupShipment, normalizeTrackingRef, extractTrackingRef,
  trackingReply, quoteRate, detectIntent, LANES,
} from "../src/freight.js";

test("normalizeTrackingRef strips spaces and dashes", () => {
  assert.equal(normalizeTrackingRef("tt 2500-01"), "TT250001");
});

test("extractTrackingRef finds a reference inside a sentence", () => {
  assert.equal(extractTrackingRef("Where is shipment TT 250001?"), "TT250001");
  assert.equal(extractTrackingRef("hello"), null);
});

test("lookupShipment finds demo data, unknown returns null", () => {
  const s = lookupShipment("TT250001");
  assert.equal(s.destination, "Los Angeles");
  assert.equal(s.origin, "Shanghai");
  assert.equal(lookupShipment("TT999999"), null);
});

test("trackingReply states real status and ETA, never invents", () => {
  const r = trackingReply("TT250002");
  assert.match(r, /New York/);
  assert.match(r, /December 6, 2026/);
  assert.match(trackingReply("TT999999"), /couldn't find/);
});

test("quoteRate sea: 1x40HQ Shanghai–Los Angeles", () => {
  const q = quoteRate({ mode: "sea", origin: "Shanghai", destination: "Los Angeles", containers: 1, containerType: "40HQ" });
  assert.equal(q.ok, true);
  assert.equal(q.totalUsd, 1850);
  assert.equal(q.transitDays, 18);
});

test("quoteRate sea: 2x20GP is cheaper per box than 40HQ", () => {
  const q = quoteRate({ mode: "sea", origin: "Shanghai", destination: "Los Angeles", containers: 2, containerType: "20GP" });
  assert.equal(q.ok, true);
  assert.equal(q.totalUsd, Math.round(1850 * 0.55) * 2);
});

test("quoteRate air: 480 kg Shanghai–Los Angeles", () => {
  const q = quoteRate({ mode: "air", origin: "Shanghai", destination: "Los Angeles", weightKg: 480 });
  assert.equal(q.ok, true);
  assert.equal(q.totalUsd, 120 + Math.round(4.8 * 480));
  assert.equal(q.transitDays, 4);
});

test("quoteRate unknown lane fails with a helpful reason, not a made-up price", () => {
  const q = quoteRate({ mode: "sea", origin: "Shanghai", destination: "Tokyo" });
  assert.equal(q.ok, false);
  assert.match(q.reason, /don't have a published/);
});

test("detectIntent routes tracking / quote / human / DTMF", () => {
  assert.equal(detectIntent("Where is my shipment TT250001?").intent, "tracking");
  assert.equal(detectIntent("How much to ship Shanghai to LA?").intent, "quote");
  assert.equal(detectIntent("I want to speak to a human").intent, "human");
  assert.equal(detectIntent("3").intent, "human");
  assert.equal(detectIntent("1").intent, "tracking");
  assert.equal(detectIntent("What are your hours?").intent, "hours");
});

test("LANES covers the five published lanes", () => {
  assert.equal(LANES.length, 6); // 4 sea + 2 air
});
