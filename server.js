// Tongtu Voice Hotline — HTTP + WebSocket server.
//   POST /voice    Twilio webhook -> TwiML with <ConversationRelay>
//   WS   /ws       Conversation Relay WebSocket (see src/relay.js)
//   POST /simulate chat with the agent over HTTP (no Twilio needed; used by
//                  tests and by the demo-video fallback)
//   GET  /health   liveness probe
//   GET  /         status page
//   GET  /api/shipments  demo tracking dataset (read-only)

import express from "express";
import { createServer } from "node:http";
import { WebSocketServer } from "ws";
import { appendFileSync, existsSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildTwiml } from "./src/twiml.js";
import { createRelayHandler } from "./src/relay.js";
import { handleTurn } from "./src/agent.js";
import { lookupShipment, LANES } from "./src/freight.js";
import { llmConfigured } from "./src/llm.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const app = express();
app.use(express.json());
app.use(express.urlencoded({ extended: false }));
app.use(express.static(join(__dirname, "public")));

const PORT = parseInt(process.env.PORT || "3000", 10);
const PUBLIC_HOST = process.env.PUBLIC_HOST || `localhost:${PORT}`;

// --- call log (local file only, never committed with real caller numbers) ---
const LOG_DIR = join(__dirname, "data");
function logCall(entry) {
  try {
    appendFileSync(join(LOG_DIR, "calls.jsonl"), JSON.stringify({ ts: new Date().toISOString(), ...entry }) + "\n");
  } catch (err) {
    console.error("[server] call log failed:", err.message);
  }
}

app.get("/health", (_req, res) => res.json({ ok: true, llm: llmConfigured(), time: new Date().toISOString() }));

app.get("/api/shipments", (_req, res) => {
  res.json({ lanes: LANES });
});

app.post("/voice", (req, res) => {
  // Twilio posts CallSid/From/To; we only need the public host for wss://.
  const host = req.get("host")?.includes("localhost") ? PUBLIC_HOST : req.get("host");
  res.type("text/xml").send(buildTwiml({ host: host || PUBLIC_HOST }));
});

app.post("/simulate", async (req, res) => {
  const text = String(req.body?.text || "").trim();
  const history = Array.isArray(req.body?.history) ? req.body.history : [];
  if (!text) return res.status(400).json({ error: "Provide {\"text\": \"...\"}." });
  try {
    const result = await handleTurn(text, history, { lang: req.body?.lang || "en-US" });
    res.json({ reply: result.text, endCall: Boolean(result.endCall), transfer: Boolean(result.transfer), llm: llmConfigured() });
  } catch (err) {
    console.error("[server] /simulate failed:", err.message);
    res.status(500).json({ error: "Agent error. Try again." });
  }
});

app.get("/track/:ref", (req, res) => {
  const s = lookupShipment(req.params.ref);
  if (!s) return res.status(404).json({ error: "Shipment not found." });
  res.json(s);
});

const server = createServer(app);
const wss = new WebSocketServer({ server, path: "/ws" });
wss.on("connection", createRelayHandler({ logCall }));

if (process.env.NODE_ENV !== "test") {
  server.listen(PORT, () => {
    console.log(`Tongtu Voice Hotline listening on :${PORT}`);
    console.log(`  Voice webhook : POST http://localhost:${PORT}/voice`);
    console.log(`  Relay WS      : ws://localhost:${PORT}/ws`);
    console.log(`  LLM configured: ${llmConfigured() ? "yes" : "no (deterministic fallback mode)"}`);
    console.log(`  Public host   : ${PUBLIC_HOST}  (set PUBLIC_HOST to your ngrok / Fly.io domain)`);
  });
}

export { app, server };
