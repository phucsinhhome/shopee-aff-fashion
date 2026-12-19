---
name: shopee-promo-video
description: Make a 9:16 promo/ad video (Remotion, animated image transitions) for Shopee affiliate product folders created by the shopee-affiliate-product skill. Writes Vietnamese ad copy from the product's metadata and images, renders <product folder>/output/promo.mp4 with the shared remotion-promo project, checks frames, and writes policy-safe Facebook and TikTok captions plus a first comment with the affiliate link (facebook_caption.md, facebook_comment.md, tiktok_caption.md, tiktok_comment.md). Use when the user asks to make, render, create or redo a promo video, ad video, reel or TikTok-style video, or social captions, posts, comments or hashtags for one, several or all product folders ("làm video quảng cáo", "viết caption", "caption facebook/tiktok"), or to re-render after changing the ad copy.
---

# Shopee product promo video

All paths here are relative to the project root (the folder that contains `.claude/`, `data/` and `remotion-promo/`). Run every command from there.

Uses the reusable Remotion project at `remotion-promo/`.
Read its `README.md` for the scenes and props. **Never scaffold a new Remotion project per product.**
The project is bundled once into `remotion-promo/build/`, and each render only passes props and serves that product's `media/`.

Node: always `PATH=$HOME/.local/opt/node/bin:$PATH`. The Windows `npx` on PATH breaks on WSL paths.

## 1. Pick the product folders

Product folders are `data/<code>_<name>/` (under the project root) that contain `product.json`.

```bash
for d in data/*/; do [ -f "$d/product.json" ] && { [ -f "$d/output/promo.mp4" ] && echo "DONE  $d" || echo "TODO  $d"; }; done
```

Default: the TODO folders. Redo DONE folders only when the user asks.

