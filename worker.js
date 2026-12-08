/**
 * Elite File Bot — premium file sharer
 * - force-join channels (auto-detected when bot is made admin)
 * - auto-approve join requests
 * - auto-delete delivered files after N minutes
 *
 * ENV:
 *   BOT_TOKEN, ADMIN_ID, WEBHOOK_SECRET      (required)
 *   FORCE_CHANNELS    optional override "@a,-100123"
 *   AUTO_APPROVE      "1" default
 *   DELETE_AFTER_MIN  "30"
 *   BRAND_NAME, CHANNEL_URL, HUB_URL
 */

const D = {
  BRAND:   'ELITEX BOT',
  CHANNEL: 'https://t.me/elitevishal',
  PRIVATE_CHANNEL: 'https://t.me/+3ACxRd5KaGlhYmM1',
  HUB:     'https://eliteofficial.in'
};

const SPARK = '✦', LINE = '━━━━━━━━━━━━━━━━━━━━', FLOWER = '◆';

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === '/set-webhook') {
      const secret = url.searchParams.get('secret') || '';
      if (secret !== env.WEBHOOK_SECRET) return new Response('forbidden', { status: 403 });
      const r = await tg(env, 'setWebhook', {
        url: `${url.origin}/webhook`,
        secret_token: env.WEBHOOK_SECRET,
        allowed_updates: ['message', 'callback_query', 'chat_join_request', 'my_chat_member'],
        drop_pending_updates: true
      });
      return json(r);
    }

    if (url.pathname === '/webhook' && request.method === 'POST') {
      const sec = request.headers.get('X-Telegram-Bot-Api-Secret-Token');
      if (sec !== env.WEBHOOK_SECRET) return new Response('forbidden', { status: 403 });
      let u;
      try { u = await request.json(); } catch (e) { return new Response('ok'); }
      try {
        if (u.callback_query) await onCallback(u.callback_query, env);
        else if (u.chat_join_request) await onJoinRequest(u.chat_join_request, env);
        else if (u.my_chat_member) await onMyChatMember(u.my_chat_member, env);
        else if (u.message) await onMessage(u, env);
      } catch (e) { console.error('handle', e); }
      return new Response('ok');
    }

    return new Response(`${D.BRAND} file bot is running.`, { status: 200 });
  },

  async scheduled(event, env, ctx) { ctx.waitUntil(purge(env)); }
};

/* ---------------- helpers ---------------- */

async function tg(env, method, body) {
  const r = await fetch(`https://api.telegram.org/bot${env.BOT_TOKEN}/${method}`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body)
  });
  try { return await r.json(); } catch (e) { return { ok: false }; }
}

const json = (o) => new Response(JSON.stringify(o), { headers: { 'content-type': 'application/json' } });
const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const brand = (env) => (env.BRAND_NAME || D.BRAND).toUpperCase();
const channelUrl = (env) => env.CHANNEL_URL || D.CHANNEL;
const hubUrl = (env) => env.HUB_URL || D.HUB;
const delMin = (env) => { const n = parseInt(env.DELETE_AFTER_MIN || '30', 10); return Number.isFinite(n) && n >= 0 ? n : 30; };

function newCode() {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  const b = new Uint8Array(7); crypto.getRandomValues(b);
  let s = ''; for (let i = 0; i < 7; i++) s += A[b[i] % A.length];
  return s;
}

/* channel list: env override, else auto-detected */
const REQUIRED_CHANNELS = ['@elitevishal', '-1003835376484'];

async function channels(env) {
  // Explicit env override is supported; otherwise always enforce both required channels.
  const raw = (env.FORCE_CHANNELS || '').trim();
  if (raw) return [...new Set(raw.split(',').map((x) => x.trim()).filter(Boolean))];
  return REQUIRED_CHANNELS;
}

const chanLabel = (ref) => ref === '@elitevishal' ? '@elitevishal' : ref === '-1003835376484' ? 'Private Channel' : (ref.startsWith('@') ? ref : 'Channel');
const chanLink = (ref) => ref === '@elitevishal' ? 'https://t.me/elitevishal' : ref === '-1003835376484' ? 'https://t.me/+3ACxRd5KaGlhYmM1' : ref.startsWith('@') ? `https://t.me/${ref.slice(1)}` : ref.startsWith('-100') ? `https://t.me/c/${ref.slice(4)}` : `https://t.me/${ref}`;

