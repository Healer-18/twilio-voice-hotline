import test from "node:test";
import assert from "node:assert/strict";
import { handleTurn } from "../src/agent.js";
import { buildTwiml, buildFallbackTwiml } from "../src/twiml.js";

// No LLM_API_KEY is set in the test env, so handleTurn must answer
// deterministically — this is the offline/fallback mode the demo relies on.

test("handleTurn answers tracking from real data", async () => {
  const r = await handleTurn("Where is shipment TT250001?");
  assert.match(r.text, /Los Angeles/);
  assert.match(r.text, /in transit/);
});

test("handleTurn asks for the number when no reference is given", async () => {
  const r = await handleTurn("I want to track my shipment");
  assert.match(r.text, /tracking number/);
});

test("handleTurn quotes a full lane from the price table", async () => {
  const r = await handleTurn("Quote Shanghai to Los Angeles, ocean, one 40HQ container");
  assert.match(r.text, /1,850/);
  assert.match(r.text, /18 days/);
});

test("handleTurn transfers to a human on request", async () => {
  const r = await handleTurn("Let me speak to a human please");
  assert.equal(r.transfer, true);
});

test("handleTurn ends the call on goodbye", async () => {
  const r = await handleTurn("Thanks, goodbye!");
  assert.equal(r.endCall, true);
});

test("handleTurn gives hours and booking next steps", async () => {
  assert.match((await handleTurn("What are your working hours?")).text, /Monday to Saturday/);
  assert.match((await handleTurn("I want to book a shipment")).text, /origin city/);
});

test("handleTurn falls back safely for open questions without an LLM", async () => {
  const r = await handleTurn("Do you ship live animals?");
  assert.match(r.text, /track a shipment|quote|booking/);
  assert.doesNotMatch(r.text, /TT250/); // must not invent a shipment
});

test("buildTwiml returns ConversationRelay TwiML pointing at wss", () => {
  const xml = buildTwiml({ host: "example.ngrok.app" });
  assert.match(xml, /<ConversationRelay url="wss:\/\/example\.ngrok\.app\/ws"/);
  assert.match(xml, /welcomeGreeting=/);
  assert.match(xml, /Tongtu Supply Chain/);
  assert.match(xml, /dtmfDetection="true"/);
});

test("fallback TwiML is valid and hangs up politely", () => {
  assert.match(buildFallbackTwiml(), /<Hangup\/>/);
});