**Captions only** (the user asks just for captions/comments, or the video exists but the 4 social files don't):
skip section 2 and per-product steps 2–4. Do per-product step 1 (read the data), step 5 and step 6 yourself. It's text only, so no subagents are needed.
Check for missing files with `ls "<folder>"/output/{facebook,tiktok}_{caption,comment}.md`.

## 2. Prepare once (main session, before any render)

```bash
ls remotion-promo/node_modules/remotion >/dev/null || PATH=$HOME/.local/opt/node/bin:$PATH npm --prefix remotion-promo i
PATH=$HOME/.local/opt/node/bin:$PATH node remotion-promo/scripts/render-product.mjs --bundle-only
```

This reuses `build/` if `src/` hasn't changed. It must run **before** starting parallel renders, so two renders never rebuild at the same time.
If Chrome fails with `libnss3.so`/`libnspr4.so` missing, ask the user to run
`sudo apt-get install -y libnss3 libnspr4` in a separate WSL terminal. The `!` prompt can't ask for a sudo password.

## 3. Process each product

- **One product:** do it yourself.
- **Several products:** use **at most 2 parallel subagents** (general-purpose, `run_in_background: true`) and split the folders between them.
  Give each the full folder paths and the per-product steps below, word for word, including the rules.
  Each agent uses its own frame folder: `<scratchpad>/promo-<agent letter>/`.

### Per-product steps

1. Read `metadata.md`, and `product.json` if needed. Look at 2–3 images in `media/` with Read to see the product.
2. Write `<product>/output/promo-copy.json` (create `output/` if needed):
   ```json
   {
     "headline": "≤ 32 chars, clean product title, no brackets or keyword stuffing",
     "tagline": "≤ 45 chars, one concrete hook",
     "sellingPoints": ["≤ 26 chars each", "2–4 items, one per image slide, in image order"],
     "variantsTitle": "≤ 22 chars, colour-grid heading, e.g. '4 màu dễ phối'",
     "accent": "optional hex colour that suits the product (default #ee4d2d)",
     "sizes": "optional, ≤ 50 chars, overrides the size line"
   }
   ```
   Rules:
   - Write natural Vietnamese, specific to what the data and images show.
   - Don't invent facts: no made-up material, certification or "chính hãng" claim unless the data or a banner image says so.
   - No emoji, because the font can't render them.
   - No call to buy, no link, no price and no discount in the video ("mua ngay", "chốt đơn", "link ở…", "giảm 20%", "chỉ 99k"):
     the template shows none, and the copy must not add them. The video ends on the product photo, its name and the rating/sold line.
     The affiliate link only goes in the first comment.
   - Slides use images 2–9 in order (`image_02.jpg`…). Selling point *i* appears over image *i+1*, so match each point to its image.
     A product with only 3 images gets only 2 slides, so give 2 points.
3. Render. Never pass `--rebuild` while another render may be running, and don't edit `remotion-promo/`.
   ```bash
   PATH=$HOME/.local/opt/node/bin:$PATH node remotion-promo/scripts/render-product.mjs "data/<product folder>"
   ```
   Use a Bash timeout of 600000. A render takes about 30 s and writes `output/promo.mp4` and `output/promo-props.json`.
4. Check frames at about 2 s, 4 s, the middle, and 1.5 s before the end. The duration is in the render log.
   ```bash
   PATH=$HOME/.local/opt/node/bin:$PATH remotion-promo/node_modules/.bin/remotion ffmpeg -loglevel error -y -ss <sec> -i "data/<product folder>/output/promo.mp4" -frames:v 1 -vf scale=360:-1 <frames dir>/<name>.png
   ```
   (view the PNGs with Read; the bundled ffmpeg has no `hstack`, so view frames one by one).
   Check that no text is cut off or overflowing, the images loaded, the rating/sold numbers are right, and no price,
   discount, buy button or link appears anywhere.
   If text overflows, shorten `promo-copy.json` and render again, at most 2 retries.
5. Write the social posts by following `.claude/skills/shopee-promo-video/social-posts.md`. Read it fully; it has the policy rules.
   The output is `output/facebook_caption.md`, `facebook_comment.md`, `tiktok_caption.md` and `tiktok_comment.md`. Then run:
   ```bash
   bash .claude/skills/shopee-promo-video/check_social.sh "data/<product folder>"
   ```
   Fix every FAIL and run it again until all 4 files show `ok`.
6. Suggest music in `output/music.json`. The video itself stays silent: the poster searches these songs with Facebook's
   "Add music" when it posts, so never put audio files into the render.
   ```json
   {
     "mood": "short Vietnamese mood, e.g. 'tươi vui, năng động'",
     "songs": [
       { "title": "exact song title", "artist": "exact artist name" }
     ],
     "queries": ["1–4 fallback search terms, e.g. 'nhạc trend', 'lofi chill'"]
   }
   ```
   Rules:
   - `songs`: 2–4 songs that are **trending in Vietnam right now** (TikTok/Reels Vietnam, Zing MP3, Spotify Vietnam
     charts) and fit the product and its audience: bright, upbeat songs for young casual wear; soft, chill or acoustic
     songs for elegant dresses, sleepwear, gifts for mom, autumn-winter sets and care products. Best first. Use exact
     titles and artists as they appear on the platforms. Prefer Vietnamese hits; global hits only if they are on the Vietnam charts.
   - **Pick from `data/trending_songs.json`**, the list the orchestrator researched for this run (see the
     `shopee-pipeline` skill, step 2.1). Don't pick songs from memory: what was trending at your training time is stale.
     If the file is missing or its `researched_on` is more than 7 days old, research it yourself the same way and write the file.
   - Facebook's "Add music" has commercial hits (e.g. "Golden" by HUNTR/X was found on 2026-12-14) and royalty-free
     tracks. Not every song is licensed there, so make the last song a popular royalty-free track as a backup, and keep
     `queries` useful as the final fallback.
   - Vary the songs across products in a run when several fit.
   Run `check_social.sh` again: it also checks `music.json`.

## 4. Report

For each product: the folder, headline/tagline, video length and size, the TikTok caption's first line, and any problems.
Remind the user once:
- Turn on TikTok's "Branded content" toggle when posting.
- TikTok may hide comments that contain external links on some accounts.
If an agent reports a template bug, such as wrong data shown in every video, fix it in the main session:
- `scripts/render-product.mjs` (props): no rebuild needed.
- `src/` (layout): run `--bundle-only` first.
Then re-render the affected products.

## Don't

- Open shopee.vn pages or a browser. Everything needed is in the product folder.
- Copy media into `remotion-promo/public/`. Rendering serves each product's `media/` over a temporary local HTTP server.
- Change `affiliate link`, prices or images through `promo-copy.json`. Only the text keys listed above are used.
