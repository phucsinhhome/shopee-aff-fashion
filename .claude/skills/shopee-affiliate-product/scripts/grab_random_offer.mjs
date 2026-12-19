// Pick a random Shopee Affiliate product offer, create its affiliate link,
// and save metadata + media to "<project root>/data/<affiliate code>_<product name>/".
//
// Attaches with Playwright to the already-running Chrome ("{{CHROME_PROFILE}}" profile
// copy, CDP on 127.0.0.1:9333). It never opens shopee.vn product pages, because
// Shopee answers automated product-page visits with a CAPTCHA ("crawler_item").
// All product data comes from the affiliate offer-list API.
//
// Usage: node grab_random_offer.mjs [--out <dir, default <project root>/data>] [--keyword "áo thun"] [--pages 5] [--count 1]
//                                    [--min-sold N] [--no-filter] [--sort 1|2]
//
// Product filter: setup/local.env (written by setup/configure.sh) may hold PRODUCT_KEYWORDS (comma/semicolon list)
// and MIN_SOLD. Every run applies them: each offer-list fetch searches one saved keyword at random, and offers with
// fewer total sales (historical_sold) than MIN_SOLD are skipped. --keyword replaces the saved keywords for this run,
// --min-sold replaces MIN_SOLD, and --no-filter ignores both saved values. With a minimum, the list is sorted by sales
// (sort_type 2) and every word of the keyword must appear in the product name.
//
// Exit codes: 0 ok, 1 error, 3 blocked by Shopee. When blocked it prints one line
//   BLOCKED: captcha <url>   (anti-bot challenge or "try again later" page; the user must solve it in Chrome)
//   BLOCKED: login <url>     (logged out of affiliate.shopee.vn)
// and leaves the affiliate tab open on that page, in front, for the user. Products saved before the block stay saved.

import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const CDP = process.env.CDP_URL || 'http://127.0.0.1:9333';
const OFFER_URL = 'https://affiliate.shopee.vn/offer/product_offer';
const IMG = (h) => `https://down-vn.img.susercontent.com/file/${h}`;

