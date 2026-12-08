/**
 * Elite File Bot — English UI, force-join with real invite links,
 * repeat /start returns last file, auto-delete after N minutes.
 */

const D = {
  BRAND:   'ELITE FAMILY',
  CHANNEL: 'https://t.me/elitevishal',
  HUB:     'https://eliteofficial.in'
};

const FLOWER = '🌸', SPARK = '✨', LINE = '━━━━━━━━━━━━━━';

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
const hubUrl = (env) => env.HUB_URL || D.HUB;
const delMin = (env) => { const n = parseInt(env.DELETE_AFTER_MIN || '30', 10); return Number.isFinite(n) && n >= 0 ? n : 30; };

function newCode() {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  const b = new Uint8Array(7); crypto.getRandomValues(b);
  let s = ''; for (let i = 0; i < 7; i++) s += A[b[i] % A.length];
  return s;
}

/* channel list: FORCE_CHANNELS + FORCE_LINKS, else auto-detected */
async function chanList(env) {
  const fc = (env.FORCE_CHANNELS || '').split(',').map((x) => x.trim()).filter(Boolean);
  const fl = (env.FORCE_LINKS || '').split(',').map((x) => x.trim()).filter(Boolean);

  if (fc.length) {
    const out = [];
    for (let i = 0; i < fc.length; i++) {
      out.push(await resolveChannel(env, fc[i], fl[i] || null));
    }
    return out;
  }

  try {
    const r = await env.DB.prepare(
      'SELECT chat_id, title, username, invite_link FROM detected_channels WHERE active = 1 ORDER BY added_at ASC'
    ).all();
    const rows = (r.results || []).map((x) => ({
      id: String(x.chat_id),
      link: x.invite_link || null,
      label: x.username ? '@' + x.username : (x.title || 'Channel')
    }));
    if (rows.length) return rows;
  } catch (e) {}

  // fallback: kuch set nahi hai to default channel
  return [{ id: '@elitevishal', link: 'https://t.me/elitevishal', label: '@elitevishal' }];
}

async function resolveChannel(env, id, presetLink) {
  let title = null, username = null;
  try {
    const r = await tg(env, 'getChat', { chat_id: id });
    if (r && r.ok && r.result) {
      title = r.result.title || null;
      username = r.result.username || null;
    }
  } catch (e) {}

  const label = username ? '@' + username : (title || (id.startsWith('@') ? id : 'Channel'));

  let link = presetLink || null;
  if (!link && username) link = 'https://t.me/' + username;

  if (!link) {
    try {
      const row = await env.DB.prepare('SELECT invite_link FROM detected_channels WHERE chat_id = ?')
        .bind(Number(id)).first();
      if (row && row.invite_link) link = row.invite_link;
    } catch (e) {}
  }

  if (!link) {
    try {
      const r = await tg(env, 'createChatInviteLink', {
        chat_id: id, creates_join_request: true, name: 'Elite Family'
      });
      if (r && r.ok && r.result && r.result.invite_link) {
        link = r.result.invite_link;
        try {
          await env.DB.prepare(
            'INSERT INTO detected_channels (chat_id, title, username, invite_link, active, added_at) VALUES (?,?,?,?,1,?) ' +
            'ON CONFLICT(chat_id) DO UPDATE SET invite_link=excluded.invite_link'
          ).bind(Number(id), title || '', username || '', link, Math.floor(Date.now() / 1000)).run();
        } catch (e) {}
      }
    } catch (e) {}
  }

  return { id: String(id), link: link || 'https://t.me/elitevishal', label };
}

async function joinLink(env, item) {
  if (item.link) return item.link;
  if (item.id.startsWith('@')) return `https://t.me/${item.id.slice(1)}`;
  try {
    const r = await tg(env, 'createChatInviteLink', {
      chat_id: item.id, creates_join_request: true, name: 'Elite Family'
    });
    if (r && r.ok && r.result && r.result.invite_link) {
      try {
        await env.DB.prepare('UPDATE detected_channels SET invite_link = ? WHERE chat_id = ?')
          .bind(r.result.invite_link, Number(item.id)).run();
      } catch (e) {}
      return r.result.invite_link;
    }
  } catch (e) {}
  return `https://t.me/c/${item.id.slice(4)}`;
}

