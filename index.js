// ============================================================
// GENTILL — WhatsApp Bot
// Replies in groups AND private inbox chats. Always online.
// Session is restored from the SESSION_ID env var (KIRA-MD~ format).
// ============================================================
const {
  default: makeWASocket,
  useMultiFileAuthState,
  DisconnectReason,
  fetchLatestBaileysVersion,
  Browsers
} = require('@whiskeysockets/baileys');
const fs = require('fs');
const path = require('path');
const P = require('pino');
const express = require('express');
const config = require('./setting');
const { handleViewOnce } = require('./lib/viewOnceHandler');
const { aiChatReply } = require('./lib/aiChat');
const groupToggles = require('./lib/groupToggles');
const antiprotect = require('./plugins/antiprotect');
const downloadPlugins = require('./plugins/download');

const PREFIX = config.PREFIX || '.';
const BOT_NAME = config.BOT_NAME || 'GENTILL';
const OWNER_NUMBER = (config.OWNER_NUMBER || '2348030559356').replace(/[^0-9]/g, '');
const OWNER_NAME = config.OWNER_NAME || '☠️BEOWULF☠️';
const ownerJid = OWNER_NUMBER + '@s.whatsapp.net';

// ---------------- Session handling (KIRA-MD~ format) ----------------
const AUTH_DIR = path.join(__dirname, 'auth_info_baileys');
const CREDS = path.join(AUTH_DIR, 'creds.json');

if (!fs.existsSync(CREDS)) {
  if (!config.SESSION_ID) {
    console.log('❌ SESSION_ID missing');
    process.exit(1);
  }
  const session = config.SESSION_ID.trim();
  if (!session.includes('KIRA-MD~')) {
    console.log('❌ Invalid KIRA-MD session format');
    process.exit(1);
  }
  const decoded = Buffer.from(session.substring(7), 'base64').toString('utf8');
  JSON.parse(decoded); // throws if the session is not valid JSON
  fs.mkdirSync(AUTH_DIR, { recursive: true });
  fs.writeFileSync(CREDS, decoded, { encoding: 'utf8' });
  console.log('♻️ GENTILL session restored successfully');
}

// ---------------- Plugin loader ----------------
const plugins = [];
const PLUGIN_DIR = path.join(__dirname, 'plugins');
if (fs.existsSync(PLUGIN_DIR)) {
  for (const file of fs.readdirSync(PLUGIN_DIR).filter(f => f.endsWith('.js'))) {
    try {
      const loaded = require(path.join(PLUGIN_DIR, file));
      const list = Array.isArray(loaded) ? loaded : [loaded];
      for (const plugin of list) {
        if (plugin && plugin.command) {
          plugins.push(plugin);
          console.log(`🔌 Loaded plugin: ${file} (${[].concat(plugin.command).join(', ')})`);
        }
      }
    } catch (e) {
      console.log(`⚠️ Failed to load plugin ${file}: ${e.message}`);
    }
  }
}
console.log(`✅ Plugins loaded: ${plugins.length}`);

// ---------------- Web server (keeps the Render Web Service alive) ----------------
const app = express();
const port = process.env.PORT || 9090;
app.get('/', (req, res) => res.send(`${BOT_NAME} Bot is running ✅`));
app.get('/ping', (req, res) => res.json({ status: 'online', bot: BOT_NAME }));
app.listen(port, '0.0.0.0', () => console.log(`🌐 Web server running on port ${port}`));

// ---------------- Helpers ----------------
function getBody(msg) {
  const m = msg.message || {};
  return (
    m.conversation ||
    m.extendedTextMessage?.text ||
    m.imageMessage?.caption ||
    m.videoMessage?.caption ||
    ''
  ).trim();
}

function participantId(p) {
  return typeof p === 'string' ? p : p?.id || '';
}

