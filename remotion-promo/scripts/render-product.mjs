// Render the ProductPromo video for one product folder.
//
//   node scripts/render-product.mjs "<product folder>" [--rebuild] [--concurrency N]
//   node scripts/render-product.mjs --bundle-only [--rebuild]   (prebuild build/ only)
//
// Reads <product>/product.json (from the shopee-affiliate-product skill) and the
// optional ad copy in <product>/output/promo-copy.json, serves <product>/media over a
// local HTTP server, and renders <product>/output/promo.mp4 (1080x1920, H.264).
// The Remotion bundle is built once into build/ and reused until src/ changes,
// so several products can render in parallel from the same bundle.

import { bundle } from "@remotion/bundler";
import { ensureBrowser, renderMedia, selectComposition } from "@remotion/renderer";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const PROJECT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const BUILD = path.join(PROJECT, "build");
const COMPOSITION = "ProductPromo";

const args = process.argv.slice(2);
const productDir = path.resolve(args.find((a) => !a.startsWith("--")) || "");
const flag = (n) => args.includes(`--${n}`);
const opt = (n, d) => (args.includes(`--${n}`) ? args[args.indexOf(`--${n}`) + 1] : d);
const concurrency = Number(opt("concurrency", Math.max(1, Math.floor(os.cpus().length / 2))));

// ---------- props ----------
const vnd = (raw) => (raw == null || raw === "" || raw === "0" ? "" : `₫${Math.round(Number(raw) / 100000).toLocaleString("vi-VN")}`);
const compact = (n) => (n >= 1000 ? `${(n / 1000).toFixed(n >= 10000 ? 0 : 1).replace(".0", "")}k` : String(n));

function shortName(name) {
  let s = name.replace(/\[[^\]]*\]|\{[^}]*\}|\([^)]*\)/g, " ").replace(/[-–|/]+.*$/, "").replace(/\s+/g, " ").trim();
  if (!s) s = name;
  if (s.length > 40) s = s.slice(0, 40).replace(/\s+\S*$/, "");
  return s;
}

function buildProps(product, mediaUrl, copy) {
  const card = product.offer.batch_item_for_item_card_full;
  const media = fs.readdirSync(path.join(productDir, "media"));
  const has = (f) => media.includes(f);
  const images = media.filter((f) => /^image_\d+\.jpg$/.test(f)).sort().map(mediaUrl);

  // Variation images in the same order the grabber named them.
  const colorTier = (card.tier_variations || []).find((t) => (t.images || []).some(Boolean));
  const variations = [];
  (colorTier?.images || []).forEach((h, i) => {
    const f = media.find((m) => m.startsWith(`variation_${String(i + 1).padStart(2, "0")}_`));
    if (h && f) variations.push({ label: colorTier.options?.[i] ?? "", image: mediaUrl(f) });
  });
  const sizeTier = (card.tier_variations || []).find((t) => t !== colorTier && (t.options || []).length);

  const r = card.item_rating || {};
  const ratingCount = r.rating_count?.[0] || 0;
  const discountPct = card.raw_discount || 0;
  const base = {
    headline: shortName(card.name),
    // Neutral default; the agent's promo-copy.json normally replaces it. No "chính hãng" claim, no sales wording.
    tagline: "",
    sellingPoints: [],
    price: card.price_min !== card.price_max ? `${vnd(card.price_min)}+` : vnd(card.price),
    // Only show a crossed-out price when it is really higher than the current one.
    priceBefore: Number(card.price_before_discount) > Number(card.price_max || card.price) ? vnd(card.price_before_discount) : "",
    discount: discountPct ? `-${discountPct}%` : "",
    rating: r.rating_star ? r.rating_star.toFixed(1) : "",
    ratingCount: ratingCount ? `${compact(ratingCount)} đánh giá` : "",
    sold: card.historical_sold ? `${card.historical_sold_text || compact(card.historical_sold)} đã bán` : "",
    shop: card.shop_name || "",
    images,
    variations,
    sizes: sizeTier ? sizeTier.options.slice(0, 6).join(", ") : "",
    variantsTitle: "",
    // No call to buy and no affiliate link in the video (user's rule): the link goes in the first comment only.
    accent: "#ee4d2d",
  };
  if (!images.length && has("video_01_thumb.jpg")) base.images = [mediaUrl("video_01_thumb.jpg")];
  // Slides start at the second image: with fewer than 3 product images, use the variation images as slides too,
  // so the video still has a slide section (and room for the selling points).
  if (base.images.length < 3) base.images = [...base.images, ...variations.map((v) => v.image).slice(0, 4)];
  // Copy written by the agent overrides the generated text only (never media/links).
  const allowed = ["headline", "tagline", "sellingPoints", "accent", "sizes", "variantsTitle"];
  for (const k of allowed) if (copy[k] !== undefined && copy[k] !== "") base[k] = copy[k];
  base.sellingPoints = (base.sellingPoints || []).slice(0, 4);
  return base;
}

