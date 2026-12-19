#!/usr/bin/env node
// Telegram bridge for the shopee-pipeline orchestrator. No dependencies (Node 20+).
// Reads TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID from the environment or from .env in the project root.
//
//   node telegram.mjs check                         # bot + chat reachable? prints OK or the error
//   node telegram.mjs chat-id                       # setup: lists chats that recently messaged the bot
//   node telegram.mjs send "text"                   # send a message (or pipe the text on stdin)
//   node telegram.mjs ask [--platforms facebook] [--timeout 3600] [--out file.json] <folder>...
//        sends each product (video + caption preview) with Approve / Skip buttons, waits for the answers,
//        then prints one line per folder:  APPROVED <folder> | REJECTED <folder> | NO_ANSWER <folder>
//        and a last line APPROVAL_DONE. Exit code 0 even when nothing is approved; 1 on errors.
//   node telegram.mjs alert [--timeout 1800] [--buttons "done=✅ Đã xong;stop=❌ Dừng"] "text"
//        sends an alert with buttons and waits for one press. Prints ANSWER <key>, or ANSWER none on timeout.
import { readFileSync, existsSync, statSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { randomBytes } from 'node:crypto';
import dns from 'node:dns';

dns.setDefaultResultOrder('ipv4first'); // IPv6 to api.telegram.org is flaky on some WSL setups

const ROOT = resolve(import.meta.dirname, '../../../..');
if (existsSync(join(ROOT, '.env'))) { try { process.loadEnvFile(join(ROOT, '.env')); } catch {} }
const TOKEN = process.env.TELEGRAM_BOT_TOKEN;
const CHAT = process.env.TELEGRAM_CHAT_ID;
const API = `https://api.telegram.org/bot${TOKEN}`;
const MAX_VIDEO = 49 * 1024 * 1024; // Bot API upload limit is 50 MB

function die(msg) { console.error(`ERROR: ${msg}`); process.exit(1); }

// Every request has a timeout, so a dropped connection can't hang the script. Network errors are retried
// (3 tries) except for getUpdates, whose callers loop anyway, and uploads. API errors (ok:false) are not retried.
async function call(method, params = {}, form) {
  const limit = method === 'getUpdates' ? ((params.timeout || 0) + 15) * 1000 : form ? 180000 : 20000;
  const tries = method === 'getUpdates' || form ? 1 : 3;
  for (let attempt = 1; ; attempt++) {
    let res;
    try {
      res = await fetch(`${API}/${method}`, {
        method: 'POST', signal: AbortSignal.timeout(limit),
        ...(form ? { body: form } : { headers: { 'content-type': 'application/json' }, body: JSON.stringify(params) }),
      });
    } catch (e) {
      if (attempt >= tries) throw new Error(`${method}: ${e.message} ${e.cause?.code || ''}`.trim());
      await new Promise((r) => setTimeout(r, 2000 * attempt));
      continue;
    }
    const j = await res.json().catch(() => ({ ok: false, description: `HTTP ${res.status}` }));
    if (!j.ok) throw new Error(`${method}: ${j.description}`);
    return j.result;
  }
}

const send = (text, extra = {}) => call('sendMessage', { chat_id: CHAT, text: text.slice(0, 4096), ...extra });

function productInfo(folder) {
  const out = join(folder, 'output');
  const name = basename(folder).replace(/^[^_]+_/, '');
  const read = f => existsSync(join(out, f)) ? readFileSync(join(out, f), 'utf8') : '';
  const caption = read('facebook_caption.md').split('\n').map(s => s.trim()).filter(Boolean);
  const video = join(out, 'promo.mp4');
  return { folder, name, captionPreview: caption.slice(0, 3).join('\n'), video: existsSync(video) ? video : null };
}

async function sendProduct(p, i, total, platforms, keyboard) {
  const text = `[${i + 1}/${total}] ${p.name}\nNền tảng: ${platforms}\n\n${p.captionPreview || '(không có caption)'}`.slice(0, 1000);
  if (p.video && statSync(p.video).size <= MAX_VIDEO) {
    const form = new FormData();
    form.append('chat_id', CHAT);
    form.append('caption', text);
    form.append('supports_streaming', 'true');
    form.append('reply_markup', JSON.stringify(keyboard));
    form.append('video', new Blob([readFileSync(p.video)], { type: 'video/mp4' }), 'promo.mp4');
    try { return await call('sendVideo', {}, form); } catch (e) { console.error(`video upload failed, sending text: ${e.message}`); }
  }
  return send(`${text}\n\n(video không gửi được, xem ${p.video || 'output/promo.mp4'})`, { reply_markup: keyboard });
}

// Telegram allows one getUpdates poller per bot token. A short overlap (e.g. a previous run's last long poll) clears
// within seconds, so retry Conflict for up to 60 s. If it lasts longer, another program is polling this bot and would
// receive the button presses: stop with a clear message.
const CONFLICT_HINT = 'another program is polling this bot (same token: another computer, server or bot service). ' +
  'Stop it, or give the pipeline its own bot from @BotFather and put that token in .env';
let conflictSince = 0;
async function pollUpdates(params) {
  for (;;) {
    try { const u = await call('getUpdates', params); conflictSince = 0; return u; }
    catch (e) {
      if (!/Conflict/.test(e.message)) throw e;
      conflictSince ||= Date.now();
      if (Date.now() - conflictSince > 60000) die(`getUpdates conflict for over 60 s: ${CONFLICT_HINT}`);
      await new Promise((r) => setTimeout(r, 3000));
    }
  }
}

// Skip every update that arrived before this run, so old button presses can't approve anything.
async function latestOffset() {
  let u;
  for (let i = 1; ; i++) {
    try { u = await pollUpdates({ offset: -1, timeout: 0 }); break; }
    catch (e) { if (i >= 3) throw e; await new Promise((r) => setTimeout(r, 2000 * i)); }
  }
  return u.length ? u[u.length - 1].update_id + 1 : 0;
}

async function ask(args) {
  const opt = { platforms: 'facebook', timeout: 3600, out: null };
  const folders = [];
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '--platforms') opt.platforms = args[++i];
    else if (a === '--timeout') opt.timeout = Number(args[++i]);
    else if (a === '--out') opt.out = args[++i];
    else folders.push(a.replace(/\/+$/, ''));
  }
  if (!folders.length) die('ask needs at least one product folder');
  for (const f of folders) if (!existsSync(f)) die(`folder not found: ${f}`);

  const run = randomBytes(3).toString('hex');
  const products = folders.map(productInfo);
  const decision = new Array(products.length).fill(null); // true | false | null
  const msgIds = [];
  let offset = await latestOffset();

  await send(`🛎 Duyệt đăng bài (${products.length} sản phẩm) lên ${opt.platforms}.\n` +
    `Bài đăng sẽ công khai. Bấm ✅ Đăng hoặc ❌ Bỏ qua cho từng sản phẩm. ` +
    `Hết ${Math.round(opt.timeout / 60)} phút mà chưa trả lời thì sản phẩm đó không được đăng.`);
  for (const [i, p] of products.entries()) {
    const kb = { inline_keyboard: [[{ text: '✅ Đăng', callback_data: `${run}:${i}:y` }, { text: '❌ Bỏ qua', callback_data: `${run}:${i}:n` }]] };
    msgIds[i] = (await sendProduct(p, i, products.length, opt.platforms, kb)).message_id;
  }
  let allMsg = null;
  if (products.length > 1) {
    allMsg = (await send('Hoặc chọn cho tất cả:', { reply_markup: { inline_keyboard: [[
      { text: '✅ Đăng tất cả', callback_data: `${run}:all:y` }, { text: '❌ Bỏ tất cả', callback_data: `${run}:all:n` }]] } })).message_id;
  }

  const setDecision = async (i, yes) => {
    if (decision[i] !== null) return;
    decision[i] = yes;
    await call('editMessageReplyMarkup', { chat_id: CHAT, message_id: msgIds[i], reply_markup: { inline_keyboard: [] } }).catch(() => {});
    await send(yes ? '✅ Sẽ đăng' : '❌ Bỏ qua', { reply_parameters: { message_id: msgIds[i] } }).catch(() => {});
  };

  const deadline = Date.now() + opt.timeout * 1000;
  while (decision.includes(null) && Date.now() < deadline) {
    const wait = Math.max(1, Math.min(30, Math.floor((deadline - Date.now()) / 1000)));
    let updates;
    try { updates = await pollUpdates({ offset, timeout: wait, allowed_updates: ['callback_query'] }); }
    catch (e) { console.error(e.message); await new Promise(r => setTimeout(r, 5000)); continue; }
    for (const u of updates) {
      if (process.env.TG_DEBUG) console.error(`update ${u.update_id}: ${JSON.stringify(u.callback_query?.data ?? Object.keys(u))} chat=${u.callback_query?.message?.chat?.id}`);
      offset = u.update_id + 1;
      const q = u.callback_query;
      if (!q) continue;
      const fromChat = String(q.message?.chat?.id) === String(CHAT);
      const [r, idx, yn] = String(q.data || '').split(':');
      if (!fromChat || r !== run) { await call('answerCallbackQuery', { callback_query_id: q.id, text: 'Nút này đã hết hạn' }).catch(() => {}); continue; }
      await call('answerCallbackQuery', { callback_query_id: q.id, text: yn === 'y' ? 'Đã duyệt' : 'Đã bỏ qua' }).catch(() => {});
      if (idx === 'all') { for (let i = 0; i < products.length; i++) await setDecision(i, yn === 'y'); }
      else if (decision[+idx] !== undefined) await setDecision(+idx, yn === 'y');
    }
  }
  const result = products.map((p, i) => ({ folder: p.folder, decision: decision[i] === true ? 'APPROVED' : decision[i] === false ? 'REJECTED' : 'NO_ANSWER' }));
  if (opt.out) writeFileSync(opt.out, JSON.stringify({ run, platforms: opt.platforms, result }, null, 2));
  for (const r of result) console.log(`${r.decision} ${r.folder}`);
  console.log('APPROVAL_DONE'); // first, so the result is out even if the cleanup below fails
  // Confirm the consumed updates so they aren't delivered again.
  await call('getUpdates', { offset, timeout: 0 }).catch(() => {});
  if (allMsg) await call('editMessageReplyMarkup', { chat_id: CHAT, message_id: allMsg, reply_markup: { inline_keyboard: [] } }).catch(() => {});
  for (let i = 0; i < products.length; i++) if (decision[i] === null)
    await call('editMessageReplyMarkup', { chat_id: CHAT, message_id: msgIds[i], reply_markup: { inline_keyboard: [] } }).catch(() => {});

  const ok = products.filter((_, i) => decision[i] === true);
  const missing = decision.filter(d => d === null).length;
  await send(`Đã nhận: ${ok.length} sản phẩm sẽ được đăng` + (missing ? `, ${missing} không có trả lời (bỏ qua)` : '') + '.');

}

