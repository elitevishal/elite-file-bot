# ELITEX BOT — updated worker

## Included changes
- English-only bot messages and file captions.
- Public channel button: https://t.me/elitevishal
- Private channel button: https://t.me/+3ACxRd5KaGlhYmM1
- The bot checks membership before delivering a file.
- After a user has joined both channels, opening the same `?start=CODE` link again delivers the APK directly without asking them to join again.
- Files sent to users are deleted after the configured `DELETE_AFTER_MIN` period (default: 30 minutes).

## Required Telegram setup (important)

1. Add the bot as an **administrator** in both channels.
2. In the private channel, grant the bot permission to **Invite Users / Manage Join Requests** so it can approve join requests automatically.
3. Make sure the private invite link above is still active and has not expired or been revoked.
4. If the bot was already an admin before this update, remove it and add/promote it again so Telegram sends the channel-detection update.
5. Open the bot and run `/channels`. Both channels should appear. If one is missing, the bot cannot verify membership for that channel yet.

The private invite URL is used only as the clickable Join button. Membership verification uses the private channel's numeric chat ID, which Telegram sends when the bot is added as an admin. An invite URL by itself cannot be used for `getChatMember`.

## Deploy

Replace `worker.js` in your Cloudflare Worker project and deploy it. No database migration is required; the existing `schema.sql` remains compatible.

Optional Worker variables:
- `BRAND_NAME=ELITEX BOT`
- `CHANNEL_URL=https://t.me/elitevishal`
- `PRIVATE_CHANNEL_URL=https://t.me/+3ACxRd5KaGlhYmM1`
- `AUTO_APPROVE=1`
- `DELETE_AFTER_MIN=30`

Do not set `FORCE_CHANNELS` unless you know both channel numeric IDs/usernames. The recommended setup is automatic channel detection after adding the bot as admin.

## Test
1. Send `/channels` to the bot and confirm both channels are listed.
2. Open a fresh file share link in an account that has not joined; both Join buttons should open the correct channels.
3. Join/request to join both channels, wait for approval, then tap **I Joined — Get File**.
4. Open the same file link again later. If still a member, the bot should send the file directly without showing the Join prompt.
