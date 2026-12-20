---
name: shopee-affiliate-product
description: Pick a random (or keyword-matched) product from the Shopee Affiliate Product Offer list (affiliate.shopee.vn), create its s.shopee.vn affiliate link, and save it to a folder named "data/<affiliate code>_<product name>" with metadata.md, product.json and a media/ folder of all product images, variation images and videos. Use when the user asks to grab, fetch, get or scrape a Shopee affiliate product or offer, get an affiliate link plus product details or media, or "lấy sản phẩm / lấy link affiliate Shopee", including several products at once or products matching a keyword.
---

# Shopee affiliate product grabber

All paths here are relative to the project root (the folder that contains `.claude/`, `data/` and `remotion-promo/`). Run every command from there.

Uses Playwright (`playwright-core`) attached over CDP to the user's already-running Chrome
("{{CHROME_PROFILE}}" profile copy, `http://127.0.0.1:9333`). It reuses the open affiliate tab and
calls the same APIs the site uses:

- `GET /api/v3/offer/product/list` returns the offers. `batch_item_for_item_card_full` holds name, price, images,
  `video_info_list`, `tier_variations`, rating, sold count and shop.
- `POST /api/v3/gql?q=productOfferLinks` (`batchGetProductOfferLink`) is the "Get Link" button. It returns `https://s.shopee.vn/<code>`.
- Media is downloaded straight from Shopee's CDN (`down-vn.img.susercontent.com`, `*.vod.susercontent.com`).

## Hard rules

- **Never open shopee.vn product pages or `affiliate.shopee.vn/offer/product_offer/<itemid>`.** Automated visits
  trigger a Shopee CAPTCHA (scene `crawler_item`). This is why the description and attributes are not collected.
  Ask the user before trying anything that visits product pages.
- Only use the "{{CHROME_PROFILE}}" Chrome on port 9333. Never launch another profile, and never close the user's browser.
- If a CAPTCHA or login page appears, stop and ask the user to solve it in that Chrome window. Never try to bypass it.

## Steps

1. Check Chrome is up: `curl -s --max-time 3 http://127.0.0.1:9333/json/version`.
   If it isn't, the `chrome` MCP launcher (`~/.local/bin/chrome-mcp-wsl`) starts it. Using any `mcp__chrome__*` tool once is enough.
2. Make sure `playwright-core` is installed in the project root:
   `ls node_modules/playwright-core || ~/.local/opt/node/bin/npm i playwright-core`
3. Run from the project root. Product folders go in `data/` under the project root (created if missing), whatever the current directory is:

   ```bash
   ~/.local/opt/node/bin/node .claude/skills/shopee-affiliate-product/scripts/grab_random_offer.mjs [options]
   ```

   | Option | Default | Meaning |
   |---|---|---|
   | `--keyword "<text>"` | saved keywords | only offers matching this keyword (replaces the saved keywords for this run) |
   | `--min-sold N` | saved `MIN_SOLD` | skip offers with fewer total sales (replaces the saved minimum for this run) |
   | `--no-filter` | off | ignore the saved filter. Only when the user asks for any product |
   | `--count N` | 1 | number of products to grab in one run |
   | `--pages N` | 5 | pick from a random page among the first N pages (20 offers each) |
   | `--out <dir>` | `<project root>/data` | where product folders are created. Don't change it unless the user asks |

   Products already saved (any folder in `data/` whose `product.json` has the same `item_id`) are skipped.

   **Saved product filter.** `setup/local.env` holds the user's filter, set during setup (`INSTALL.md` question 6):
   `PRODUCT_KEYWORDS` (comma-separated product types) and `MIN_SOLD` (minimum total sales). The script applies it on
   every run by itself: each fetch searches one saved keyword at random, and offers below `MIN_SOLD` are dropped.
   With a minimum set, it sorts the offer list by sales (the default sort lists mostly new offers with 0 sold), and
   keeps only offers whose name contains the keyword as a phrase (the sales sort also returns loose matches,
   e.g. a sleep mask "Đồ Bịt Mắt Ngủ" for "đồ ngủ").
   Don't pass `--no-filter` or a lower `--min-sold` on your own. The first output line shows the filter in use, and each
   product's `product.json` records it under `filter`. To change it for good:
   `bash setup/configure.sh --product-keywords "váy, áo len" --min-sold 200` (other saved values are kept).
   Run commands with the Bash tool (Git Bash). Use the Node at `~/.local/opt/node/bin/node`; it isn't on PATH.
4. Check the result: the folder name starts with the code from the link, `metadata.md` has no empty key fields,
   and `file media/*` shows JPEG/MP4.
5. Tell the user the product name, affiliate link, folder path and media count.

## Output

```
data/<code>_<product name, Windows-safe, ≤80 chars>/
  metadata.md    link, code, name, product URL, shop, price/discount, commission rates,
                 rating breakdown, sold, stock, variations, vouchers, media list
  product.json   raw offer JSON + link (for later reuse, e.g. by product-review-builder)
  media/         image_NN.jpg, variation_NN_<option>.jpg, video_NN.mp4, video_NN_thumb.jpg
```

## Errors

| Message | Fix |
|---|---|
| `BLOCKED: captcha <url>` (exit code 3) | Shopee's anti-bot challenge or "try again later" page, seen in the tab or as an API answer such as `error 90309999`. The script leaves the affiliate tab on it, in front. Ask the user to solve it in Chrome, then rerun. Don't rerun before that: retries make it worse |
| `BLOCKED: login <url>` (exit code 3) | Logged out. Ask the user to log in to affiliate.shopee.vn in that Chrome, then rerun |
| `No new offers found matching the filter …` | Nothing new passed the keywords and minimum sales. Tell the user. Don't loosen the filter without asking. They can rerun with a larger `--pages` or change the filter with `setup/configure.sh` |
| `Offer list API failed` / `Link API failed` | The session expired or the API changed. Inspect the open affiliate tab's network traffic with the `chrome` MCP (`list_network_requests`) and update the script |
| `connect ECONNREFUSED 127.0.0.1:9333` | Chrome isn't running with remote debugging. See step 1 |
