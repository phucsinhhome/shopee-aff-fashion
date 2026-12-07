# Social posts: Facebook and TikTok caption + comment

Write 4 files in `<product>/output/`, in Vietnamese:

| File | Purpose |
|---|---|
| `facebook_caption.md` | post text for the Facebook Reel/post that carries `promo.mp4` |
| `facebook_comment.md` | first comment, posted by the page, with the affiliate link |
| `tiktok_caption.md` | TikTok video caption |
| `tiktok_comment.md` | first comment (pinned) with the affiliate link |

Each file holds **only the text to paste**, ready to copy as-is: no heading, no notes, no front matter, no markdown formatting
(`**`, `#` headings and `-` lists show up as literal characters on both platforms). Line breaks are fine.

Sources: `metadata.md`, `output/promo-copy.json`, and what the images show.
The affiliate link is the `Affiliate link` row in `metadata.md` (`https://s.shopee.vn/<code>`). Copy it exactly.

## Facebook

**Caption** (about 300–600 characters):
1. A hook line with 1–2 emojis.
2. 3–5 short benefit lines, each starting with an emoji (✨ 👗 📏 🎨 🚚 …). Only facts from the data or images.
3. A price line: current price, plus the old price and % only if there is a discount. Then "(giá tại thời điểm đăng, có thể thay đổi)".
4. A CTA that points to the comment: "Link mua ở bình luận đầu tiên 👇".
5. Disclosure line: "Bài viết có link tiếp thị liên kết (affiliate)."
6. 3–5 hashtags on the last line: product type, style, `#shopee`, `#tiepthilienket`. Lowercase, no accents, no spaces.

**Comment** (1–3 lines): a short line + the link + a short disclosure, e.g.
`🛒 Link mua: https://s.shopee.vn/XXXX`, then `(link tiếp thị liên kết, mình nhận hoa hồng nhỏ nếu bạn mua qua link này)`.

## TikTok

**Caption** (≤ 300 characters including hashtags):
1. A punchy first line, since only the first line shows before "more". 1–2 emojis.
2. 1–2 lines with key facts and the price.
3. CTA: "Link sản phẩm ở bình luận ghim 📌".
4. 4–6 hashtags: product type, style, `#shopee`, `#xuhuong` or `#fyp` at most once, and `#quangcao` as the disclosure.
5. **No URL in the caption.** TikTok strips or suppresses external links in captions.

**Comment** (1–2 lines): short line + link, e.g. `📌 Link mua Shopee: https://s.shopee.vn/XXXX (link affiliate)`.
Tell the user that TikTok may hide or limit comments with external links on some accounts.
If that happens, the fallback is putting the link in the bio or the TikTok Shop affiliate program.

## Policy rules (both platforms, and Vietnam advertising law)

- **Disclose the affiliate relationship** in every caption and every comment: `#tiepthilienket` / `#quangcao` / "(link affiliate)".
  When posting on TikTok, also remind the user to turn on the "Branded content / Nội dung thương hiệu" toggle.
- **No false or unprovable claims.** Don't use superlatives like "rẻ nhất", "tốt nhất", "số 1", "duy nhất" (Vietnam's advertising law bans unprovable superlatives).
  Don't use fake urgency ("chỉ còn 2 tiếng!", "sắp hết hàng") unless the data shows it.
  Don't invent material, origin, certification or "chính hãng" unless the data says Mall/official or a shop banner shows it.
- **Real numbers only:** price, discount, rating and sold count exactly as in `metadata.md`. Skip rating/sold if empty or 0.
- **No engagement bait**, which Facebook demotes and TikTok bans: no "like nếu…", "share để nhận…", "tag 3 người bạn", "comment 'có' để…".
- **Lingerie, sleepwear, swimwear:** describe the product neutrally (chất liệu, form, size, màu).
  No sexualised wording ("gợi cảm", "sexy", "quyến rũ", "nóng bỏng"), no body-shaming, no comments about bodies.
  Both platforms limit sexually suggestive content, and TikTok restricts it heavily.
- **Body and size wording:** "có bigsize", "size đến 75kg" is fine. No "che khuyết điểm cho người béo" style shaming. No weight-loss or health claims.
- **Brands and IP:** a brand name may appear only as a factual product description, e.g. "áo in hình máy xúc Komatsu PC-4000". Don't imply the brand endorses or sells it,
  and don't use the brand as a hashtag if the product isn't official merchandise.
- **Emojis:** 3–8 per caption, relevant, not one on every word. Hashtags must match the product. No unrelated trending tags.
- No personal data, no prices in other currencies, no medical claims, no promises about delivery times the data doesn't show.

## Self-check before saving

- Each comment file contains the exact affiliate link. Neither caption file contains `http`.
- Each of the 4 files includes a disclosure (`#tiepthilienket`, `#quangcao`, "affiliate" or "tiếp thị liên kết").
- Hashtag count: Facebook 3–5, TikTok 4–6. TikTok caption ≤ 300 characters.
- None of the banned words from the rules above appear: rẻ nhất, tốt nhất, số 1, duy nhất, gợi cảm, sexy, quyến rũ, like nếu, share để, tag.