async function missingChannels(env, userId) {
  const list = await channels(env);
  const missing = [];
  for (const ch of list) {
    let joined = false;
    try {
      const r = await tg(env, 'getChatMember', { chat_id: ch, user_id: userId });
      if (r && r.ok && r.result) {
        const st = r.result.status;
        joined = (st === 'creator' || st === 'administrator' || st === 'member');
      }
    } catch (e) {}
    if (!joined) missing.push(ch);
  }
  return missing;
}

/* ---------------- premium ---------------- */

const capHead = (env) => `✦  <b>${esc(brand(env))}</b>  ✦\n${LINE}`;
const capFoot = (env) => `${LINE}\n<a href="${esc(hubUrl(env))}">ELITE OFFICIAL</a>  ·  Official File Delivery`;

function fileCaption(env, title, kind) {
  const icon = kind === 'video' ? '🎬' : kind === 'audio' ? '🎵' : kind === 'photo' ? '🖼' : kind === 'animation' ? '🎞' : '📦';
  return (capHead(env) + '\n\n' + `${icon} <b>${esc(title)}</b>\n\n` +
    `✓ Direct file delivery\n⚡ Fast and simple\n\n` + capFoot(env)).slice(0, 1000);
}

async function kbMain(env) {
  return { inline_keyboard: [[{ text: 'ELITE OFFICIAL', url: hubUrl(env) }]] };
}

function kbJoin(code) {
  return { inline_keyboard: [
    [{ text: '➜  JOIN CHANNEL 1', url: chanLink('@elitevishal') }],
    [{ text: '➜  JOIN CHANNEL 2', url: chanLink('-1003835376484') }],
    [{ text: '✓  I HAVE JOINED — VERIFY', callback_data: `chk:${code}` }]
  ] };
}

function displayName(from) {
  const first = (from && from.first_name ? from.first_name : '').trim();
  const last = (from && from.last_name ? from.last_name : '').trim();
  const full = [first, last].filter(Boolean).join(' ');
  return full || (from && from.username ? `@${from.username}` : 'there');
}

/* ---------------- auto-detect channel ---------------- */

async function onMyChatMember(m, env) {
  try {
    const chat = m.chat;
    if (!chat || (chat.type !== 'channel' && chat.type !== 'supergroup')) return;
    const st = m.new_chat_member ? m.new_chat_member.status : '';
    const isAdmin = (st === 'administrator' || st === 'creator');
    const now = Math.floor(Date.now() / 1000);
    if (isAdmin) {
      await env.DB.prepare(
        'INSERT INTO detected_channels (chat_id, title, username, active, added_at) VALUES (?,?,?,1,?) ' +
        'ON CONFLICT(chat_id) DO UPDATE SET title=excluded.title, username=excluded.username, active=1'
      ).bind(chat.id, chat.title || '', chat.username || '', now).run();
      try {
        await tg(env, 'sendMessage', {
          chat_id: env.ADMIN_ID,
          text: `${FLOWER} <b>Channel detected</b>\n\n<b>${esc(chat.title || 'Channel')}</b>\n<code>${chat.id}</code>\n\nAdded to the required join list.`,
          parse_mode: 'HTML'
        });
      } catch (e) {}
    } else if (st === 'left' || st === 'kicked') {
      await env.DB.prepare('UPDATE detected_channels SET active = 0 WHERE chat_id = ?').bind(chat.id).run();
    }
  } catch (e) { console.error('mcm', e); }
}

/* ---------------- auto-approve join request ---------------- */

async function onJoinRequest(r, env) {
  if (String(env.AUTO_APPROVE || '0') !== '1') return;
  try {
    await tg(env, 'approveChatJoinRequest', { chat_id: r.chat.id, user_id: r.from.id });
  } catch (e) { console.error('approve', e); }
}

/* ---------------- messages ---------------- */