async function alert(args) {
  let timeout = 1800, buttons = 'done=✅ Đã xử lý xong;stop=❌ Dừng';
  const words = [];
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--timeout') timeout = Number(args[++i]);
    else if (args[i] === '--buttons') buttons = args[++i];
    else words.push(args[i]);
  }
  const text = words.join(' ') || await readStdin();
  if (!text.trim()) die('alert needs a text');
  const run = randomBytes(3).toString('hex');
  const opts = buttons.split(';').map((b) => b.split('=')).filter(([k, l]) => k && l);
  if (!opts.length || opts.some(([k]) => !/^[a-z0-9_-]{1,20}$/i.test(k))) die('bad --buttons, use "key=Label;key2=Label 2"');
  let offset = await latestOffset();
  const msg = await send(text, { reply_markup: { inline_keyboard: [opts.map(([k, l]) => ({ text: l, callback_data: `${run}:${k}` }))] } });
  let answer = null;
  const deadline = Date.now() + timeout * 1000;
  while (!answer && Date.now() < deadline) {
    const wait = Math.max(1, Math.min(30, Math.floor((deadline - Date.now()) / 1000)));
    let updates;
    try { updates = await pollUpdates({ offset, timeout: wait, allowed_updates: ['callback_query'] }); }
    catch (e) { console.error(`getUpdates: ${e.message} ${e.cause?.code || e.cause?.message || ""}`); await new Promise((r) => setTimeout(r, 5000)); continue; }
    for (const u of updates) {
      if (process.env.TG_DEBUG) console.error(`update ${u.update_id}: ${JSON.stringify(u.callback_query?.data ?? Object.keys(u))} chat=${u.callback_query?.message?.chat?.id}`);
      offset = u.update_id + 1;
      const q = u.callback_query;
      if (!q) continue;
      const [r, key] = String(q.data || '').split(':');
      const valid = String(q.message?.chat?.id) === String(CHAT) && r === run && opts.some(([k]) => k === key);
      await call('answerCallbackQuery', { callback_query_id: q.id, text: valid ? 'Đã nhận' : 'Nút này đã hết hạn' }).catch(() => {});
      if (valid && !answer) answer = key;
    }
  }
  console.log(`ANSWER ${answer || 'none'}`); // first, so the result is out even if the cleanup below fails
  await call('getUpdates', { offset, timeout: 0 }).catch(() => {});
  await call('editMessageReplyMarkup', { chat_id: CHAT, message_id: msg.message_id, reply_markup: { inline_keyboard: [] } }).catch(() => {});
  const label = answer ? opts.find(([k]) => k === answer)[1] : '⏰ Hết giờ, không có trả lời';
  await send(label, { reply_parameters: { message_id: msg.message_id } }).catch(() => {});
}

