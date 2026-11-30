// GENTILL — AI chat via Google Gemini (free tier).
// Needs a GEMINI_API_KEY env var (free key from Google AI Studio).
// When the key is missing or the API fails, returns null and the
// caller falls back to the built-in pattern chat in lib/chat.js.
//
// Model: tries each model in order until one answers, then remembers
// the working one. Google retired gemini-2.0-flash and gemini-2.5-flash
// for new users (404) and directs code to gemini-3.8-flash, so that
// goes first; gemini-flash-latest stays as a fallback (it can 503
// when demand is high, which is temporary).
const MODELS = (process.env.GEMINI_MODEL || 'gemini-3.8-flash,gemini-flash-latest,gemini-2.5-flash,gemini-2.0-flash')
  .split(',').map(s => s.trim()).filter(Boolean);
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
let workingModel = null;

async function aiChatReply(text, chatId) {
  const key = process.env.GEMINI_API_KEY;
  if (!key || !text) return null;
  const history = histories.get(chatId) || [];
  history.push({ role: 'user', parts: [{ text }] });
  const contents = history.slice(-MAX_TURNS * 2);
  const modelsToTry = workingModel
    ? [workingModel, ...MODELS.filter(m => m !== workingModel)]
    : MODELS;
  for (const model of modelsToTry) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(key)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            system_instruction: { parts: [{ text: SYSTEM }] },
            contents,
            generationConfig: { temperature: 0.9, maxOutputTokens: 250 }
          })
        }
      );
      if (!res.ok) {
        const errBody = await res.text().catch(() => '');
        console.log(`⚠️ Gemini API error: ${res.status} model=${model} ${errBody.slice(0, 200)}`);
        continue;
      }
      const data = await res.json();
      const reply = (data?.candidates?.[0]?.content?.parts || [])
        .map(p => p.text || '').join('').trim();
      if (!reply) continue;
      workingModel = model;
      history.push({ role: 'model', parts: [{ text: reply }] });
      histories.set(chatId, history.slice(-MAX_TURNS * 2));
      return reply;
    } catch (e) {
      console.log(`⚠️ Gemini request failed: model=${model} ${e.message}`);
    }
  }
  history.pop();
  return null;
}

module.exports = { aiChatReply };
