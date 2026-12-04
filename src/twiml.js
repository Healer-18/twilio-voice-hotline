// TwiML for the inbound call: hand the call to Conversation Relay.
// Attribute names follow the Twilio ConversationRelay TwiML reference
// (twilio.com/docs/voice/twiml/connect/conversationrelay).

import { WELCOME } from "./freight.js";

export function buildTwiml({ host, wsPath = "/ws" }) {
  const wsUrl = `wss://${host}${wsPath}`;
  const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
  return `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Connect>
    <ConversationRelay url="${wsUrl}"
      welcomeGreeting="${esc(WELCOME)}"
      language="en-US"
      ttsProvider="Google"
      voice="en-US-Neural2-F"
      transcriptionProvider="Google"
      speechModel="telephony"
      interruptible="true"
      dtmfDetection="true"
      hints="tracking, quote, booking, container, Shanghai, Shenzhen, Los Angeles, Tongtu" />
  </Connect>
</Response>`;
}

/** Plain <Say> fallback if Conversation Relay is unavailable on the account. */
export function buildFallbackTwiml() {
  return `<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Say voice="Google.en-US-Neural2-F">Hello, this is Tongtu Supply Chain. Our AI hotline is being upgraded right now. Please call back in a few minutes, or press 0 to leave a message.</Say>
  <Pause length="1"/>
  <Say voice="Google.en-US-Neural2-F">Thank you for calling Tongtu Supply Chain. Goodbye.</Say>
  <Hangup/>
</Response>`;
}
