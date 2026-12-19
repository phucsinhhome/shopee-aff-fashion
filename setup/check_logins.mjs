// Check the automation Chrome (port 9333) is logged in to Shopee Affiliate and Facebook, and that
// Facebook is acting as the fan page from setup/local.env. With --switch, switch Facebook into that page.
//
//   ~/.local/opt/node/bin/node setup/check_logins.mjs            # check only
//   ~/.local/opt/node/bin/node setup/check_logins.mjs --switch   # check, and switch Facebook to the page if needed
//
// Prints OK / FAIL lines and exits 1 if anything FAILs. Never types passwords. Shopee is checked from cookies only;
// for Facebook it opens its own tab and closes it.
// How "acting as the page" is detected: Facebook sets the i_user cookie to the page's numeric id while you act as it.
import { readFileSync, existsSync } from 'node:fs';
import { chromium } from 'playwright-core';

const CDP = process.env.CDP_URL || 'http://127.0.0.1:9333';
const SWITCH = process.argv.includes('--switch');
const env = Object.fromEntries((existsSync('setup/local.env') ? readFileSync('setup/local.env', 'utf8') : '')
  .split('\n').map((l) => l.match(/^([A-Z_]+)=(.*)$/)).filter(Boolean)
  .map(([, k, v]) => [k, /^"/.test(v) ? v.slice(1, -1).replace(/\\(.)/g, '$1') : v.replace(/^'(.*)'$/, '$1')]));
const PAGE_ID = env.FB_PAGE_ID;
const PAGE_NAME = env.FB_PAGE_NAME;
let fail = 0;
const ok = (m) => console.log(`  OK    ${m}`);
const bad = (m) => { console.log(`  FAIL  ${m}`); fail = 1; };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Passive on purpose: opening affiliate tabs or calling its API from a script trips Shopee's anti-bot CAPTCHA.
async function checkShopee(ctx) {
  const uid = (await ctx.cookies('https://affiliate.shopee.vn')).find((c) => c.name === 'SPC_U')?.value;
  if (!/^\d+$/.test(uid || '')) return bad('Shopee: not logged in. Log in at https://affiliate.shopee.vn/offer/product_offer');
  ok(`Shopee: logged in (user ${uid})`);
  const tabs = ctx.pages().map((p) => p.url());
  if (tabs.some((u) => /shopee\.vn\/verify\/(captcha|traffic)/.test(u)))
    bad('Shopee: a tab shows a CAPTCHA or "Try again later" page. Solve it (or wait a few minutes), then reload https://affiliate.shopee.vn/offer/product_offer');
  else if (tabs.some((u) => u.startsWith('https://affiliate.shopee.vn/'))) ok('Shopee: affiliate tab open');
}

const fbCookie = async (ctx, name) => (await ctx.cookies('https://www.facebook.com')).find((c) => c.name === name)?.value;

async function pageNumericId(page) {
  if (/^\d+$/.test(PAGE_ID)) return PAGE_ID;
  await page.goto(`https://www.facebook.com/${PAGE_ID}`, { waitUntil: 'domcontentloaded' });
  await sleep(4000);
  const html = await page.content();
  return html.match(new RegExp(`"userVanity":"${esc(PAGE_ID)}","userID":"(\\d+)"`, 'i'))?.[1] || null;
}

async function switchToPage(page, ctx, pageNum) {
  await page.goto('https://www.facebook.com/', { waitUntil: 'domcontentloaded' });
  await sleep(4000);
  // The account menu: top-right avatar. English and Vietnamese labels.
  const account = page.locator('[role=button][aria-label="Account, your profile"], [role=button][aria-label="Your profile"], [role=button][aria-label="Trang cá nhân của bạn"], [role=button][aria-label="Tài khoản, trang cá nhân của bạn"]').first();
  await account.click({ timeout: 10000 });
  await sleep(2000);
  const name = new RegExp(esc(PAGE_NAME), 'i');
  const direct = page.locator('[role=dialog] [role=button]').filter({ hasText: name }).or(page.locator(`[role=dialog] [role=button][aria-label*="${PAGE_NAME}"]`)).first();
  if (await direct.count()) {
    await direct.click();
  } else {
    await page.locator('[role=dialog] [role=button]').filter({ hasText: /^(See all profiles|Xem tất cả trang cá nhân)$/i }).first().click({ timeout: 10000 });
    await sleep(2500);
    // The profiles list: click the row with the page's name (radio/button/listitem, whatever Facebook uses).
    const row = page.locator('[role=dialog] [role=radio], [role=dialog] [role=button], [role=dialog] [role=listitem]').filter({ hasText: name }).last();
    await row.click({ timeout: 10000 });
  }
  // Wait for the switch; click a confirmation button if Facebook asks.
  for (let i = 0; i < 20; i++) {
    if ((await fbCookie(ctx, 'i_user')) === pageNum) return true;
    const confirm = page.locator('[role=dialog] [role=button]').filter({ hasText: /^(Switch|Chuyển|Switch now|Chuyển ngay)$/i }).first();
    if (await confirm.count().catch(() => 0)) await confirm.click().catch(() => {});
    await sleep(1000);
  }
  return false;
}

async function checkFacebook(ctx) {
  if (!PAGE_ID || !PAGE_NAME) return bad('FB_PAGE_ID / FB_PAGE_NAME missing in setup/local.env: run setup/configure.sh (INSTALL.md step 5)');
  if (!(await fbCookie(ctx, 'c_user'))) return bad('Facebook: not logged in. Log in at https://www.facebook.com with the account that manages the page');
  ok('Facebook: logged in');
  const page = await ctx.newPage();
  try {
    const pageNum = await pageNumericId(page);
    if (!pageNum) return bad(`Facebook: couldn't read the numeric id of https://www.facebook.com/${PAGE_ID}. Check FB_PAGE_ID, and that this account can see the page`);
    if ((await fbCookie(ctx, 'i_user')) === pageNum) return ok(`Facebook: acting as the page ${PAGE_NAME} (${pageNum})`);
    if (!SWITCH) return bad(`Facebook: not acting as the page ${PAGE_NAME}. Rerun with --switch, or switch in Chrome: profile picture (top right) → See all profiles → ${PAGE_NAME}`);
    let done = false;
    try { done = await switchToPage(page, ctx, pageNum); } catch (e) { console.log(`        switch attempt: ${e.message.split('\n')[0]}`); }
    if (done) ok(`Facebook: switched to the page ${PAGE_NAME} (${pageNum})`);
    else bad(`Facebook: couldn't switch to ${PAGE_NAME} automatically (is this account an admin of the page?). Switch in Chrome: profile picture (top right) → See all profiles → ${PAGE_NAME}, then rerun`);
  } finally {
    await page.close();
  }
}

let browser;
try { browser = await chromium.connectOverCDP(CDP, { timeout: 10000 }); }
catch { console.log(`  FAIL  nothing answers on ${CDP}: start Chrome with ~/.local/bin/chrome-mcp-wsl --start-only`); process.exit(1); }
const ctx = browser.contexts()[0];
for (const step of [checkShopee, checkFacebook]) {
  try { await step(ctx); } catch (e) { bad(`${step.name}: ${e.message.split('\n')[0]}`); }
}
// Don't close the browser: it's the user's Chrome. Exiting drops the CDP connection.
process.exit(fail);
