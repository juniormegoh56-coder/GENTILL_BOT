module.exports = {
// Add Your Session Id Starting With KIRA-MD~ Here
SESSION_ID: process.env.SESSION_ID || "",

// Bot identity
BOT_NAME: process.env.BOT_NAME || "GENTILL",
PREFIX: process.env.PREFIX || ".",
MODE: process.env.MODE || "private", // "private": only the owner can use the bot. "public": everyone can.

// Owner (your WhatsApp number, country code, no +)
OWNER_NUMBER: process.env.OWNER_NUMBER || "2348030559356",
OWNER_NAME: process.env.OWNER_NAME || "☠️BEOWULF☠️",

// Behaviour
ALWAYS_ONLINE: process.env.ALWAYS_ONLINE || "true",
READ_MESSAGE: process.env.READ_MESSAGE || "true",
AUTO_TYPING: process.env.AUTO_TYPING || "true",
SEND_WELCOME: process.env.SEND_WELCOME || "true",
GOODBYE: process.env.GOODBYE || "true",
AUTO_REPLY: process.env.AUTO_REPLY || "true",
AUTO_STATUS_SEEN: process.env.AUTO_STATUS_SEEN || "true"
};