async function missingChannels(env, userId) {
  const list = await chanList(env);
  const missing = [];
  for (const item of list) {
    let joined = false;
    try {
      const r = await tg(env, 'getChatMember', { chat_id: item.id, user_id: userId });
      if (r && r.ok && r.result) {
        const st = r.result.status;
        joined = (st === 'creator' || st === 'administrator' || st === 'member');
      }
    } catch (e) {}
    if (!joined) missing.push(item);
  }
  return missing;
}

/* ---------------- premium blocks (English) ---------------- */

const TOP = '╭━━━━━━━━━━━━━━━╮';
const BOT = '╰━━━━━━━━━━━━━━━╯';

const capHead = (env) =>
  `${TOP}\n   ${SPARK} <b>${esc(brand(env))}</b> ${SPARK}\n${BOT}`;

const capFoot = (env) =>
  `${TOP}\n  💚 Our Channels  ·  🌐 <a href="${esc(hubUrl(env))}">Our Websites</a>\n${BOT}`;

function fileCaption(env, title, kind) {
  const icon = kind === 'video' ? '🎬' : kind === 'audio' ? '🎵' : kind === 'photo' ? '🖼' : kind === 'animation' ? '🎞' : '📦';
  return (capHead(env) + '\n\n' + `${icon} <b>${esc(title)}</b>\n\n` +
    `   ✅   Safe &amp; Trusted\n   ⚡   Direct Download\n   🎁   Completely Free\n\n` + capFoot(env)).slice(0, 1000);
}

async function kbMain(env) {
  const list = await chanList(env);
  const rows = [];
  for (const item of list) {
    rows.push([{ text: `📢 Join ${item.label}`, url: await joinLink(env, item) }]);
  }
  if (!rows.length) rows.push([{ text: '📢 Join Channel', url: D.CHANNEL }]);
  rows.push([{ text: '🌐 Elite Websites', url: hubUrl(env) }]);
  return { inline_keyboard: rows };
}

async function kbJoin(env, missing, code) {
  const rows = [];
  for (const item of missing) {
    rows.push([{ text: `📢 Join ${item.label}`, url: await joinLink(env, item) }]);
  }
  rows.push([{ text: '✅ I Joined — Get My File', callback_data: `chk:${code}` }]);
  return { inline_keyboard: rows };
}

/* ---------------- auto-detect channel ---------------- */

async function onMyChatMember(m, env) {
  try {
    const chat = m.chat;
    if (!chat || (chat.type !== 'channel' && chat.type !== 'supergroup')) return;
    const st = m.new_chat_member ? m.new_chat_member.status : '';
    const now = Math.floor(Date.now() / 1000);

    if (st === 'administrator' || st === 'creator') {
      let invite = null;
      try {
        const r = await tg(env, 'createChatInviteLink', {
          chat_id: chat.id, creates_join_request: true, name: 'Elite Family'
        });
        if (r && r.ok && r.result) invite = r.result.invite_link;
      } catch (e) {}

      await env.DB.prepare(
        'INSERT INTO detected_channels (chat_id, title, username, invite_link, active, added_at) VALUES (?,?,?,?,1,?) ' +
        'ON CONFLICT(chat_id) DO UPDATE SET title=excluded.title, username=excluded.username, active=1, ' +
        'invite_link=COALESCE(excluded.invite_link, detected_channels.invite_link)'
      ).bind(chat.id, chat.title || '', chat.username || '', invite, now).run();

      try {
        await tg(env, 'sendMessage', {
          chat_id: env.ADMIN_ID,
          text: `${capHead(env)}\n\n✅ <b>Channel Connected</b>\n\n<b>${esc(chat.title || 'Channel')}</b>\n<code>${chat.id}</code>\n\nThis channel is now part of force-join.`,
          parse_mode: 'HTML', disable_web_page_preview: true
        });
      } catch (e) {}
    } else if (st === 'left' || st === 'kicked') {
      await env.DB.prepare('UPDATE detected_channels SET active = 0 WHERE chat_id = ?').bind(chat.id).run();
    }
  } catch (e) { console.error('mcm', e); }
}