async function readStdin() {
  if (process.stdin.isTTY) return '';
  let s = ''; for await (const c of process.stdin) s += c; return s;
}

const [cmd, ...rest] = process.argv.slice(2);
if (!TOKEN) die('TELEGRAM_BOT_TOKEN is not set (put it in .env in the project root)');
try {
  if (cmd === 'chat-id') {
    const u = await call('getUpdates', { timeout: 0 });
    const chats = new Map(u.map(x => (x.message || x.callback_query?.message || {}).chat).filter(Boolean).map(c => [c.id, c]));
    if (!chats.size) console.log('No messages yet: send any message to the bot in Telegram, then run this again.');
    for (const c of chats.values()) console.log(`${c.id}\t${c.type}\t${c.title || [c.first_name, c.last_name].filter(Boolean).join(' ')}${c.username ? ' @' + c.username : ''}`);
  } else {
    if (!CHAT) die('TELEGRAM_CHAT_ID is not set (run "chat-id" to find it, then put it in .env)');
    if (cmd === 'check') {
      const me = await call('getMe');
      const chat = await call('getChat', { chat_id: CHAT });
      const hook = await call('getWebhookInfo');
      if (hook.url) die(`a webhook is set (${hook.url}); getUpdates won't work. Remove it with deleteWebhook.`);
      // A competing poller cuts our long poll short with Conflict, usually within a few seconds. Poll for ~12 s
      // without an offset, so nothing is confirmed (consumed). One clean poll means no competitor; two conflicts mean it's not a passing overlap.
      let conflicts = 0;
      for (let i = 0; i < 3 && conflicts < 2; i++) {
        try { await call('getUpdates', { timeout: 4, limit: 1, allowed_updates: ['callback_query'] }); break; }
        catch (e) { if (!/Conflict/.test(e.message)) throw e; conflicts++; await new Promise((r) => setTimeout(r, 1000)); }
      }
      if (conflicts >= 2) die(`getUpdates conflict: ${CONFLICT_HINT}. Button answers (ask/alert) won't work; send still does.`);
      console.log(`OK bot @${me.username} -> chat ${chat.id} (${chat.title || chat.first_name || chat.type})`);
    } else if (cmd === 'send') {
      const text = rest.join(' ') || await readStdin();
      if (!text.trim()) die('nothing to send');
      for (let i = 0; i < text.length; i += 4000) await send(text.slice(i, i + 4000));
      console.log('SENT');
    } else if (cmd === 'ask') {
      await ask(rest);
    } else if (cmd === 'alert') {
      await alert(rest);
    } else {
      die('usage: telegram.mjs check | chat-id | send "<text>" | ask [--platforms p] [--timeout s] [--out f] <folder>... | alert [--timeout s] [--buttons "k=Label;k2=Label"] "<text>"');
    }
  }
} catch (e) { die(e.message); }
