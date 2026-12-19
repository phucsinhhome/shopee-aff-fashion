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

## Tone (both platforms)

The page shares outfits it likes, like a friend recommending something, not a shop selling.
- **No price anywhere**: no price, old price, discount %, "sale", "giảm giá", "deal", "voucher" or "₫/đ/k" amounts.
- **No selling or buying push**: no "mua ngay", "chốt đơn", "đặt hàng", "link mua", "săn ngay", "inbox", "order".
  A soft pointer is fine: "Link mình để ở bình luận nha 👇".
- **Don't talk about the affiliate deal** in the text: no "hoa hồng", "tiếp thị liên kết", "affiliate" sentences.
  The only disclosure is one hashtag at the end of each caption (see the policy rules).

## Think like a marketer (do this before writing)

You are an experienced social media marketer for a Vietnamese fashion page. People scroll Reels fast and skip anything
that looks like an ad; they stop for a moment they recognise, a cute detail, or an outfit idea. Before writing, decide:

1. **Who and when:** the viewer (usually women 18–30) and the moment the product fits: tối về nhà, ngủ nướng cuối tuần,
   đi cafe, đi học, hẹn hò, đi làm, Tết, mùa lạnh… Pick one moment per product from what the photos show.
2. **One angle**, and say it in the first line (≤ 60 characters, it's all that shows before "See more"). Rotate between:
   - POV / relatable moment: "POV: 10h tối, tắm xong, mặc bộ này là thấy đời đẹp hẳn 🫶"
   - Question to self: "Có ai mặc đồ ngủ mà cũng muốn chụp hình như mình không 🙋‍♀️"
   - Detail zoom: "Cái cổ sen viền ren này là lý do mình dừng lại 🥹"
   - Outfit idea / occasion: "Mặc nhà xinh, chạy ra mở cửa nhận hàng cũng không ngại 😆"
   - Mini contrast: "Đồ ngủ nhưng nhìn như đồ đi chơi ✨"
   **Don't repeat recent openers.** Read the first line of the 3 newest `data/*/output/facebook_caption.md` (by file
   time) and use a different angle and different first words. Today's posts all opened with "…chỉ muốn…" / "mặc ở nhà
   mà vẫn xinh": don't reuse those.
3. **Feeling first, then proof:** one line of how it feels (mềm, mát, thoải mái, tự tin), then 2–3 concrete details the
   photos really show (cổ, túi, chất vải, màu), then social proof from real data (rating, sold).
4. **Talk like a friend, not a shop:** short lines, natural Gen Z words in moderation (xỉu, cưng, mê, chân ái, xịn),
   emojis as rhythm. No ad words (sản phẩm, chất lượng cao, giá tốt, ưu đãi).
5. **Give people a reason to reply:** end the comment with one easy, genuine question about the product, e.g.
   "Mấy bà thấy màu kem hay hồng xinh hơn? 👀". That's a real conversation starter. Never "comment 'có' để nhận link"
   or "tag bạn bè" (engagement bait, see the policy rules).
6. **The video copy follows the same angle:** the headline and tagline in `promo-copy.json` carry the hook, and the
   selling points are benefits people feel ("Mặc cả đêm không bí") rather than specs ("Chất đũi").

## Facebook

**Caption** (about 250–500 characters):
1. A hook line with 1–2 emojis, about the look or the moment (ở nhà, đi chơi, đi làm…), not about the deal.
2. 2–4 short lines, each starting with an emoji (✨ 👗 📏 🎨 …): what's nice about it. Only facts from the data or images.
3. A soft pointer: "Link mình để ở bình luận nha 👇".
4. 3–5 hashtags on the last line: product type, style, and `#tiepthilienket`. Lowercase, no accents, no spaces.

**Comment** (2–4 short lines, posted by the page): friendly, informal, chatty, 3–5 emojis, like recommending it to a friend.
- Speak as the page ("mình", "mấy bà", "mọi người"). Share **why it's worth a look**, grounded in real data:
  what the images show, and what buyers say, e.g. "đánh giá 4.9⭐ từ 22 người mua" or "hơn 100 người mua rồi". Use the
  real rating and sold count from `metadata.md`, and skip them when they're empty or 0.