const args = process.argv.slice(2);
const opt = (name, def) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : def;
};
// This script lives in <project root>/.claude/skills/shopee-affiliate-product/scripts/.
const PROJECT_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..');
const ROOT = path.resolve(opt('out', path.join(PROJECT_ROOT, 'data')));
fs.mkdirSync(ROOT, { recursive: true });
// Saved product filter from setup/local.env (same parsing as setup/check_logins.mjs).
const ENV_PATH = path.join(PROJECT_ROOT, 'setup', 'local.env');
const env = Object.fromEntries((fs.existsSync(ENV_PATH) ? fs.readFileSync(ENV_PATH, 'utf8') : '')
  .split('\n').map((l) => l.match(/^([A-Z_]+)=(.*)$/)).filter(Boolean)
  .map(([, k, v]) => [k, /^"/.test(v) ? v.slice(1, -1).replace(/\\(.)/g, '$1') : v.replace(/^'(.*)'$/, '$1')]));
const noFilter = args.includes('--no-filter');
const savedKeywords = noFilter ? [] : String(env.PRODUCT_KEYWORDS || '').split(/[,;]/).map((k) => k.trim()).filter(Boolean);
const cliKeyword = opt('keyword', '');
const keywords = cliKeyword ? [cliKeyword] : savedKeywords;
const minSold = Number(opt('min-sold', noFilter ? 0 : env.MIN_SOLD || 0)) || 0;
const soldOf = (o) => Number(o.batch_item_for_item_card_full?.historical_sold) || 0;
// sort_type 1 (the site's default) lists mostly new offers with 0 sold; 2 sorts by sales (checked 2026-12-19).
// With a minimum sold count, sort by sales or almost nothing passes. --sort overrides.
const sortType = opt('sort', minSold > 0 ? '2' : '1');
// The sales sort also returns loose matches (a baby pillow, or a sleep mask named "Đồ Bịt Mắt Ngủ", for "đồ ngủ"),
// so the whole keyword must appear in the name as a phrase (case- and spacing-insensitive).
const norm = (t) => ` ${String(t || '').toLowerCase().normalize('NFC').replace(/[^\p{L}\p{N}]+/gu, ' ').trim()} `;
const matchesKeyword = (o) => !o._keyword || norm(o.batch_item_for_item_card_full?.name).includes(norm(o._keyword));
const maxPages = Number(opt('pages', 5));
const count = Math.max(1, Number(opt('count', 1)));
const PAGE_LIMIT = 20;

// Thrown when Shopee shows an anti-bot challenge or a login page. Never retried: a person has to resolve it.
class BlockedError extends Error {
  constructor(kind, url) { super(`${kind} ${url}`); this.kind = kind; this.url = url; }
}
const ANTI_BOT_CODES = new Set([90309999]); // seen as {"error":90309999,...} when Shopee's anti-bot kicks in
const isChallengeUrl = (u) => /shopee\.vn\/verify\/|anti_bot_tracking_id/.test(u);
const isLoginUrl = (u) => /shopee\.vn\/(buyer\/)?login|accounts\.shopee/.test(u);
let activePage = null;

// Call after a failed API answer or at any checkpoint: turns a challenge/login state into a BlockedError.
function checkBlocked(page, body = '') {
  const url = page.url();
  if (isChallengeUrl(url)) throw new BlockedError('captcha', url);
  if (isLoginUrl(url)) throw new BlockedError('login', url);
  let j; try { j = JSON.parse(body); } catch {}
  if (j && (ANTI_BOT_CODES.has(j.error) || ANTI_BOT_CODES.has(j.code))) throw new BlockedError('captcha', url);
  if (j && (j.is_login === false || /not.?login|unauthori[sz]ed/i.test(String(j.msg || j.message || '')))) throw new BlockedError('login', url);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const vnd = (raw) => (raw == null || raw === '' ? '' : `₫${Math.round(Number(raw) / 100000).toLocaleString('vi-VN')}`);
const safeName = (s) =>
  s.replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().replace(/[. ]+$/, '').slice(0, 80).trim();

function existingCodesAndItems() {
  const items = new Set();
  for (const d of fs.readdirSync(ROOT, { withFileTypes: true })) {
    const f = path.join(ROOT, d.name, 'product.json');
    if (d.isDirectory() && fs.existsSync(f)) {
      try { items.add(String(JSON.parse(fs.readFileSync(f, 'utf8')).offer.item_id)); } catch {}
    }
  }
  return items;
}

async function getAffiliatePage(ctx) {
  let page = ctx.pages().find((p) => p.url().startsWith('https://affiliate.shopee.vn/'));
  let opened = false;
  if (!page) {
    page = await ctx.newPage();
    opened = true;
    await page.goto(OFFER_URL, { waitUntil: 'domcontentloaded' });
    await sleep(3000);
  }
  activePage = page;
  checkBlocked(page);
  if (!page.url().startsWith('https://affiliate.shopee.vn/')) throw new BlockedError('login', page.url());
  return { page, opened };
}

const apiGet = (page, url) =>
  page.evaluate(async (u) => {
    const r = await fetch(u, { credentials: 'include' });
    return { status: r.status, body: await r.text() };
  }, url);

async function fetchOffers(page, keyword, firstPage = false) {
  const offset = firstPage ? 0 : Math.floor(Math.random() * maxPages) * PAGE_LIMIT;
  const q = new URLSearchParams({ list_type: '0', sort_type: sortType, page_offset: String(offset), page_limit: String(PAGE_LIMIT), client_type: '1' });
  if (keyword) q.set('keyword', keyword);
  const { status, body } = await apiGet(page, `/api/v3/offer/product/list?${q}`);
  let json; try { json = JSON.parse(body); } catch {}
  if (status !== 200 || json?.code !== 0) {
    checkBlocked(page, body);
    throw new Error(`Offer list API failed: ${status} ${body.slice(0, 200)}`);
  }
  const list = json.data?.list || [];
  // A narrow keyword may have fewer than maxPages pages: fall back to its first page.
  if (!list.length && offset > 0) { await sleep(500 + Math.random() * 500); return fetchOffers(page, keyword, true); }
  return list.map((o) => ({ ...o, _keyword: keyword }));
}

async function getOfferLink(page, offer) {
  const card = offer.batch_item_for_item_card_full;
  const payload = {
    operationName: 'batchGetProductOfferLink',
    query: `query batchGetProductOfferLink($sourceCaller: SourceCaller!, $productOfferLinkParams: [ProductOfferLinkParam!]!, $advancedLinkParams: AdvancedLinkParams) {
      productOfferLinks(productOfferLinkParams: $productOfferLinkParams, sourceCaller: $sourceCaller, advancedLinkParams: $advancedLinkParams) { itemId shopId productOfferLink }
    }`,
    variables: {
      productOfferLinkParams: [{ itemId: String(card.itemid), shopId: Number(card.shopid), trace: offer.trace || '' }],
      sourceCaller: 'WEB_SITE_CALLER',
      advancedLinkParams: { subId1: '', subId2: '', subId3: '', subId4: '', subId5: '' },
    },
  };
  const res = await page.evaluate(async (p) => {
    const r = await fetch('/api/v3/gql?q=productOfferLinks', {
      method: 'POST', credentials: 'include', headers: { 'content-type': 'application/json' }, body: JSON.stringify(p),
    });
    return { status: r.status, body: await r.text() };
  }, payload);
  let link; try { link = JSON.parse(res.body)?.data?.productOfferLinks?.[0]?.productOfferLink; } catch {}
  if (!link) checkBlocked(page, res.body);
  if (!link) throw new Error(`Link API failed: ${res.status} ${res.body.slice(0, 300)}`);
  return link;
}

function videoUrl(v) {
  const fmts = [...(v.formats || [])].filter((f) => f.url).sort((a, b) => (b.width || 0) * (b.height || 0) - (a.width || 0) * (a.height || 0));
  return fmts[0]?.url || v.default_format?.url || v.url || null;
}

async function download(url, dest) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const r = await fetch(url);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const buf = Buffer.from(await r.arrayBuffer());
      fs.writeFileSync(dest, buf);
      return buf.length;
    } catch (e) {
      if (attempt === 3) { console.warn(`  ! failed ${url}: ${e.message}`); return 0; }
      await sleep(1000 * attempt);
    }
  }
}

function buildMarkdown({ link, code, offer, card, media, scrapedAt }) {
  const rating = card.item_rating || {};
  const rc = rating.rating_count || [];
  const priceRange = card.price_min !== card.price_max ? `${vnd(card.price_min)} – ${vnd(card.price_max)}` : vnd(card.price);
  const before = card.price_before_discount && card.price_before_discount !== '0' ? vnd(card.price_before_discount) : '';
  const rows = [
    ['Affiliate link', link],
    ['Affiliate code', code],
    ['Product name', card.name],
    ['Product URL', offer.product_link],
    ['Item ID / Shop ID', `${card.itemid} / ${card.shopid}`],
    ['Shop', `${card.shop_name || ''}${card.is_official_shop ? ' (Shopee Mall)' : ''}${card.shop_location ? ` — ${card.shop_location}` : ''}`],
    ['Brand', card.brand || ''],
    ['Category ID', card.catid ?? ''],
    ['Price', priceRange],
    ['Price before discount', before],
    ['Discount', card.raw_discount ? `${card.raw_discount}%` : (card.discount || '')],
    ['Commission rate', offer.max_commission_rate && offer.max_commission_rate !== '0%' ? offer.max_commission_rate : offer.default_commission_rate],
    ['Seller commission', offer.seller_commission_rate || ''],
    ['Default commission', offer.default_commission_rate || ''],
    ['Rating', rating.rating_star ? `${rating.rating_star.toFixed(2)} ★ (${rc[0] ?? 0} ratings)` : ''],
    ['Sold (total / 30 days)', `${card.historical_sold_text || card.historical_sold || ''} / ${card.sold_text || card.sold || ''}`],
    ['Likes', card.liked_count ?? ''],
    ['Stock', card.stock ?? ''],
    ['Free shipping', card.show_free_shipping ? 'yes' : 'no'],
    ['Listed since', card.ctime ? new Date(card.ctime * 1000).toISOString().slice(0, 10) : ''],
    ['Scraped at', scrapedAt],
  ];
  const esc = (v) => String(v ?? '').replace(/\|/g, '\\|');
  let md = `# ${card.name}\n\n| Field | Value |\n|---|---|\n${rows.map(([k, v]) => `| ${k} | ${esc(v)} |`).join('\n')}\n`;

  if (rc.length > 1) md += `\n## Rating breakdown\n\n| ★5 | ★4 | ★3 | ★2 | ★1 |\n|---|---|---|---|---|\n| ${rc[5] ?? 0} | ${rc[4] ?? 0} | ${rc[3] ?? 0} | ${rc[2] ?? 0} | ${rc[1] ?? 0} |\n`;

  const tv = card.tier_variations || [];
  if (tv.length) {
    md += `\n## Variations\n`;
    for (const t of tv) md += `\n- **${t.name}**: ${(t.options || []).join(', ')}`;
    md += '\n';
  }
  const vouchers = offer.promotion_vouchers || [];
  if (vouchers.length) md += `\n## Promotion vouchers\n\n\`\`\`json\n${JSON.stringify(vouchers, null, 2)}\n\`\`\`\n`;

  md += `\n## Media (\`media/\`)\n\n${media.map((m) => `- \`${m.file}\` — ${m.kind}${m.label ? ` (${m.label})` : ''} — ${m.url}`).join('\n') || '_none_'}\n`;
  md += `\n## Notes\n\n- Data comes from the Shopee Affiliate offer-list API. Product description and attributes are not included, because opening the product page triggers Shopee's CAPTCHA.\n- Raw API data: \`product.json\`.\n`;
  return md;
}