async function onJoinRequest(r, env) {
  if (String(env.AUTO_APPROVE || '0') !== '1') return;
  try { await tg(env, 'approveChatJoinRequest', { chat_id: r.chat.id, user_id: r.from.id }); } catch (e) {}
}

/* ---------------- messages ---------------- */

async function onMessage(u, env) {
  const msg = u.message;
  if (!msg || !msg.chat) return;

  const chatId = msg.chat.id;
  const fromId = msg.from ? msg.from.id : 0;
  const name = (msg.from && (msg.from.first_name || msg.from.username)) || 'Friend';
  const isAdmin = String(fromId) === String(env.ADMIN_ID);
  const text = (msg.text || '').trim();

  if (text.startsWith('/start')) {
    const code = (text.split(/\s+/)[1] || '').trim();

    if (!code) {
      /* admin panel */
      if (isAdmin) {
        const t = `${capHead(env)}\n\n👑 <b>Admin Panel</b>\n\n` +
          `Send a file to create a share link.\n\n` +
          `<b>Commands</b>\n` +
          `📋 /list — all files\n` +
          `📊 /stats — totals\n` +
          `📢 /channels — force-join setup\n` +
          `🧹 /clean — delete queue\n` +
          `🗑 /del CODE — remove a file\n\n` + capFoot(env);
        await tg(env, 'sendMessage', {
          chat_id: chatId, text: t, parse_mode: 'HTML',
          disable_web_page_preview: true, reply_markup: await kbMain(env)
        });
        return;
      }

      /* returning user: send last file directly */
      let last = null;
      try {
        last = await env.DB.prepare('SELECT code FROM user_last WHERE user_id = ?').bind(fromId).first();
      } catch (e) {}

      if (last && last.code) {
        const missing = await missingChannels(env, fromId);
        if (missing.length) {
          await askJoin(env, chatId, missing, last.code);
          return;
        }
        await tg(env, 'sendMessage', {
          chat_id: chatId,
          text: `👋 Welcome back, <b>${esc(name)}</b>!\n\nHere is your file again.`,
          parse_mode: 'HTML'
        });
        await sendFile(env, chatId, last.code);
        return;
      }

      /* first time */
      const t = `${capHead(env)}\n\n` +
        `👋 <b>Welcome, ${esc(name)}</b>\n\n` +
        `🤝 <b>Welcome Elite Brother</b>\n\n` +
        `This bot delivers files from share links.\n` +
        `Open any link you received — your file arrives instantly.\n\n` +
        capFoot(env);
      await tg(env, 'sendMessage', {
        chat_id: chatId, text: t, parse_mode: 'HTML',
        disable_web_page_preview: true, reply_markup: await kbMain(env)
      });
      return;
    }

    /* link with code */
    const missing = await missingChannels(env, fromId);
    if (missing.length) { await askJoin(env, chatId, missing, code); return; }
    await sendFile(env, chatId, code);
    return;
  }

  if (!isAdmin) return;

  if (text === '/channels') {
    const list = await chanList(env);
    const src = (env.FORCE_CHANNELS || '').trim() ? 'FORCE_CHANNELS' : 'auto-detected';
    const lines = [];
    for (const item of list) lines.push(`• <code>${esc(item.id)}</code> — ${esc(item.label)}\n  ${esc(await joinLink(env, item))}`);
    const t = `${capHead(env)}\n\n📢 <b>Force-join</b> (${src})\n\n` +
      (lines.length ? lines.join('\n') : 'No channels configured.') +
      `\n\n<b>Auto-approve:</b> ${String(env.AUTO_APPROVE || '0') === '1' ? 'ON' : 'OFF'}\n` +
      `<b>Auto-delete:</b> ${delMin(env)} min\n\n` + capFoot(env);
    await tg(env, 'sendMessage', { chat_id: chatId, text: t.slice(0, 4000), parse_mode: 'HTML', disable_web_page_preview: true });
    return;
  }

  if (text === '/clean') {
    const now = Math.floor(Date.now() / 1000);
    const a = await env.DB.prepare('SELECT COUNT(*) c FROM deletions WHERE done = 0').first();
    const b = await env.DB.prepare('SELECT COUNT(*) c FROM deletions WHERE done = 0 AND delete_at <= ?').bind(now).first();
    await tg(env, 'sendMessage', {
      chat_id: chatId,
      text: `${capHead(env)}\n\n🧹 <b>Delete Queue</b>\n\n⏳ Pending: <b>${a ? a.c : 0}</b>\n🔔 Due now: <b>${b ? b.c : 0}</b>\n\n${capFoot(env)}`,
      parse_mode: 'HTML', disable_web_page_preview: true
    });
    return;
  }

  if (text === '/list') {
    const r = await env.DB.prepare('SELECT code, title, hits FROM files ORDER BY created_at DESC LIMIT 30').all();
    const rows = r.results || [];
    if (!rows.length) { await tg(env, 'sendMessage', { chat_id: chatId, text: 'No files yet.', parse_mode: 'HTML' }); return; }
    let out = `${capHead(env)}\n\n📋 <b>Your Files</b> (${rows.length})\n\n`;
    for (const f of rows) out += `🔹 <code>${esc(f.code)}</code> — ${esc(f.title || 'file')}\n     ${f.hits} sends\n`;
    await tg(env, 'sendMessage', { chat_id: chatId, text: (out + `\n${capFoot(env)}`).slice(0, 4000), parse_mode: 'HTML', disable_web_page_preview: true });
    return;
  }

  if (text === '/stats') {
    const a = await env.DB.prepare('SELECT COUNT(*) c FROM files').first();
    const b = await env.DB.prepare('SELECT COALESCE(SUM(hits),0) s FROM files').first();
    await tg(env, 'sendMessage', {
      chat_id: chatId,
      text: `${capHead(env)}\n\n📊 <b>Statistics</b>\n\n📁 Files: <b>${a ? a.c : 0}</b>\n📤 Total sends: <b>${b ? b.s : 0}</b>\n\n${capFoot(env)}`,
      parse_mode: 'HTML', disable_web_page_preview: true
    });
    return;
  }

  if (text.startsWith('/del')) {
    const code = (text.split(/\s+/)[1] || '').trim();
    if (!code) { await tg(env, 'sendMessage', { chat_id: chatId, text: 'Usage: <code>/del CODE</code>', parse_mode: 'HTML' }); return; }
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
    await tg(env, 'sendMessage', {
      chat_id: chatId,
      text: `${FLOWER} Send me a file (document / video / audio / photo).\n\nCommands: /list · /stats · /channels · /clean · /del CODE`,
      parse_mode: 'HTML'
    });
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
    (dm > 0 ? `⏱ The file message is removed ${dm} minutes after delivery.\n\n` : '') + capFoot(env);

  await tg(env, 'sendMessage', {
    chat_id: chatId, text: t, parse_mode: 'HTML',
    disable_web_page_preview: true, reply_markup: await kbMain(env)
  });
}

async function askJoin(env, chatId, missing, code) {
  const list = missing.map((m, i) => `${i + 1}. ${esc(m.label)}`).join('\n');
  const t = `${capHead(env)}\n\n🔒 <b>Join Required</b>\n\n` +
    `Join these channels to unlock your file:\n\n${list}\n\n` +
    `After joining, tap <b>I Joined — Get My File</b>.\n\n` + capFoot(env);
  await tg(env, 'sendMessage', {
    chat_id: chatId, text: t, parse_mode: 'HTML',
    disable_web_page_preview: true, reply_markup: await kbJoin(env, missing, code)
  });
}

/* ---------------- callback ---------------- */

async function onCallback(cq, env) {
  const data = cq.data || '';
  const chatId = cq.message ? cq.message.chat.id : cq.from.id;
  const msgId = cq.message ? cq.message.message_id : null;
  const userId = cq.from.id;

  if (!data.startsWith('chk:')) {
    await tg(env, 'answerCallbackQuery', { callback_query_id: cq.id, text: 'Unknown action' });
    return;
  }

  const code = data.slice(4);
  const missing = await missingChannels(env, userId);

  if (missing.length) {
    await tg(env, 'answerCallbackQuery', {
      callback_query_id: cq.id,
      text: `Please join: ${missing.map((m) => m.label).join(', ')}`,
      show_alert: true
    });
    if (msgId) {
      await tg(env, 'editMessageReplyMarkup', {
        chat_id: chatId, message_id: msgId, reply_markup: await kbJoin(env, missing, code)
      });
    }
    return;
  }

  await tg(env, 'answerCallbackQuery', { callback_query_id: cq.id, text: '✅ Verified' });
  if (msgId) { try { await tg(env, 'deleteMessage', { chat_id: chatId, message_id: msgId }); } catch (e) {} }
  await sendFile(env, chatId, code);
}

/* ---------------- deliver ---------------- */

async function sendFile(env, chatId, code) {
  const row = await env.DB.prepare(
    'SELECT code, kind, file_id, title, caption, chat_id, message_id FROM files WHERE code = ?'
  ).bind(code).first();

  if (!row) {
    await tg(env, 'sendMessage', {
      chat_id: chatId,
      text: `${FLOWER} <b>Link not valid</b>\n\nThis link is not working or the file was removed.\n\n${capFoot(env)}`,
      parse_mode: 'HTML', disable_web_page_preview: true
    });
    return;
  }

  const cap = fileCaption(env, row.title || 'file', row.kind);
  const markup = await kbMain(env);
  let sentId = null;

  try {
    const method = row.kind === 'video' ? 'sendVideo' : row.kind === 'audio' ? 'sendAudio' :
      row.kind === 'animation' ? 'sendAnimation' : row.kind === 'photo' ? 'sendPhoto' : 'sendDocument';
    const field = row.kind === 'photo' ? 'photo' : row.kind;
    const r = await tg(env, method, { chat_id: chatId, [field]: row.file_id, caption: cap, parse_mode: 'HTML', reply_markup: markup });
    if (r && r.ok && r.result) sentId = r.result.message_id;
  } catch (e) {}

  if (!sentId) {
    try {
      const c = await tg(env, 'copyMessage', { chat_id: chatId, from_chat_id: row.chat_id, message_id: row.message_id, reply_markup: markup });
      if (c && c.ok && c.result) sentId = c.result.message_id;
    } catch (e) {}
  }

  if (!sentId) {
    await tg(env, 'sendMessage', { chat_id: chatId, text: `${FLOWER} Could not send the file. Please try again shortly.`, parse_mode: 'HTML' });
    return;
  }

  try { await env.DB.prepare('UPDATE files SET hits = hits + 1 WHERE code = ?').bind(code).run(); } catch (e) {}
  try {
    await env.DB.prepare(
      'INSERT INTO user_last (user_id, code, at) VALUES (?,?,?) ON CONFLICT(user_id) DO UPDATE SET code=excluded.code, at=excluded.at'
    ).bind(chatId, code, Math.floor(Date.now() / 1000)).run();
  } catch (e) {}

  const dm = delMin(env);
  if (dm > 0) {
    const at = Math.floor(Date.now() / 1000) + dm * 60;
    try { await env.DB.prepare('INSERT INTO deletions (chat_id, message_id, delete_at, done) VALUES (?,?,?,0)').bind(chatId, sentId, at).run(); } catch (e) {}
    try {
      await tg(env, 'sendMessage', {
        chat_id: chatId,
        text: `⏱ <i>This file message will be removed in ${dm} minutes. Save it now.</i>`,
        parse_mode: 'HTML'
      });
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
