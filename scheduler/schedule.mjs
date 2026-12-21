// Helper for the daily Facebook schedule (scheduler/run.sh). No dependencies.
//
//   node schedule.mjs slots [YYYY-MM-DD]          today's post times, one per line
//   node schedule.mjs count [YYYY-MM-DD]          number of posts today
//   node schedule.mjs approval-timeout            seconds until the approval window closes (first slot - N min), min 600
//   node schedule.mjs candidates                  folders ready to post: promo.mp4 + 4 social files, not posted on
//                                                 facebook, never answered in an earlier approval, never attempted
//   node schedule.mjs carryover <date>            number of videos approved on earlier days (last carry_over_days) but not
//                                                 posted yet; they go first on <date>, so prepare grabs that many fewer
//   node schedule.mjs next <date>                 next folder to post on <date>: carried-over videos first, then <date>'s APPROVED
//                                                 ones; marks it attempted (a failed post is never retried automatically)
//   node schedule.mjs posted <folder>             exit 0 if output/social_links.md has "| facebook | posted |"
//   node schedule.mjs summary <date>              plain-text day report for Telegram
//   node schedule.mjs cancel <date> [reason]      no more posts that day (state.json "cancelled")
//
// State per day lives in data/schedule/<date>.approval.json (written by telegram.mjs ask --out)
// and data/schedule/<date>.state.json ({ attempted: { folder: "HH:MM" } }).
import { readFileSync, writeFileSync, existsSync, readdirSync, mkdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const CFG = JSON.parse(readFileSync(join(ROOT, 'scheduler/schedule.json'), 'utf8'));
const DIR = join(ROOT, 'data/schedule');
mkdirSync(DIR, { recursive: true });

const pad = (n) => String(n).padStart(2, '0');
const today = () => { const d = new Date(); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
const isWeekend = (date) => [0, 6].includes(new Date(`${date}T12:00:00`).getDay());
const slots = (date) => (isWeekend(date) ? CFG.weekend : CFG.weekday);
const readJson = (p, dflt) => (existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : dflt);
const statePath = (date) => join(DIR, `${date}.state.json`);
const approvalPath = (date) => join(DIR, `${date}.approval.json`);
const isPosted = (folder) => {
  const p = join(ROOT, folder, 'output/social_links.md');
  return existsSync(p) && /\|\s*facebook\s*\|\s*posted\s*\|/.test(readFileSync(p, 'utf8'));
};
const allAnswered = () => {
  const seen = new Set();
  for (const f of readdirSync(DIR)) {
    if (f.endsWith('.approval.json')) for (const r of readJson(join(DIR, f), {}).result || []) if (r.decision !== 'NO_ANSWER') seen.add(r.folder);
    if (f.endsWith('.state.json')) for (const k of Object.keys(readJson(join(DIR, f), {}).attempted || {})) seen.add(k);
  }
  return seen;
};
const attemptedAnywhere = () => {
  const s = new Set();
  for (const f of readdirSync(DIR)) if (f.endsWith('.state.json')) for (const k of Object.keys(readJson(join(DIR, f), {}).attempted || {})) s.add(k);
  return s;
};
const approvedOn = (date) => (readJson(approvalPath(date), {}).result || []).filter((r) => r.decision === 'APPROVED').map((r) => r.folder);
const cancelled = (date) => !!readJson(statePath(date), {}).cancelled;
// Approved on an earlier day (within carry_over_days, that day not cancelled), never posted or attempted.
const carryOver = (date) => {
  const done = attemptedAnywhere(), out = [];
  for (let i = CFG.carry_over_days || 7; i >= 1; i--) {
    const d = new Date(`${date}T12:00:00`); d.setDate(d.getDate() - i);
    const day = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    if (cancelled(day)) continue;
    for (const f of approvedOn(day)) if (!done.has(f) && !isPosted(f) && !out.includes(f)) out.push(f);
  }
  return out;
};
const name = (folder) => folder.replace(/^data\/[^_]+_/, '').slice(0, 60);

const [cmd, arg] = process.argv.slice(2);
switch (cmd) {
  case 'slots': console.log(slots(arg || today()).join('\n')); break;
  case 'count': console.log(slots(arg || today()).length); break;
  case 'approval-timeout': {
    const [h, m] = slots(today())[0].split(':').map(Number);
    const close = new Date(); close.setHours(h, m - CFG.approval_close_minutes_before_first_slot, 0, 0);
    console.log(Math.max(600, Math.round((close - Date.now()) / 1000)));
    break;
  }
  case 'candidates': {
    const answered = allAnswered();
    const out = [];
    for (const d of readdirSync(join(ROOT, 'data'))) {
      const folder = `data/${d}`, o = join(ROOT, folder, 'output');
      if (d === 'schedule' || !existsSync(join(o, 'promo.mp4'))) continue;
      if (!['facebook_caption', 'facebook_comment'].every((f) => existsSync(join(o, `${f}.md`)))) continue;
      if (isPosted(folder) || answered.has(folder)) continue;
      out.push([statSync(join(o, 'promo.mp4')).mtimeMs, folder]);
    }
    out.sort((a, b) => a[0] - b[0]).forEach(([, f]) => console.log(f));
    break;
  }
  case 'carryover': console.log(carryOver(arg || today()).length); break;
  case 'next': {
    const date = arg || today();
    const st = readJson(statePath(date), { attempted: {} });
    if (st.cancelled) process.exit(3);
    const done = attemptedAnywhere();
    const f = [...carryOver(date), ...approvedOn(date)].find((x) => !done.has(x) && !isPosted(x));
    if (!f) process.exit(3);
    const d = new Date();
    st.attempted[f] = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
    writeFileSync(statePath(date), JSON.stringify(st, null, 2));
    console.log(f);
    break;
  }
  case 'cancel': {
    const date = arg || today();
    const st = readJson(statePath(date), { attempted: {} });
    st.cancelled = process.argv[4] || 'cancelled by the user';
    writeFileSync(statePath(date), JSON.stringify(st, null, 2));
    console.log(`cancelled ${date}: ${st.cancelled}`);
    break;
  }
  case 'posted': process.exit(isPosted(arg) ? 0 : 1);
  case 'summary': {
    const date = arg || today();
    const res = readJson(approvalPath(date), null);
    const st = readJson(statePath(date), { attempted: {} });
    const lines = [`Báo cáo ngày ${date} (${slots(date).length} khung giờ: ${slots(date).join(', ')})`];
    if (st.cancelled) lines.push(`Đã hủy các bài đăng còn lại: ${st.cancelled}`);
    if (!res && !Object.keys(st.attempted || {}).length) lines.push('Không có danh sách duyệt hôm nay (bước chuẩn bị chưa chạy hoặc bị lỗi).');
    const rows = [...(res?.result || [])];
    for (const f of Object.keys(st.attempted || {})) if (!rows.some((r) => r.folder === f)) rows.push({ folder: f, decision: 'APPROVED', carried: true });
    for (const r of rows) {
      let s;
      if (r.decision !== 'APPROVED') s = r.decision === 'REJECTED' ? 'bỏ qua' : 'không trả lời';
      else if (isPosted(r.folder)) {
        const row = readFileSync(join(ROOT, r.folder, 'output/social_links.md'), 'utf8').split('\n').find((l) => /\|\s*facebook\s*\|\s*posted/.test(l));
        s = `đã đăng ${st.attempted[r.folder] || ''} ${row?.split('|')[3]?.trim() || ''}`.trim();
      } else s = st.attempted[r.folder] ? `LỖI khi đăng lúc ${st.attempted[r.folder]}` : st.cancelled ? 'đã hủy' : 'chưa đăng (hết khung giờ)';
      lines.push(`- ${name(r.folder)}${r.carried ? ' (từ hôm trước)' : ''}: ${s}`);
    }
    console.log(lines.join('\n'));
    break;
  }
  default:
    console.error('usage: schedule.mjs slots|count|approval-timeout|candidates|next <date>|posted <folder>|summary <date>');
    process.exit(2);
}