async function onMessage(u, env) {
  const msg = u.message;
  if (!msg || !msg.chat) return;

  const chatId = msg.chat.id;
  const fromId = msg.from ? msg.from.id : 0;
  const isAdmin = String(fromId) === String(env.ADMIN_ID);
  const text = (msg.text || '').trim();

  if (text.startsWith('/start')) {
    const code = (text.split(/\s+/)[1] || '').trim();

    if (!code) {
      if (!isAdmin) {
        const session = await env.DB.prepare('SELECT code, expires_at FROM user_access WHERE user_id = ?').bind(fromId).first();
        if (session && session.expires_at > Math.floor(Date.now() / 1000)) {
          const missingSaved = await missingChannels(env, fromId);
          if (!missingSaved.length) { await sendFile(env, chatId, session.code); return; }
          await showJoinGate(env, chatId, fromId, session.code, missingSaved);
          return;
        }
      }
      const name = esc(displayName(msg.from));
      const t = isAdmin
        ? `${capHead(env)}\n\n👑 <b>ADMIN CONSOLE</b>\n<b>Welcome back, ${name}</b>\n\nSend an APK or supported file to create a private share link.\n\n<b>QUICK COMMANDS</b>\n<code>/list</code>  ·  <code>/stats</code>  ·  <code>/channels</code>\n<code>/clean</code>  ·  <code>/del CODE</code>\n\n` + capFoot(env)
        : `${capHead(env)}\n\n<b>WELCOME, ${name.toUpperCase()}</b>\n\nYour file is ready when you open a valid ELITEX share link.\n\n<b>FAST  •  SECURE  •  DIRECT</b>\n\n` + capFoot(env);
      await tg(env, 'sendMessage', { chat_id: chatId, text: t, parse_mode: 'HTML', disable_web_page_preview: true, reply_markup: await kbMain(env) });
      return;
    }

    const missing = await missingChannels(env, fromId);
    if (missing.length) { await showJoinGate(env, chatId, fromId, code, missing); return; }
    await rememberAccess(env, fromId, code);
    await sendFile(env, chatId, code);
    return;
  }

  if (!isAdmin) return;

  if (text === '/channels') {
    const list = await channels(env);
    const src = (env.FORCE_CHANNELS || '').trim() ? 'ENV' : 'auto-detected';
    let det = [];
    try {
      const r = await env.DB.prepare('SELECT chat_id, title, active FROM detected_channels ORDER BY added_at').all();
      det = r.results || [];
    } catch (e) {}
    const t = `${capHead(env)}\n\n📢 <b>Force-join</b> (${src})\n\n` +
      (list.length ? list.map((c, i) => `${i + 1}. <code>${esc(c)}</code>`).join('\n') : 'No channels configured.') +
      `\n\n<b>Detected:</b>\n` +
      (det.length ? det.map((d) => `${esc(d.title || '-')} · <code>${d.chat_id}</code> · ${d.active ? 'active' : 'off'}`).join('\n') : '-') +
      `\n\n<b>Auto-approve:</b> ${String(env.AUTO_APPROVE || '0') === '1' ? 'ON' : 'OFF'}\n<b>Auto-delete:</b> ${delMin(env)} min\n\n${capFoot(env)}`;
    await tg(env, 'sendMessage', { chat_id: chatId, text: t, parse_mode: 'HTML', disable_web_page_preview: true });
    return;
  }

  if (text === '/clean') {
    const now = Math.floor(Date.now() / 1000);
    const a = await env.DB.prepare('SELECT COUNT(*) c FROM deletions WHERE done = 0').first();
    const b = await env.DB.prepare('SELECT COUNT(*) c FROM deletions WHERE done = 0 AND delete_at <= ?').bind(now).first();
    await tg(env, 'sendMessage', {
      chat_id: chatId,
      text: `${capHead(env)}\n\n🧹 <b>Delete queue</b>\n\n⏳ Pending: <b>${a ? a.c : 0}</b>\n🔔 Due: <b>${b ? b.c : 0}</b>\n\n${capFoot(env)}`,
      parse_mode: 'HTML', disable_web_page_preview: true
    });
    return;
  }

  if (text === '/list') {
    const r = await env.DB.prepare('SELECT code, title, hits FROM files ORDER BY created_at DESC LIMIT 30').all();
    const rows = r.results || [];
    if (!rows.length) { await tg(env, 'sendMessage', { chat_id: chatId, text: `${FLOWER} No files found.`, parse_mode: 'HTML' }); return; }
    let out = `${capHead(env)}\n\n📋 <b>Files</b> (${rows.length})\n\n`;
    for (const f of rows) out += `🔹 <code>${esc(f.code)}</code> — ${esc(f.title || 'file')}\n     ${f.hits} sends\n`;
    await tg(env, 'sendMessage', { chat_id: chatId, text: (out + `\n${capFoot(env)}`).slice(0, 4000), parse_mode: 'HTML', disable_web_page_preview: true });
    return;
  }

  if (text === '/stats') {
    const a = await env.DB.prepare('SELECT COUNT(*) c FROM files').first();
    const b = await env.DB.prepare('SELECT COALESCE(SUM(hits),0) s FROM files').first();
    await tg(env, 'sendMessage', {
      chat_id: chatId,
      text: `${capHead(env)}\n\n📊 <b>Stats</b>\n\n📁 Files: <b>${a ? a.c : 0}</b>\n📤 Sends: <b>${b ? b.s : 0}</b>\n\n${capFoot(env)}`,
      parse_mode: 'HTML', disable_web_page_preview: true
    });
    return;
  }

  if (text.startsWith('/del')) {
    const code = (text.split(/\s+/)[1] || '').trim();
    if (!code) { await tg(env, 'sendMessage', { chat_id: chatId, text: '🗑 Usage: <code>/del CODE</code>', parse_mode: 'HTML' }); return; }
    const r = await env.DB.prepare('DELETE FROM files WHERE code = ?').bind(code).run();
    await tg(env, 'sendMessage', {
      chat_id: chatId,
      text: (r.meta && r.meta.changes) ? `✅ Deleted <code>${esc(code)}</code>` : `❌ Code not found`,
      parse_mode: 'HTML'
    });
    return;
  }

  const f =
    msg.document ? { kind: 'document', id: msg.document.file_id, title: msg.document.file_name || 'file', size: msg.document.file_size } :
    msg.video ? { kind: 'video', id: msg.video.file_id, title: msg.video.file_name || 'video', size: msg.video.file_size } :
    msg.audio ? { kind: 'audio', id: msg.audio.file_id, title: msg.audio.file_name || 'audio', size: msg.audio.file_size } :
    msg.animation ? { kind: 'animation', id: msg.animation.file_id, title: msg.animation.file_name || 'gif', size: msg.animation.file_size } :
    msg.photo ? { kind: 'photo', id: msg.photo[msg.photo.length - 1].file_id, title: 'photo', size: msg.photo[msg.photo.length - 1].file_size } : null;

  if (!f) {
    await tg(env, 'sendMessage', { chat_id: chatId, text: `${FLOWER} Send an APK or supported file.\n\nCommands: /list · /stats · /channels · /clean · /del CODE`, parse_mode: 'HTML' });
    return;
  }

  const code = newCode();
  const now = Math.floor(Date.now() / 1000);
  await env.DB.prepare(
    'INSERT INTO files (code, kind, file_id, title, caption, chat_id, message_id, hits, created_at) VALUES (?,?,?,?,?,?,?,0,?)'
  ).bind(code, f.kind, f.id, f.title, msg.caption || '', chatId, msg.message_id, now).run();

  const me = await tg(env, 'getMe', {});
  const uname = me && me.result ? me.result.username : 'YourBot';
  const link = `https://t.me/${uname}?start=${code}`;
  const sizeText = f.size ? `${(f.size / 1048576).toFixed(1)} MB` : '';
  const dm = delMin(env);

  const t = `${capHead(env)}\n\n✅ <b>File Saved</b>\n\n📦 <b>${esc(f.title)}</b>\n` +
    (sizeText ? `📁 ${esc(sizeText)}\n` : '') +
    `🔑 Code: <code>${esc(code)}</code>\n\n🔗 <b>Share link</b>\n<code>${esc(link)}</code>\n\n` +
    (dm > 0 ? `⏱ The file will be deleted automatically after ${dm} minutes.\n\n` : '') + capFoot(env);

  await tg(env, 'sendMessage', { chat_id: chatId, text: t, parse_mode: 'HTML', disable_web_page_preview: true, reply_markup: await kbMain(env) });
}

