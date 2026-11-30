// GENTILL — AI chat via Google Gemini (free tier).
// Needs a GEMINI_API_KEY env var (free key from Google AI Studio).
// The bot asks Google which models actually exist for this key and
// picks one that supports generateContent — no hard-coded model name,
// so a retired model can never break it again. If the list call
// fails, it falls back to trying known model names in order.
// When the key is missing or every call fails, returns null (the bot
// stays silent in the inbox; the failure is logged).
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
let workingModel = null; // full resource name, e.g. 'models/gemini-3.8-flash'
let discoveryTried = false;

async function discoverModel(key) {
  if (discoveryTried) return workingModel;
  discoveryTried = true;
  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(key)}&pageSize=100`
    );
    if (!res.ok) {
      console.log('⚠️ Gemini model list error:', res.status, (await res.text().catch(() => '')).slice(0, 200));
      return null;
    }
    const data = await res.json();
    const usable = (data.models || []).filter(m =>
      (m.supportedGenerationMethods || []).includes('generateContent'));
    console.log('🤖 Gemini models available:', usable.map(m => m.name).join(', '));
    const pick = usable.find(m => /flash/i.test(m.name)) || usable[0];
    if (pick) {
      workingModel = pick.name;
      console.log('🤖 Gemini using model:', workingModel);
    }
    return workingModel;
  } catch (e) {
    console.log('⚠️ Gemini model list failed:', e.message);
    return null;
  }
}

async function aiChatReply(text, chatId) {
  const key = process.env.GEMINI_API_KEY;
  if (!key || !text) return null;

  if (!workingModel) await discoverModel(key);

  // Discovered model first, then known names as backup.
  const modelsToTry = [];
  if (workingModel) modelsToTry.push(workingModel);
  for (const name of ['gemini-3.8-flash', 'gemini-flash-latest', 'gemini-2.5-flash', 'gemini-2.0-flash']) {
    const full = 'models/' + name;
    if (!modelsToTry.includes(full)) modelsToTry.push(full);
  }

  const history = histories.get(chatId) || [];
  history.push({ role: 'user', parts: [{ text }] });
  const contents = history.slice(-MAX_TURNS * 2);

  for (const model of modelsToTry) {
    const urlModel = model.replace(/^models\//, '');
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${urlModel}:generateContent?key=${encodeURIComponent(key)}`,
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
        console.log(`⚠️ Gemini API error: ${res.status} model=${urlModel} ${errBody.slice(0, 200)}`);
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
      console.log(`⚠️ Gemini request failed: model=${urlModel} ${e.message}`);
    }
  }
  history.pop();
  return null;
}

module.exports = { aiChatReply };
