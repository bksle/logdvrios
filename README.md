# Guild Auto-Role & Logger

A Discord bot that does two things:

1. **Auto-role** — automatically assigns a configured role to every new member.
2. **Logging** — records moderation, member, role, message, and channel events, each to its own dedicated channel.

## Configuration already applied

| Item | ID |
|---|---|
| Auto-role | `1497436038115758160` |
| Ban / unban log | `1502593081885724703` |
| Kick log | `1502593564863893596` |
| Timeout log | `1502593229550391449` |
| Channel create/delete/rename log | `1502593310181822464` |
| Role added/removed log | `1502593385805123684` |
| Message deleted/edited log | `1502593489047912619` |
| Nickname change log | `1502593641900937216` |
| Voice mute/deafen log | `1502594106537279649` |

These are already filled in inside `.env` — you only need to add your bot token.

## Setup

### 1. Create the application
1. Go to https://discord.com/developers/applications → **New Application**.
2. Open **Bot** in the left sidebar → **Add Bot**.
3. Under **Privileged Gateway Intents**, enable:
   - ✅ **Server Members Intent** — required for auto-role and join/leave logs
   - ✅ **Message Content Intent** — required to show message content in delete/edit logs
4. Click **Reset Token**, copy it, and paste it into `.env` as `BOT_TOKEN`. Keep it secret.

### 2. Invite the bot
1. Go to **OAuth2 → URL Generator**.
2. Under **Scopes**, check `bot`.
3. Under **Bot Permissions**, check:
   - `View Audit Log` (needed to identify who performed a kick/ban)
   - `Manage Roles`
   - `View Channels`
   - `Send Messages`
   - `Embed Links`
4. Open the generated URL and add the bot to your server.

**Important:** in Server Settings → Roles, drag the bot's role above the auto-role — Discord won't let a bot assign a role positioned above its own.

### 3. Run it
Requires [Node.js](https://nodejs.org) 18 or later.

```bash
npm install
npm start
```

You should see:

```
[Startup] Logged in as YourBot#0000
[Startup] Watching 1 guild(s)
```

If any log channel ID is ever wrong or the bot loses access to it, you'll see a warning in the console rather than a crash — everything else keeps working.

## Notes

- Kick detection relies on the audit log, so the `View Audit Log` permission is required.
- Deleted messages that weren't already cached (e.g. sent before the bot last started) won't show their original content — this is a Discord API limitation, not a bug.
- Server mute/deafen logs only fire when a moderator applies them — a member muting/deafening themselves is not logged.
- Member join/leave logging is currently disabled (only auto-role assignment still happens on join). Say the word if you want it back, pointed at its own channel.
- Never commit or share your `.env` file or bot token.

## Running 24/7

To keep the bot online even when your computer is off, host it on Railway.

### Option A — connect a GitHub repo (recommended)
1. Push this folder to a **new GitHub repository**. Since `.gitignore` already excludes `.env` and `node_modules`, your token won't be uploaded — just make sure you don't remove `.gitignore` before committing.
2. Go to https://railway.app and sign in with GitHub.
3. **New Project → Deploy from GitHub repo** → pick your repo.
4. Railway auto-detects Node.js and runs `npm install` then `npm start` (from `package.json`), so no extra build config is needed.
5. Open the project → **Variables** tab → add every key from your `.env` file one by one:
   - `BOT_TOKEN`, `AUTO_ROLE_ID`, `BAN_LOG_CHANNEL_ID`, `KICK_LOG_CHANNEL_ID`, `TIMEOUT_LOG_CHANNEL_ID`, `CHANNEL_LOG_CHANNEL_ID`, `ROLE_LOG_CHANNEL_ID`, `MESSAGE_LOG_CHANNEL_ID`, `NICKNAME_LOG_CHANNEL_ID`, `MEMBER_LOG_CHANNEL_ID`
6. Railway redeploys automatically. Check **Deployments → View Logs** — you should see `Logged in as YourBot#0000`.
7. Every time you push a new commit to GitHub, Railway rebuilds and redeploys automatically.

### Option B — deploy directly from your computer (no GitHub)
1. Install the CLI: `npm install -g @railway/cli`
2. In the project folder: `railway login`, then `railway init`
3. Add your variables: `railway variables set BOT_TOKEN=xxx AUTO_ROLE_ID=xxx ...` (repeat for each one, or add them from the dashboard)
4. Deploy: `railway up`

### Notes for Railway specifically
- Discord bots are a background **worker**, not a web service — Railway doesn't need a public URL or a `PORT` variable for this bot to work, just leave it as-is.
- The free tier gives limited monthly usage hours; check Railway's current pricing if you plan to keep this running long-term.
- Never paste your token directly into `index.js` or commit it — always use Railway's **Variables** tab.