async function saveProduct(page, offer) {
  const card = offer.batch_item_for_item_card_full;
  await sleep(800 + Math.random() * 1200);
  const link = await getOfferLink(page, offer);
  const code = new URL(link).pathname.split('/').filter(Boolean).pop();
  console.log(`Affiliate link: ${link}`);

  const dir = path.join(ROOT, `${code}_${safeName(card.name)}`);
  const mediaDir = path.join(dir, 'media');
  fs.mkdirSync(mediaDir, { recursive: true });

  const media = [];
  const pad = (n) => String(n).padStart(2, '0');
  (card.images || []).forEach((h, i) => media.push({ kind: 'image', url: IMG(h), file: `image_${pad(i + 1)}.jpg` }));
  for (const t of card.tier_variations || []) {
    (t.images || []).forEach((h, i) => {
      if (!h) return;
      const label = `${t.name}: ${t.options?.[i] ?? i + 1}`;
      media.push({ kind: 'variation image', label, url: IMG(h), file: `variation_${pad(i + 1)}_${safeName(String(t.options?.[i] ?? i + 1)).replace(/ /g, '_')}.jpg` });
    });
  }
  (card.video_info_list || []).forEach((v, i) => {
    const u = videoUrl(v);
    if (u) media.push({ kind: 'video', url: u, file: `video_${pad(i + 1)}.mp4` });
    if (v.thumb_url) media.push({ kind: 'video thumbnail', url: IMG(v.thumb_url), file: `video_${pad(i + 1)}_thumb.jpg` });
  });

  for (const m of media) {
    m.bytes = await download(m.url, path.join(mediaDir, m.file));
    console.log(`  ${m.bytes ? '✓' : '✗'} ${m.file} (${m.bytes} bytes)`);
  }
  const ok = media.filter((m) => m.bytes);

  const scrapedAt = new Date().toISOString();
  const { _keyword, ...rawOffer } = offer;
  const filter = { keyword: _keyword || null, min_sold: minSold };
  fs.writeFileSync(path.join(dir, 'product.json'), JSON.stringify({ affiliate_link: link, affiliate_code: code, scraped_at: scrapedAt, filter, offer: rawOffer }, null, 2));
  fs.writeFileSync(path.join(dir, 'metadata.md'), buildMarkdown({ link, code, offer, card, media: ok, scrapedAt }));
  console.log(`\nSaved: ${dir}\n  ${ok.length}/${media.length} media files`);
}

