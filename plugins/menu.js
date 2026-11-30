// .menu — lists every command the bot has
module.exports = {
  command: ['menu', 'help', 'commands'],
  description: 'Show the command menu',
  category: 'General',
  async run(sock, msg, args, ctx) {
    const { prefix, botName } = ctx;
    const text =
`╭──❍ *${botName} MENU* ❍──╮
│
├─❍ *GENERAL*
│  ${prefix}menu — Show this menu
│  ${prefix}ping — Check if the bot is alive
│  ${prefix}alive — Bot status
│  ${prefix}info — About this bot
│  ${prefix}owner — Contact the owner
│  ${prefix}mode — Show or switch mode (owner only)
│  ${prefix}pause — Pause the bot in this chat (owner only)
│  ${prefix}resume — Resume the bot in this chat (owner only)
│
├─❍ *GROUP*
│  ${prefix}tagall — Mention everyone in the group
│  ${prefix}groupinfo — Info about this group
│
╰──────────────────────❍

> 🤖 ${botName} is always online.
> Works in groups and in your inbox.
> 💬 Just say hi — I chat like a human too.
> 📩 Say "tell Junior ..." and I'll pass your message to him.`;
    await sock.sendMessage(msg.key.remoteJid, { text }, { quoted: msg });
  }
};
