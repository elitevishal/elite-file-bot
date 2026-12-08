# ELITEX BOT — Premium force-join update

## Required channels
1. Public channel: `@elitevishal` — https://t.me/elitevishal
2. Private channel ID: `-1003835376484` — join URL: https://t.me/+3ACxRd5KaGlhYmM1

## Important setup
- Add this file bot as an administrator in BOTH channels.
- The private channel bot needs permission to manage invite links / join requests only if you expect it to approve requests. Your separate approval bot can remain responsible for approvals.
- The file bot must be an administrator in the private channel so Telegram `getChatMember` can verify membership.
- Keep `FORCE_CHANNELS` unset, or set it exactly to `@elitevishal,-1003835376484`.
- Keep `AUTO_APPROVE` as configured for your separate approval bot. This worker's auto-approval handler is OFF by default. Your separate approval bot remains responsible for approving requests. Only set `AUTO_APPROVE=1` if you want this file bot to approve requests too.

## What changed
- Join gate shows only `Join Channel 1` and `Join Channel 2`, plus `I Joined — Get File`.
- The gate is deleted after successful verification.
- The delivered APK/file message has no join-channel buttons.
- Both channel memberships are checked before every delivery; one channel is not enough.
- After successful verification, `/start` without a link resends the last file for 30 minutes, provided the user is still a member of both channels.
- The original share link continues to deliver the same file while the user remains joined.
- Bot-facing copy is English and simplified/premium.
- File auto-delete remains 30 minutes by default.

## Database migration — REQUIRED ONCE
Run this SQL against the existing Cloudflare D1 database before deploying the new worker:

```sql
CREATE TABLE IF NOT EXISTS user_access (
  user_id INTEGER PRIMARY KEY,
  code TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_user_access_expiry ON user_access (expires_at);
```

The existing `files`, `deletions`, and `detected_channels` tables remain unchanged.

## Deploy
1. Run the migration above in the existing D1 database.
2. Replace the Worker code with `worker.js` from this ZIP.
3. Deploy the Worker and refresh the webhook using your existing `/set-webhook?secret=...` endpoint.
4. Test using a Telegram account that has not joined either channel.

## Test checklist
1. Not joined: must see both channel buttons and the verification button; no file is sent.
2. Joined to only one channel: verification must still block delivery.
3. Private join request pending: verification must block until approval completes.
4. After both memberships are confirmed: join prompt is deleted and the file is sent.
5. `/start` within 30 minutes: resends the last file without showing the join prompt, as long as membership remains active.
6. Leave either channel: next delivery attempt must show the join gate again.
