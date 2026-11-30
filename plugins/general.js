// General commands: ping, alive, info, owner
const startTime = Date.now();

function uptime() {
  const s = Math.floor((Date.now() - startTime) / 1000);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return `${h}h ${m}m ${sec}s`;
}

module.exports = [
  {
    command: ['ping'],
    description: 'Check if the bot is alive',
    category: 'General',
    async run(sock, msg, args, ctx) {
      const t0 = Date.now();
      await sock.sendMessage(msg.key.remoteJid, { text: '🏓 Pong!' }, { quoted: msg });
      await sock.sendMessage(msg.key.remoteJid, { text: `⚡ Speed: ${Date.now() - t0}ms\n⏱ Uptime: ${uptime()}` }, { quoted: msg });
    }
  },
  {
    command: ['alive'],
    description: 'Bot status',
    category: 'General',
    async run(sock, msg, args, ctx) {
      await sock.sendMessage(msg.key.remoteJid, {
        text: `✅ *${ctx.botName} is ALIVE*\n\n🟢 Status: Online\n⏱ Uptime: ${uptime()}\n📩 Works in groups and inbox\n\nSend *${ctx.prefix}menu* for commands.`
      }, { quoted: msg });
    }
  },
  {
    command: ['info'],
    description: 'About this bot',
    category: 'General',
    async run(sock, msg, args, ctx) {
      await sock.sendMessage(msg.key.remoteJid, {
        text: `🤖 *${ctx.botName}*\n\n• WhatsApp bot built with Baileys\n• Replies in groups and private chats\n• Always online\n• Prefix: ${ctx.prefix}\n• Owner: ${ctx.ownerJid.split('@')[0]}\n\nSend *${ctx.prefix}menu* to see commands.`
      }, { quoted: msg });
    }
  },
  {
    command: ['owner'],
    description: 'Contact the owner',
    category: 'General',
    async run(sock, msg, args, ctx) {
      await sock.sendMessage(msg.key.remoteJid, {
        text: `👑 *Owner:* ${ctx.ownerJid.split('@')[0]}\n\nwa.me/${ctx.ownerJid.split('@')[0]}`
      }, { quoted: msg });
    }
  }
];