async function rememberAccess(env, userId, code) {
  const expires = Math.floor(Date.now() / 1000) + 30 * 60;
  await env.DB.prepare('INSERT INTO user_access (user_id, code, expires_at) VALUES (?,?,?) ON CONFLICT(user_id) DO UPDATE SET code=excluded.code, expires_at=excluded.expires_at')
    .bind(userId, code, expires).run();
}

async function showJoinGate(env, chatId, userId, code, missing) {
  const t = `${capHead(env)}\n\n🔐 <b>UNLOCK YOUR FILE</b>\n\nJoin both official channels to continue.\n\n<b>STEP 1</b>  Join Channel 1\n<b>STEP 2</b>  Join Channel 2\n<b>STEP 3</b>  Tap <b>I HAVE JOINED — VERIFY</b>\n\n< i >Your file will be delivered automatically after verification.</i>\n\n${capFoot(env)}`.replace('< i >', '<i>');
  await tg(env, 'sendMessage', { chat_id: chatId, text: t, parse_mode: 'HTML', disable_web_page_preview: true, reply_markup: kbJoin(code) });
}

/* ---------------- callback ---------------- */

async function onCallback(cq, env) {
  const data = cq.data || '';
  const chatId = cq.message ? cq.message.chat.id : cq.from.id;
  const msgId = cq.message ? cq.message.message_id : null;
  const userId = cq.from.id;

  if (!data.startsWith('chk:')) { await tg(env, 'answerCallbackQuery', { callback_query_id: cq.id, text: 'Unknown' }); return; }

  const code = data.slice(4);
  const missing = await missingChannels(env, userId);

  if (missing.length) {
    await tg(env, 'answerCallbackQuery', {
      callback_query_id: cq.id,
      text: `Please join both required channels first: ${missing.map(chanLabel).join(', ')}`,
      show_alert: true
    });
    if (msgId) await tg(env, 'editMessageReplyMarkup', { chat_id: chatId, message_id: msgId, reply_markup: kbJoin(code) });
    return;
  }

  await rememberAccess(env, userId, code);
  await tg(env, 'answerCallbackQuery', { callback_query_id: cq.id, text: 'Membership verified' });

  // purana join message delete karo
  if (msgId) { try { await tg(env, 'deleteMessage', { chat_id: chatId, message_id: msgId }); } catch (e) {} }

  await sendFile(env, chatId, code);
}