async function main() {
  const browser = await chromium.connectOverCDP(CDP);
  const ctx = browser.contexts()[0];
  const { page, opened } = await getAffiliatePage(ctx);
  let blocked = false;
  try {
    const done = existingCodesAndItems();
    console.log(`Filter: keywords=${keywords.length ? keywords.join(' | ') : '<any>'}; min sold=${minSold || '<none>'}; sort=${sortType === '2' ? 'sales' : sortType}`);
    const fresh = (list) => list.filter((o) => o.batch_item_for_item_card_full && !done.has(String(o.item_id)) && soldOf(o) >= minSold && matchesKeyword(o));
    // Spread fetches over the keywords (shuffled), so several products don't all come from one keyword.
    const kwOrder = [...keywords].sort(() => Math.random() - 0.5);
    const nextKeyword = (i) => (kwOrder.length ? kwOrder[i % kwOrder.length] : '');
    // Filters make empty pages likelier, so allow more fetches; each one is a single offer-list API call.
    const maxFetches = keywords.length || minSold ? Math.max(4, Math.min(10, count + kwOrder.length + 2)) : 4;
    let offers = [];
    // With several products, fetch at least one page per keyword (up to count) so they can come from different keywords.
    for (let i = 0; i < maxFetches && (offers.length < count || i < Math.min(count, kwOrder.length)); i++) {
      if (i) await sleep(700 + Math.random() * 800);
      const more = fresh(await fetchOffers(page, nextKeyword(i))).filter((o) => !offers.some((x) => x.item_id === o.item_id));
      offers.push(...more);
    }
    if (!offers.length) throw new Error(`No new offers found${keywords.length || minSold ? ` matching the filter (keywords: ${keywords.join(' | ') || 'any'}; min sold: ${minSold}). Try a larger --pages, a lower MIN_SOLD or other keywords` : ''}.`);
    for (let n = 0; n < count && offers.length; n++) {
      const offer = offers.splice(Math.floor(Math.random() * offers.length), 1)[0];
      done.add(String(offer.item_id));
      console.log(`\n[${n + 1}/${count}] ${offer.batch_item_for_item_card_full.name} (item ${offer.item_id}; sold ${soldOf(offer)}${offer._keyword ? `; keyword "${offer._keyword}"` : ''})`);
      await saveProduct(page, offer);
    }
  } catch (e) {
    blocked = e instanceof BlockedError;
    throw e;
  } finally {
    // Keep a tab we opened if it's blocked: the user solves the challenge there.
    if (opened && !blocked) await page.close();
    // Do not close the browser: it is the user's Chrome. Just exit to drop the CDP connection.
  }
}

main().then(() => process.exit(0), async (e) => {
  if (e instanceof BlockedError) {
    // An API-level block leaves the tab looking normal: reload once so the challenge shows for the user.
    if (activePage && e.kind === 'captcha' && !isChallengeUrl(activePage.url()))
      await activePage.reload({ waitUntil: 'domcontentloaded' }).catch(() => {});
    await activePage?.bringToFront().catch(() => {});
    console.log(`BLOCKED: ${e.kind} ${e.url}`);
    console.error(e.kind === 'captcha'
      ? 'Shopee shows an anti-bot challenge. A person must solve it in the Chrome window (affiliate tab), then rerun.'
      : 'Logged out of affiliate.shopee.vn. A person must log in in the Chrome window, then rerun.');
    process.exit(3);
  }
  console.error('ERROR:', e.message);
  process.exit(1);
});
