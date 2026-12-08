# Elite File Bot — final (auto-detect + auto-approve + auto-delete)

---

## Naya kya hai

**1. Channel auto-detect**

Bot ko channel mein admin banao — bot khud ID detect kar lega.
Manually numeric ID lene ki zaroorat nahi.

```
Channel -> Administrators -> Add Admin -> bot chuno -> Save
   -> bot admin ko message bhejega: "Channel detected -100..."
```

**2. Auto-approve join request**

Private channel mein join request ON ho to bot khud approve kar dega.
User ko wait nahi karna padega.

**3. Purana join message delete**

User join karke "I Joined" dabata hai -> join wala message delete ho jata hai
-> phir file aati hai. Chat saaf rehta hai.

**4. Auto-delete file**

File bhejne ke N minute baad message delete ho jata hai.

---

## Tumhare channels

| # | Link | Type | Kya karna |
|---|---|---|---|
| 1 | https://t.me/elitevishal | public | bot ko admin banao |
| 2 | https://t.me/+3ACxRd5KaGlhYmM1 | private | bot ko admin banao + join request ON |

**Donon mein bot ko admin banana zaroori hai.**

Bot admin banate hi khud detect kar lega. `FORCE_CHANNELS` set karne ki zaroorat nahi.

---

## ENV

| Name | Value | Zaroori |
|---|---|---|
| `BOT_TOKEN` | BotFather token | haan |
| `ADMIN_ID` | 8266427252 | haan |
| `WEBHOOK_SECRET` | lamba random string | haan |
| `AUTO_APPROVE` | `1` | optional (default 1) |
| `DELETE_AFTER_MIN` | `30` | optional |
| `BRAND_NAME` | ELITE FAMILY | optional |
| `CHANNEL_URL` | https://t.me/elitevishal | optional |
| `HUB_URL` | https://eliteofficial.in | optional |
| `FORCE_CHANNELS` | khaali chhodo | optional override |

**Binding:** `DB` -> elite-file-bot

---

## Setup — 8 step

```
1. @BotFather -> /revoke -> naya token
2. @userinfobot -> apna ID
3. Cloudflare D1 -> Create -> schema.sql Run
4. Worker -> worker.js paste -> Deploy
5. Settings -> DB binding + secrets
6. Settings -> Triggers -> Cron: */5 * * * *
7. Browser -> /set-webhook?secret=YOUR_SECRET
8. Bot ko DONO channels mein admin banao
```

Step 8 ke baad bot khud admin ko "Channel detected" message bhejega.

---

## Test

```
1. /start -> welcome
2. APK bhejo -> code + link
3. Doosre account se link kholo
   -> Join Required
   -> Join dabao -> request jati hai
   -> bot auto-approve karta hai
   -> "I Joined" dabao
   -> join message DELETE ho jata hai
   -> file aati hai + "30 min baad delete"
4. 30 minute baad file message gayab
5. /channels -> detected channels + settings
```

---

## Commands

| Command | Kaun | Kya |
|---|---|---|
| `/start` | sab | welcome |
| `/start CODE` | sab | join check -> file |
| `/list` | admin | files |
| `/stats` | admin | sends |
| `/channels` | admin | channels + settings |
| `/clean` | admin | delete queue |
| `/del CODE` | admin | file delete |

---

## Storage

```
APK -> Telegram ke server par (free, unlimited)
Tumhara D1 -> sirf metadata (~200 bytes per file)
Tumhara Worker -> sirf code
```

**Storage ka kharcha zero.**

---

## Problem

| Problem | Wajah | Fix |
|---|---|---|
| Channel detect nahi hua | bot admin nahi | bot ko admin banao |
| Auto-approve kaam nahi | bot ke paas "Invite Users" permission nahi | admin rights mein wo permission ON karo |
| Auto-delete nahi | cron set nahi | Step 6 |
| Sabko Join Required | bot admin nahi | bot ko admin banao |
| File nahi aayi | original message delete | file dobara bhejo |
