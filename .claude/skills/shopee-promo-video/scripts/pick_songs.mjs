// Pick the music for one product at random from data/trending_songs.json and write <product>/output/music.json.
//
//   ~/.local/opt/node/bin/node .claude/skills/shopee-promo-video/scripts/pick_songs.mjs "data/<product folder>" [--count 3]
//
// Only Vietnamese songs tagged energy "fast" or "fun" are used (the user wants fast, fun Vietnamese trending songs).
// Songs used in the most recent products are skipped while enough others remain, so posts don't all share one song.
// The choice is random (crypto), made here rather than by the model, which tends to pick the same first song.
import fs from "node:fs";
import path from "node:path";
import { randomInt } from "node:crypto";

const args = process.argv.slice(2);
const countAt = args.indexOf("--count");
const count = countAt >= 0 ? Number(args.splice(countAt, 2)[1]) : 3;
const dir = args[0];
if (!dir || !fs.existsSync(path.join(dir, "product.json"))) { console.error("usage: pick_songs.mjs <product folder> [--count 3]"); process.exit(2); }

const dataDir = path.dirname(path.resolve(dir));
const listPath = path.join(dataDir, "trending_songs.json");
if (!fs.existsSync(listPath)) { console.error(`ERR ${listPath} missing: research it first (shopee-pipeline step 2.1)`); process.exit(1); }
const list = JSON.parse(fs.readFileSync(listPath, "utf8"));
const ageDays = (Date.now() - Date.parse(list.researched_on)) / 86400000;
if (!(ageDays <= 7)) console.error(`WARN trending_songs.json is ${Math.floor(ageDays)} days old: research it again soon`);

const norm = (t) => String(t || "").toLowerCase().normalize("NFC").replace(/\(.*?\)/g, " ").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
const pool = (list.songs || []).filter((s) => s.lang === "vi" && ["fast", "fun"].includes(s.energy));
if (pool.length < count) { console.error(`ERR only ${pool.length} fast/fun Vietnamese songs in trending_songs.json; research more`); process.exit(1); }

// Songs used recently: the lead song of the newest other products' music.json, plus what social_links.md says was used.
const RECENT = 4;
const others = fs.readdirSync(dataDir, { withFileTypes: true })
  .filter((d) => d.isDirectory() && path.resolve(dataDir, d.name) !== path.resolve(dir))
  .map((d) => path.join(dataDir, d.name, "output"))
  .filter((o) => fs.existsSync(path.join(o, "music.json")))
  .sort((a, b) => fs.statSync(path.join(b, "music.json")).mtimeMs - fs.statSync(path.join(a, "music.json")).mtimeMs)
  .slice(0, RECENT);
const recent = new Set();
for (const o of others) {
  try { recent.add(norm(JSON.parse(fs.readFileSync(path.join(o, "music.json"), "utf8")).songs?.[0]?.title)); } catch {}
  try { const m = fs.readFileSync(path.join(o, "social_links.md"), "utf8").match(/music: (.+?) —/); if (m) recent.add(norm(m[1])); } catch {}
}

const shuffle = (a) => { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = randomInt(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const fresh = shuffle(pool.filter((s) => !recent.has(norm(s.title))));
const used = shuffle(pool.filter((s) => recent.has(norm(s.title))));
const picks = [...fresh, ...used].slice(0, count);

const music = {
  mood: "sôi động, vui tươi",
  songs: picks.map((s) => ({ title: s.title, artist: s.artist, ...(s.version ? { version: s.version } : {}) })),
  queries: ["nhạc remix tiktok việt", "nhạc trend sôi động", "vinahouse remix"],
};
fs.mkdirSync(path.join(dir, "output"), { recursive: true });
fs.writeFileSync(path.join(dir, "output", "music.json"), JSON.stringify(music, null, 2) + "\n");
console.log(`ok music.json: ${picks.map((s) => `${s.title}${s.version ? ` (${s.version})` : ""} — ${s.artist}`).join(" | ")}`);
console.log(`   pool ${pool.length} fast/fun VN songs, skipped as recent: ${[...recent].filter(Boolean).join(", ") || "none"}`);
