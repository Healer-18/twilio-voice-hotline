// Conversation Relay WebSocket handler.
// Protocol (twilio.com/docs/voice/conversationrelay/websocket-messages):
//   inbound : {type:"setup"} {type:"prompt", voicePrompt, lang, last}
//             {type:"dtmf", digit} {type:"interrupt"} {type:"error"}
//   outbound: {type:"text", token, last, interruptible, preemptible}
//             {type:"sendDigits", digits}  {type:"language", ...}
// Notes: only act on prompt messages with last===true (caller finished
// speaking); stream LLM tokens as they arrive for low latency; `preemptible`
// lets a new answer cut off the previous one when the caller interrupts.

import { handleTurn, MENU_REPEAT, SYSTEM_PROMPT } from "./agent.js";
import { streamChat, llmConfigured } from "./llm.js";
import { detectIntent } from "./freight.js";

export function createRelayHandler({ logCall = () => {} } = {}) {
  return function handleConnection(ws, req) {
    const session = {
      id: null, callSid: null, from: null, to: null, lang: "en-US",
      history: [], // [{role, content}]
      currentText: "", // accumulated prompt tokens for this turn
      streaming: false,
      ended: false,
    };

    const send = (obj) => {
      if (ws.readyState === 1) ws.send(JSON.stringify(obj));
    };

    /** Speak `text` to the caller. Streams via the LLM path when the text is
     *  LLM-generated; plain replies are sent as a single final token. */
    async function speak(text, { interruptible = true } = {}) {
      if (!text || session.ended) return;
      session.history.push({ role: "assistant", content: text });
      send({ type: "text", token: text, last: true, interruptible, preemptible: true });
    }

    async function answerTurn(userText) {
      if (!userText.trim() || session.streaming) return;
      session.history.push({ role: "user", content: userText });
      session.streaming = true;
      try {
        // Deterministic intents (tracking / quote / booking / transfer) are
        // answered directly — see agent.js. Only open conversation goes to
        // the LLM, streamed token-by-token.
        const { intent } = detectIntent(userText, session.lang);
        if (intent === "general" && llmConfigured()) {
          let full = "";
          for await (const chunk of streamChat([
            { role: "system", content: SYSTEM_PROMPT },
            ...session.history.slice(-8),
          ])) {
            if (session.ended) break;
            full += chunk;
            send({ type: "text", token: chunk, last: false, interruptible: true, preemptible: true });
          }
          if (full.trim()) {
            send({ type: "text", token: "", last: true, interruptible: true, preemptible: true });
            session.history.push({ role: "assistant", content: full });
          }
          return;
        }
        const result = await handleTurn(userText, session.history, { lang: session.lang });
        await speak(result.text);
        if (result.transfer) {
          // No human desk on the trial account: offer callback, then end.
          await speak("Connecting you now. If no agent answers, please leave a message after the tone.", { interruptible: false });
        }
        if (result.endCall) {
          session.ended = true;
          setTimeout(() => { try { ws.close(); } catch { /* already closed */ } }, 2500);
        }
      } catch (err) {
        console.error("[relay] answerTurn failed:", err.message);
        await speak("Sorry, I missed that — could you say it once more?");
      } finally {
        session.streaming = false;
      }
    }

    ws.on("message", async (raw) => {
      let msg;
      try { msg = JSON.parse(raw.toString()); } catch { return; }
      switch (msg.type) {
        case "setup":
          session.id = msg.sessionId; session.callSid = msg.callSid;
          session.from = msg.from; session.to = msg.to;
          logCall({ event: "setup", sessionId: session.id, callSid: session.callSid, from: session.from, to: session.to });
          break;
        case "prompt":
          // Partial transcripts arrive with last=false; only answer finished turns.
          if (msg.last) {
            const text = (msg.voicePrompt || "").trim();
            if (msg.lang) session.lang = msg.lang;
            if (text) await answerTurn(text);
          }
          break;
        case "dtmf": {
          const digit = String(msg.digit || "");
          const map = {
            1: "I want to track a shipment.",
            2: "I want a freight quote.",
            3: "I want to speak with a human agent.",
            0: MENU_REPEAT,
          };
          if (map[digit]) {
            if (digit === "0") await speak(MENU_REPEAT);
            else await answerTurn(map[digit]);
          }
          break;
        }
        case "interrupt":
          // Caller spoke over the TTS — Conversation Relay already stopped
          // playback; the next finished prompt will be answered normally.
          break;
        case "error":
          console.error("[relay] Conversation Relay error:", msg.description || msg);
          break;
        default:
          break;
      }
    });

    ws.on("close", () => {
      logCall({ event: "end", sessionId: session.id, callSid: session.callSid,
                turns: session.history.filter((h) => h.role === "user").length });
    });
    ws.on("error", (err) => console.error("[relay] ws error:", err.message));
  };
}
