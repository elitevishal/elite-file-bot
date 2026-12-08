# Update — dono channel ke alag buttons

## Kya badla

**Pehle:**
```
[📢 Join Channel]      -> sirf 1 channel
[🌐 Elite Websites]
```

**Ab:**
```
[📢 Join @elitevishal]
[📢 Join Channel]      -> private channel
[🌐 Elite Websites]
```

Buttons ab force-join list se automatic bante hain.
Jitne channel detect honge, utne buttons aayenge.

---

## Upload

```
https://github.com/elitevishal/elite-file-bot/upload/main
   -> worker.js  REPLACE
   -> Commit changes
```

Cloudflare khud redeploy karega (Git se connected hai).

**Ya:** Cloudflare -> Worker -> Deployments -> [Retry deployment]

---

## Verify

```
https://elite-file-bot.1elitevishal3191.workers.dev/
   -> "ELITE FAMILY file bot is running."
```

---

## Test

```
1. Bot kholo -> /start
2. Welcome message mein buttons dekho
   -> jitne channel detect hue, utne buttons
3. /channels -> list confirm karo
```

---

## Note

Buttons tab hi sahi dikhenge jab channels detect ho jayein.
Bot ko dono channel mein admin banao — phir "Channel detected" message aayega.

Agar koi channel detect nahi hua to fallback button dikhega:
`📢 Join Channel` (CHANNEL_URL se)
