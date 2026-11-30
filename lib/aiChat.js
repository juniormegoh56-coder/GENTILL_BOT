// GENTILL — AI chat via Google Gemini (free tier).
// Needs a GEMINI_API_KEY env var (free key from Google AI Studio).
// When the key is missing or the API fails, returns null and the
// caller falls back to the built-in pattern chat in lib/chat.js.
const MODEL = process.env.GEMINI_MODEL || 'gemini-2.0-flash';
const API_URL = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`;
const MAX_TURNS = 10; // remembered exchanges per chat

const SYSTEM = `You are GENTILL, a friendly WhatsApp chatbot chatting with someone in their inbox. ` +
  `Reply exactly like a normal human friend would: short, casual, warm, 1-3 sentences, ` +
  `plain everyday language, an emoji now and then. Ask follow-up questions to keep the ` +
  `conversation going, remember what the person just told you, and react to it. ` +
  `Never say you are an AI, a language model, or a bot. Never use bullet points, ` +
  `headings, or formal language. If someone asks who you are, say you are GENTILL. ` +
  `If they ask about Junior, say he is your owner. Keep every reply short enough ` +
  `to feel like a real WhatsApp message.`;

const histories = new Map(); // chatId -> [{ role, parts: [{ text }] }]

async function aiChatReply(text, chatId) {
  const key = process.env.GEMINI_API_KEY;
  if (!key || !text) return null;
  const history = histories.get(chatId) || [];
  history.push({ role: 'user', parts: [{ text }] });
  const contents = history.slice(-MAX_TURNS * 2);
  try {
    const res = await fetch(`${API_URL}?key=${encodeURIComponent(key)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: SYSTEM }] },
        contents,
        generationConfig: { temperature: 0.9, maxOutputTokens: 250 }
      })
    });
    if (!res.ok) {
      console.log('⚠️ Gemini API error:', res.status);
      history.pop();
      return null;
    }
    const data = await res.json();
    const reply = (data?.candidates?.[0]?.content?.parts || [])
      .map(p => p.text || '').join('').trim();
    if (!reply) {
      history.pop();
      return null;
    }
    history.push({ role: 'model', parts: [{ text: reply }] });
    histories.set(chatId, history.slice(-MAX_TURNS * 2));
    return reply;
  } catch (e) {
    console.log('⚠️ Gemini request failed:', e.message);
    history.pop();
    return null;
  }
}

module.exports = { aiChatReply };