/* ---------------- deliver ---------------- */

async function sendFile(env, chatId, code) {
  const row = await env.DB.prepare('SELECT code, kind, file_id, title, caption, chat_id, message_id FROM files WHERE code = ?').bind(code).first();
  if (!row) {
    await tg(env, 'sendMessage', { chat_id: chatId, text: `${FLOWER} <b>Link invalid</b>\n\n${capFoot(env)}`, parse_mode: 'HTML', disable_web_page_preview: true });
    return;
  }

  const cap = fileCaption(env, row.title || 'file', row.kind);
  let sentId = null;

  try {
    const method = row.kind === 'video' ? 'sendVideo' : row.kind === 'audio' ? 'sendAudio' :
      row.kind === 'animation' ? 'sendAnimation' : row.kind === 'photo' ? 'sendPhoto' : 'sendDocument';
    const field = row.kind === 'photo' ? 'photo' : row.kind;
    const r = await tg(env, method, { chat_id: chatId, [field]: row.file_id, caption: cap, parse_mode: 'HTML' });
    if (r && r.ok && r.result) sentId = r.result.message_id;
  } catch (e) {}

  if (!sentId) {
    try {
      const c = await tg(env, 'copyMessage', { chat_id: chatId, from_chat_id: row.chat_id, message_id: row.message_id });
      if (c && c.ok && c.result) sentId = c.result.message_id;
    } catch (e) {}
  }

  if (!sentId) {
    await tg(env, 'sendMessage', { chat_id: chatId, text: `${FLOWER} Unable to send the file right now. Please try again.`, parse_mode: 'HTML' });
    return;
  }

  try { await env.DB.prepare('UPDATE files SET hits = hits + 1 WHERE code = ?').bind(code).run(); } catch (e) {}

  const dm = delMin(env);
  if (dm > 0) {
    const at = Math.floor(Date.now() / 1000) + dm * 60;
    try { await env.DB.prepare('INSERT INTO deletions (chat_id, message_id, delete_at, done) VALUES (?,?,?,0)').bind(chatId, sentId, at).run(); } catch (e) {}
    try {
      await tg(env, 'sendMessage', { chat_id: chatId, text: `⏱ <i>This file will be automatically deleted in ${dm} minutes. Please save it now.</i>`, parse_mode: 'HTML' });
    } catch (e) {}
  }
}

/* ---------------- cron ---------------- */

async function purge(env) {
  const now = Math.floor(Date.now() / 1000);
  let rows = [];
  try {
    const r = await env.DB.prepare('SELECT id, chat_id, message_id FROM deletions WHERE done = 0 AND delete_at <= ? LIMIT 100').bind(now).all();
    rows = r.results || [];
  } catch (e) { return; }
  for (const row of rows) {
    try { await tg(env, 'deleteMessage', { chat_id: row.chat_id, message_id: row.message_id }); } catch (e) {}
    try { await env.DB.prepare('UPDATE deletions SET done = 1 WHERE id = ?').bind(row.id).run(); } catch (e) {}
  }
}
