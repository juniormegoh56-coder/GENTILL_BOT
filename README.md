# GENTILL-BOT 🤖

**GENTILL** is a WhatsApp bot built with [Baileys](https://github.com/WhiskeySockets/Baileys). It replies to messages in **groups and private inbox chats**, and stays **always online**.

## Features

- 💬 Replies in groups and inbox (public mode)
- 🟢 Always online — presence is set to available and refreshed every minute
- 📜 `.menu` command listing all commands
- 👋 Welcome and goodbye messages in groups
- ⚡ `.ping`, `.alive`, `.info`, `.owner`
- 👥 `.tagall`, `.groupinfo` for groups

## Commands

| Command | What it does |
|---|---|
| `.menu` | Show the full command menu |
| `.ping` | Check speed and uptime |
| `.alive` | Bot status |
| `.info` | About GENTILL |
| `.owner` | Contact the owner |
| `.tagall` | Mention everyone in a group |
| `.groupinfo` | Info about the group |

## Setup

1. Get a session ID in `KIRA-MD~` format (Baileys pairing).
2. Set it as the `SESSION_ID` environment variable.
3. Install and run:

```bash
npm install
node index.js
```

## Deploy on Render (free)

This repo includes `render.yaml` for a free Render Web Service:

- Build: `npm install`
- Start: `node index.js`
- Env vars: `SESSION_ID` (secret), `NODE_ENV=production`

> ⚠️ The bot needs a valid `KIRA-MD~` session ID to connect. Without it, it will not start.

## License

MIT
