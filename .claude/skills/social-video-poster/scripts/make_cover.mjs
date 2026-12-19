// Turn one product image into a 9:16 Reel cover: the whole image, full width, over a blurred copy of itself.
// (Product images are square; uploading one directly would leave the cropping to Facebook.)
//
// Usage (from the project root):
//   ~/.local/opt/node/bin/node .claude/skills/social-video-poster/scripts/make_cover.mjs "data/<product>" "<file name in media/>"
// Writes data/<product>/output/cover.jpg (1080x1920) and prints "ok ...".
// Uses the headless Chrome that Remotion already downloaded; never the user's Chrome.

import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../..");
const [product, image] = process.argv.slice(2);
if (!product || !image) { console.error('usage: make_cover.mjs "data/<product>" "<image file in media/>"'); process.exit(2); }

let browser;
try {
  const src = path.join(path.resolve(product), "media", path.basename(image));
  if (!/\.(jpe?g|png)$/i.test(src) || !fs.existsSync(src)) throw new Error(`not a jpg/png in media/: ${image}`);

  const { ensureBrowser } = createRequire(path.join(ROOT, "remotion-promo/package.json"))("@remotion/renderer");
  const { chromium } = createRequire(path.join(ROOT, "package.json"))("playwright-core");
  process.chdir(path.join(ROOT, "remotion-promo")); // Remotion looks for its browser under the current project
  const { path: executablePath } = await ensureBrowser();

  const mime = /\.png$/i.test(src) ? "image/png" : "image/jpeg";
  const url = `data:${mime};base64,${fs.readFileSync(src).toString("base64")}`;
  browser = await chromium.launch({ executablePath });
  const page = await browser.newPage({ viewport: { width: 1080, height: 1920 } });
  await page.setContent(`<style>
      body { margin: 0; width: 1080px; height: 1920px; overflow: hidden; position: relative; background: #fff }
      img { position: absolute; inset: 0; width: 100%; height: 100% }
      .bg { object-fit: cover; filter: blur(40px) brightness(.85); transform: scale(1.15) }
      .fg { object-fit: contain }
    </style><img class="bg" src="${url}"><img class="fg" src="${url}">`);
  await page.evaluate(() => Promise.all([...document.images].map((i) => i.decode())));

  const out = path.join(path.dirname(path.dirname(src)), "output", "cover.jpg");
  await page.screenshot({ path: out, type: "jpeg", quality: 92 });
  console.log(`ok image="${path.basename(src)}" cover="${path.relative(ROOT, out)}"`);
} catch (err) {
  console.error("ERR", err.message);
  process.exitCode = 1;
} finally {
  await browser?.close();
}