- **Never pose as a customer or claim the page used the product**: no "mình mua về mặc thử", "mình dùng 2 tuần rồi",
  "chất vải mình sờ thấy…". Nobody here has worn it, so a first-hand review would be a fake testimonial.
  Say what the photos show and what buyers rate instead.
- No price, no "mua đi", no pressure. End with the link on its own line, e.g. `Ai cần thì xem ở đây nè 👉 https://s.shopee.vn/XXXX`.
- Example: `Bộ này mặc ở nhà mà vẫn xinh xỉu luôn 🥹🐧 Áo ba lỗ chim cánh cụt + quần caro nhìn mát rượi, hợp mấy hôm nóng nực ☀️`
  `22 người mua chấm 4.9⭐ nên mình thấy đáng để mọi người tham khảo nè 💕`
  `Ai thích thì xem ở đây nha 👉 https://s.shopee.vn/XXXX`

## TikTok

**Caption** (≤ 300 characters including hashtags):
1. A punchy first line, since only the first line shows before "more". 1–2 emojis.
2. 1–2 lines about the look. No price.
3. Soft pointer: "Link ở bình luận ghim nha 📌".
4. 4–6 hashtags: product type, style, `#xuhuong` or `#fyp` at most once, and `#quangcao` as the disclosure.
5. **No URL in the caption.** TikTok strips or suppresses external links in captions.

**Comment** (1–3 lines): same style as the Facebook comment, shorter, ending with the link.
Tell the user that TikTok may hide or limit comments with external links on some accounts.
If that happens, the fallback is putting the link in the bio or the TikTok Shop affiliate program.

## Policy rules (both platforms, and Vietnam advertising law)

- **Disclosure:** one hashtag at the end of each caption: `#tiepthilienket` (Facebook) / `#quangcao` (TikTok). Vietnam's
  advertising rules and both platforms' branded-content policies expect paid recommendations to be marked, so don't drop it.
  Comments carry no disclosure text. When posting on TikTok, also remind the user to turn on the "Branded content / Nội dung thương hiệu" toggle.
- **No false or unprovable claims.** Don't use superlatives like "rẻ nhất", "tốt nhất", "số 1", "duy nhất" (Vietnam's advertising law bans unprovable superlatives).
  Don't use fake urgency ("chỉ còn 2 tiếng!", "sắp hết hàng") unless the data shows it.
  Don't invent material, origin, certification or "chính hãng" unless the data says Mall/official or a shop banner shows it.
- **Real numbers only:** rating and sold count exactly as in `metadata.md`. Skip them if empty or 0. Never a price.
- **No engagement bait**, which Facebook demotes and TikTok bans: no "like nếu…", "share để nhận…", "tag 3 người bạn", "comment 'có' để…".
- **Lingerie, sleepwear, swimwear:** describe the product neutrally (chất liệu, form, size, màu).
  No sexualised wording ("gợi cảm", "sexy", "quyến rũ", "nóng bỏng"), no body-shaming, no comments about bodies.
  Both platforms limit sexually suggestive content, and TikTok restricts it heavily.
- **Body and size wording:** "có bigsize", "size đến 75kg" is fine. No "che khuyết điểm cho người béo" style shaming. No weight-loss or health claims.
- **Brands and IP:** a brand name may appear only as a factual product description, e.g. "áo in hình máy xúc Komatsu PC-4000". Don't imply the brand endorses or sells it,
  and don't use the brand as a hashtag if the product isn't official merchandise.
- **Emojis:** 3–8 per caption and 3–5 per comment, relevant, not one on every word. Hashtags must match the product. No unrelated trending tags.
- No personal data, no prices in other currencies, no medical claims, no promises about delivery times the data doesn't show.

## Self-check before saving

- Each comment file contains the exact affiliate link. Neither caption file contains `http`.
- Each caption ends with its disclosure hashtag (`#tiepthilienket` / `#quangcao`). Comments don't mention affiliate or commission.
- No price, no buying push, no first-hand "mình mua/mặc/dùng" claims (see Tone and the comment rules).
- Hashtag count: Facebook 3–5, TikTok 4–6. TikTok caption ≤ 300 characters.
- None of the banned words from the rules above appear: rẻ nhất, tốt nhất, số 1, duy nhất, gợi cảm, sexy, quyến rũ, like nếu, share để, tag.