// ---------------- Mode: private = owner only, public = everyone ----------------
// Starts from setting.js MODE (default "private"); the owner can switch it
// live with the .mode command.
let currentMode = (config.MODE || 'private').toLowerCase();
function isOwnerJid(jid) {
  if (!jid) return false;
  return jid === ownerJid || jid.startsWith(OWNER_NUMBER + '@') || jid.startsWith(OWNER_NUMBER + ':');
}
function setMode(mode) {
  currentMode = mode;
  console.log(`⚙️ Mode set to: ${currentMode}`);
}

// ---------------- Paused chats ----------------
// The owner can pause the bot in one chat with .pause and bring it back
// with .resume, so he can talk to that person himself without the bot
// jumping in. Commands still work in a paused chat (that is how .resume
// gets through). In-memory only: a bot restart clears paused chats.
const pausedChats = new Set();
function isChatPaused(jid) { return pausedChats.has(jid); }
function setChatPaused(jid, paused) {
  if (paused) pausedChats.add(jid); else pausedChats.delete(jid);
  console.log(`⏸️ Chat ${paused ? 'paused' : 'resumed'}: ${jid}`);
}

// ---------------- Bot ----------------
let sock = null;
let reconnectTimer = null;

async function startBot() {
  const { version } = await fetchLatestBaileysVersion();
  const { state, saveCreds } = await useMultiFileAuthState(AUTH_DIR);

  sock = makeWASocket({
    version,
    auth: state,
    printQRInTerminal: false,
    browser: Browsers.ubuntu('Chrome'),
    logger: P({ level: 'silent' })
  });

  sock.ev.on('creds.update', saveCreds);

  // ---- Track messages the bot itself sends, so their echoes back
  // from WhatsApp are not answered (that would loop forever) ----
  const sentMsgIds = new Set();
  const rawSend = sock.sendMessage.bind(sock);
  sock.sendMessage = async (...args) => {
    const sent = await rawSend(...args);
    if (sent && sent.key && sent.key.id) {
      sentMsgIds.add(sent.key.id);
      setTimeout(() => sentMsgIds.delete(sent.key.id), 10 * 60 * 1000);
    }
    return sent;
  };

  // ---- Always online: set presence to available and refresh it ----
  const stayOnline = async () => {
    try { await sock.sendPresenceUpdate('available'); } catch (e) { /* socket not ready yet */ }
  };
  const onlineTimer = setInterval(stayOnline, 60 * 1000);

  sock.ev.on('connection.update', async (update) => {
    const { connection, lastDisconnect } = update;
    if (connection === 'open') {
      console.log('✅ Bot connected to WhatsApp!');
      await stayOnline();
      // Tell the owner the bot is live (correct owner JID)
      try {
        await sock.sendMessage(ownerJid, {
          text: `✅ *${BOT_NAME} CONNECTED SUCCESSFULLY*\n\n🤖 Bot is online and ready.\n📩 Send ${PREFIX}menu to see commands.`
        });
      } catch (e) {
        console.log('⚠️ Could not send owner connection message:', e.message);
      }
    }
    if (connection === 'close') {
      clearInterval(onlineTimer);
      const code = lastDisconnect?.error?.output?.statusCode;
      console.log(`🔌 Connection closed (code ${code}). Reconnecting...`);
      if (code === DisconnectReason.loggedOut || code === 401) {
        console.log('❌ Logged out / session invalid. Set a fresh SESSION_ID and restart.');
        return;
      }
      if (!reconnectTimer) {
        reconnectTimer = setTimeout(() => { reconnectTimer = null; startBot(); }, 5000);
      }
    }
  });

  // ---- Incoming messages: groups AND private inbox ----
  sock.ev.on('messages.upsert', async ({ messages }) => {
    const msg = messages[0];
    if (!msg || !msg.message) return;
    const remoteJid = msg.key.remoteJid;
    const isGroup = remoteJid.endsWith('@g.us');
    const sender = msg.key.participant || msg.key.remoteJid;
    const body = getBody(msg);

    // The bot's own sent message echoing back — never answer it.
    if (msg.key && msg.key.id && sentMsgIds.has(msg.key.id)) return;

    console.log(`📩 Incoming: fromMe=${!!msg.key.fromMe} chat=${isGroup ? 'group' : 'inbox'} sender=${sender} body="${body.slice(0, 80)}"`);

    try { await stayOnline(); } catch (e) { /* ignore */ }

    // ---- Owner check (commands are owner-only in private mode) ----
    const isOwner = isOwnerJid(sender) || !!msg.key.fromMe;

    // View Once messages: detect and ask the sender to resend normally.
    // The bot never opens or saves view-once media.
    try { await handleViewOnce(sock, msg); } catch (e) { /* ignore */ }

    // Mark message as read
    if (config.READ_MESSAGE === 'true' || config.READ_MESSAGE === true) {
      try { await sock.readMessages([msg.key]); } catch (e) { /* ignore */ }
    }

    if (!body) return;

    // ---- Group protection: delete links / status shares from non-admins ----
    // Only in groups where .antilink / .antistatus is ON. Never deletes the
    // owner's, admins' or the bot's own messages, and never deletes bot
    // commands. If a message was deleted, stop processing it.
    try {
      if (await antiprotect.checkAntiprotect(sock, msg, { body, isGroup, sender, isOwner, prefix: PREFIX })) return;
    } catch (e) { console.log('⚠️ Antiprotect check failed:', e.message); }

    // ---- Auto-download: paste a media link and the bot downloads it ----
    // Only for plain messages (never commands, never the bot's own
    // messages). Runs after the anti-link check, so a supported media
    // link in a group with anti-link ON is downloaded, not deleted.
    // If the link was handled, stop processing the message.
    if (!body.startsWith(PREFIX) && !msg.key.fromMe) {
      try {
        const url = downloadPlugins.extractFirstUrl(body);
        if (url && await downloadPlugins.handleAutoDownload(sock, msg, url, { isGroup, sender, isOwner, prefix: PREFIX })) return;
      } catch (e) { console.log('⚠️ Auto-download failed:', e.message); }
    }

    // ---- Commands: in private mode only the owner can use them ----
    if (body.startsWith(PREFIX)) {
      if (currentMode === 'private' && !isOwner) return;
      const [cmdName, ...args] = body.slice(PREFIX.length).trim().split(/\s+/);
      const command = (cmdName || '').toLowerCase();
      console.log(`🔍 Command: ${command} from ${sender} (${isGroup ? 'group' : 'inbox'})`);
      const plugin = plugins.find(p => [].concat(p.command).map(c => c.toLowerCase()).includes(command));
      if (plugin) {
        if (config.AUTO_TYPING === 'true' || config.AUTO_TYPING === true) {
          try { await sock.sendPresenceUpdate('composing', remoteJid); } catch (e) { /* ignore */ }
        }
        try {
          await plugin.run(sock, msg, args, { prefix: PREFIX, botName: BOT_NAME, isGroup, sender, ownerJid, ownerName: OWNER_NAME, ownerNumber: OWNER_NUMBER, isOwner, mode: currentMode, setMode, isChatPaused, setChatPaused });
        } catch (e) {
          console.log(`❌ Command ${command} failed:`, e.message);
          try { await sock.sendMessage(remoteJid, { text: '❌ Something went wrong running that command.' }, { quoted: msg }); } catch (_) { /* ignore */ }
        }
        try { await sock.sendPresenceUpdate('paused', remoteJid); } catch (e) { /* ignore */ }
      }
      return;
    }

    // ---- Human-like chat in the inbox: AI only ----
    // Commands stay owner-only in private mode, but chatting works for
    // anyone who messages the inbox. The pattern fallback was removed
    // on Junior's request: the bot answers with Gemini AI only. If
    // the AI fails, it stays silent (the failure is logged) instead
    // of sending a generic line. A paused chat gets no AI replies at
    // all — the owner paused it with .pause to talk himself.
    if (!isGroup && remoteJid !== 'status@broadcast' && (config.AUTO_REPLY === 'true' || config.AUTO_REPLY === true)) {
      if (isChatPaused(remoteJid)) return;

      // ---- Relay: "tell ☠️BEOWULF☠️ ..." -> forward it to the owner ----
      // Anyone chatting with the bot can ask it to pass a message to
      // ☠️BEOWULF☠️. The bot sends it to the owner's number (2348030559356)
      // and confirms to the sender. Works for everyone, not just the
      // owner, because reaching ☠️BEOWULF☠️ is the whole point of it.
      // Strip emoji/symbols so "tell ☠️BEOWULF☠️ ..." matches like "tell Beowulf ...".
      const relayBody = body.replace(/[^\p{L}\p{N}\s.,!?':;\-]/gu, '').replace(/\s+/g, ' ').trim();
      const relayMatch = relayBody.match(/^(?:tell|message|pass(?: a message)? to)\s+(?:junior|my owner|the owner|beowulf)\b\s*[:,\-]?\s*(.+)$/i);
      if (relayMatch) {
        let relayText = (relayMatch[1] || '').trim().replace(/^that\s+/i, '');
        if (relayText) {
          const from = String(sender || remoteJid).replace(/@.*$/, '');
          try {
            await sock.sendMessage(ownerJid, {
              text: `💬 *Message for you from ${from}:*\n\n${relayText}\n\n— sent via ${BOT_NAME}`
            });
            await sock.sendMessage(remoteJid, {
              text: `✅ Done — I told ☠️BEOWULF☠️: "${relayText}"`
            }, { quoted: msg });
          } catch (e) {
            console.log('⚠️ Relay failed:', e.message);
          }
          return;
        }
      }

      const reply = await aiChatReply(body, remoteJid);
      if (reply) {
        try {
          await sock.sendPresenceUpdate('composing', remoteJid);
          await new Promise(r => setTimeout(r, 800 + Math.random() * 1200));
          await sock.sendMessage(remoteJid, { text: reply }, { quoted: msg });
          await sock.sendPresenceUpdate('paused', remoteJid);
        } catch (e) { /* ignore */ }
      }
      return;
    }

    // ---- Simple auto-reply to greetings in groups ----
    // (owner-only in private mode, like commands)
    if (isGroup && (config.AUTO_REPLY === 'true' || config.AUTO_REPLY === true)) {
      if (isChatPaused(remoteJid)) return;
      if (currentMode === 'private' && !isOwner) return;
      const low = body.toLowerCase();
      if (['hi', 'hello', 'hey', 'hii', 'hello bot'].includes(low)) {
        try {
          await sock.sendMessage(remoteJid, {
            text: `👋 Hello! I am *${BOT_NAME}*.\nSend *${PREFIX}menu* to see what I can do.`
          }, { quoted: msg });
        } catch (e) { /* ignore */ }
      }
    }
  });

  // ---- Welcome / Goodbye in groups ----
  sock.ev.on('group-participants.update', async (update) => {
    try {
      const groupJid = update.id;
      const metadata = await sock.groupMetadata(groupJid).catch(() => null);
      const groupName = metadata?.subject || 'this group';
      const count = metadata?.participants?.length || '';
      for (const raw of update.participants || []) {
        const user = participantId(raw);
        if (!user) continue;
        const mention = user.split('@')[0];
        if (update.action === 'add' && groupToggles.isWelcomeOn(groupJid, config.SEND_WELCOME === 'true' || config.SEND_WELCOME === true)) {
          await sock.sendMessage(groupJid, {
            text: `👋 Welcome @${mention} to *${groupName}*!\nMembers: ${count}\n\nSend *${PREFIX}menu* to see what ${BOT_NAME} can do.`,
            mentions: [user]
          });
        }
        if (update.action === 'remove' && groupToggles.isGoodbyeOn(groupJid, config.GOODBYE === 'true' || config.GOODBYE === true)) {
          await sock.sendMessage(groupJid, {
            text: `👋 @${mention} left *${groupName}*.\nWe'll miss you!`,
            mentions: [user]
          });
        }
      }
    } catch (e) {
      console.log('⚠️ Welcome/Goodbye error:', e.message);
    }
  });
}

startBot().catch(err => {
  console.error('❌ Failed to start bot:', err);
  process.exit(1);
});