// ---------- bundle (built once, reused) ----------
function newestMtime(dir) {
  let t = 0;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    t = Math.max(t, e.isDirectory() ? newestMtime(p) : fs.statSync(p).mtimeMs);
  }
  return t;
}

async function getBundle() {
  const stamp = path.join(BUILD, "index.html");
  const srcTime = Math.max(newestMtime(path.join(PROJECT, "src")), newestMtime(path.join(PROJECT, "public")));
  if (!flag("rebuild") && fs.existsSync(stamp) && fs.statSync(stamp).mtimeMs >= srcTime) return BUILD;
  console.log("Bundling Remotion project (src changed or no build yet)...");
  const tmp = `${BUILD}.tmp-${process.pid}`;
  await bundle({ entryPoint: path.join(PROJECT, "src/index.ts"), outDir: tmp, publicDir: path.join(PROJECT, "public") });
  fs.rmSync(BUILD, { recursive: true, force: true });
  fs.renameSync(tmp, BUILD);
  return BUILD;
}

// ---------- media server ----------
function serveDir(dir) {
  const server = http.createServer((req, res) => {
    const name = decodeURIComponent(new URL(req.url, "http://x").pathname.slice(1));
    const file = path.join(dir, name);
    if (!file.startsWith(dir + path.sep) || !fs.existsSync(file)) return res.writeHead(404).end();
    const type = name.endsWith(".mp4") ? "video/mp4" : "image/jpeg";
    res.writeHead(200, { "Content-Type": type, "Access-Control-Allow-Origin": "*" });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise((resolve) => server.listen(0, "127.0.0.1", () => resolve(server)));
}

async function main() {
  if (flag("bundle-only")) {
    await ensureBrowser();
    await getBundle();
    return console.log(`Bundle ready: ${BUILD}`);
  }
  const productFile = path.join(productDir, "product.json");
  if (!fs.existsSync(productFile)) throw new Error(`No product.json in ${productDir}`);
  const product = JSON.parse(fs.readFileSync(productFile, "utf8"));
  const outDir = path.join(productDir, "output");
  fs.mkdirSync(outDir, { recursive: true });
  const copyFile = path.join(outDir, "promo-copy.json");
  const copy = fs.existsSync(copyFile) ? JSON.parse(fs.readFileSync(copyFile, "utf8")) : {};

  const server = await serveDir(path.join(productDir, "media"));
  const port = server.address().port;
  const mediaUrl = (f) => `http://127.0.0.1:${port}/${encodeURIComponent(f)}`;
  try {
    const inputProps = buildProps(product, mediaUrl, copy);
    // Save the props with portable relative paths for reference.
    const saved = JSON.parse(JSON.stringify(inputProps).replaceAll(`http://127.0.0.1:${port}/`, "media/"));
    fs.writeFileSync(path.join(outDir, "promo-props.json"), JSON.stringify(saved, null, 2));

    await ensureBrowser();
    const serveUrl = await getBundle();
    const composition = await selectComposition({ serveUrl, id: COMPOSITION, inputProps });
    const outputLocation = path.join(outDir, "promo.mp4");
    console.log(`Rendering ${composition.durationInFrames} frames (${(composition.durationInFrames / composition.fps).toFixed(1)}s) -> ${outputLocation}`);
    let last = -1;
    await renderMedia({
      composition,
      serveUrl,
      codec: "h264",
      outputLocation,
      inputProps,
      concurrency,
      onProgress: ({ progress }) => {
        const pct = Math.floor(progress * 10) * 10;
        if (pct !== last) { last = pct; console.log(`  ${pct}%`); }
      },
    });
    console.log(`Done: ${outputLocation}`);
  } finally {
    server.close();
  }
}

main().catch((e) => { console.error("ERROR:", e.message); process.exit(1); });
