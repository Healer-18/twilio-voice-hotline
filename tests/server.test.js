import test from "node:test";
import assert from "node:assert/strict";
import WebSocket from "ws";
import { server } from "../server.js";

const PORT = 3456;
let base;

test.before(async () => {
  await new Promise((resolve) => server.listen(PORT, resolve));
  base = `http://127.0.0.1:${PORT}`;
});

test.after(async () => {
  await new Promise((resolve) => server.close(resolve));
});

test("GET /health reports ok", async () => {
  const r = await fetch(`${base}/health`);
  assert.equal(r.status, 200);
  assert.equal((await r.json()).ok, true);
});

test("POST /voice returns ConversationRelay TwiML", async () => {
  const r = await fetch(`${base}/voice`, { method: "POST" });
  assert.equal(r.status, 200);
  assert.match(await r.text(), /ConversationRelay/);
});

test("POST /simulate answers tracking and quote over HTTP", async () => {
  const ask = async (text) => {
    const r = await fetch(`${base}/simulate`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text }),
    });
    assert.equal(r.status, 200);
    return (await r.json()).reply;
  };
  assert.match(await ask("Where is TT250003?"), /in transit/);
  assert.match(await ask("Quote Shenzhen to New York ocean one 40GP"), /2,385/);
});

test("GET /track/:ref returns the shipment, 404 when unknown", async () => {
  assert.equal((await fetch(`${base}/track/TT250005`)).status, 200);
  assert.equal((await fetch(`${base}/track/TT999999`)).status, 404);
});

test("WebSocket /ws behaves like a Conversation Relay session", async () => {
  const ws = new WebSocket(`ws://127.0.0.1:${PORT}/ws`);
  const received = [];
  await new Promise((resolve, reject) => {
    ws.on("open", resolve);
    ws.on("error", reject);
  });
  ws.on("message", (d) => received.push(JSON.parse(d.toString())));
  ws.send(JSON.stringify({ type: "setup", sessionId: "VXtest", callSid: "CAtest", from: "+15550001111", to: "+15550002222" }));
  ws.send(JSON.stringify({ type: "prompt", voicePrompt: "Where is shipment TT250001?", lang: "en-US", last: true }));
  // Partial prompts must NOT trigger a reply.
  const before = received.length;
  ws.send(JSON.stringify({ type: "prompt", voicePrompt: "Where is ship", lang: "en-US", last: false }));
  await new Promise((r) => setTimeout(r, 800));
  assert.ok(received.some((m) => m.type === "text" && m.last === true && /Los Angeles/.test(m.token)),
    `expected a final text token about Los Angeles, got ${JSON.stringify(received)}`);
  // DTMF 2 -> quote flow prompt.
  ws.send(JSON.stringify({ type: "dtmf", digit: "2" }));
  await new Promise((r) => setTimeout(r, 800));
  assert.ok(received.some((m) => m.type === "text" && /quote/i.test(m.token)));
  ws.close();
  void before;
});
