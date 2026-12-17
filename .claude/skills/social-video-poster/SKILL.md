---
name: social-video-poster
description: Publish a product's promo video (output/promo.mp4 made by shopee-promo-video) to social media with its prepared caption, then add the prepared first comment with the Shopee affiliate link, and record the post and comment links in output/social_links.md. Facebook ({{FB_PAGE_NAME}} page, as a Reel) is set up and runs through the facebook_poster subagent. TikTok is not set up yet. Use when the user asks to post, upload, publish or share product videos to Facebook or TikTok ("đăng video lên facebook/tiktok", "post reel"), or to retry or finish a failed post.
---

# Social video poster

All paths here are relative to the project root (the folder that contains `.claude/`, `data/` and `remotion-promo/`). Run every command from there.

Posting is public and hard to undo. Follow these rules every time.

## Inputs (per product folder `data/<code>_<name>/output/`)

| File | Used for |
|---|---|
| `promo.mp4` | the video |
| `facebook_caption.md` / `facebook_comment.md` | Facebook caption / first comment |
| `cover.jpg` | the Reel's cover image. The poster agent picks the best image in `media/` and makes this file; if it already exists, it's used as is |
| `tiktok_caption.md` / `tiktok_comment.md` | TikTok (not set up yet) |
| `social_links.md` | **written by this skill**: one row per platform |

If the caption/comment files are missing, run the `shopee-promo-video` skill in captions-only mode first.

Ready-to-post check (from the project root):
```bash
for d in data/*/; do o="$d/output"; [ -f "$o/promo.mp4" ] || continue
  st=$(grep -q '^| facebook | posted |' "$o/social_links.md" 2>/dev/null && echo POSTED || echo TODO)
  echo "$st facebook  $d"; done
```

## Platforms

- **Facebook:** set up. Target: page **{{FB_PAGE_NAME}}** (`https://www.facebook.com/{{FB_PAGE_ID}}`), posted as a **Reel**.
  The posting is done by the `facebook_poster` subagent (`.claude/agents/facebook_poster.md`), which follows `facebook.md` in this skill folder.
- **TikTok:** not set up. The Chrome profile isn't logged in to TikTok. If asked, tell the user and ask them to log in to tiktok.com in that Chrome first.
  The TikTok flow still needs to be built. It should use the "Branded content" toggle, a link-free caption, and the link in the pinned comment.

## Steps

1. **Pick products:** use the ready-to-post check. Only post products the user asked for. Never re-post one that already shows `posted`.
2. **Confirm with the user** unless they already said so in this conversation for exactly these products. Name the page, the products, and say the posts will be public.
   If Telegram is set up (`node .claude/skills/shopee-pipeline/scripts/telegram.mjs check` prints `OK`), ask there with `telegram.mjs ask`
   as the `shopee-pipeline` skill's step 3 describes, and post only the `APPROVED` folders. Otherwise use AskUserQuestion.
   On the **first ever run, or after the flow changed**, post **one** product only. Let the user check it before doing the rest.
3. **Chrome:** `curl -s --max-time 3 http://127.0.0.1:9333/json/version` must answer. Only the "{{CHROME_PROFILE}}" Chrome on port 9333 is used.
4. **Launch `facebook_poster`:** use `subagent_type: "facebook_poster"`. That type loads only in sessions started after `.claude/agents/facebook_poster.md` was created.
   If it isn't available, use `general-purpose` and tell it to read and follow `.claude/agents/facebook_poster.md`.
   The video upload uses `scripts/set_video_file.mjs`; see `facebook.md` step 2.
   - Run **one agent at a time**, because they share the same browser session.
   - Give it the exact product folder paths, processed in order.
   - Tell it the confirmation is already done.
   - If the user named a cover image for a product, make it first with `scripts/make_cover.mjs "data/<product>" "<file in media/>"`
     (it replaces `output/cover.jpg`). Otherwise the agent chooses.
5. **Check its report:** read each `output/social_links.md` and open the post URL with the chrome MCP (`navigate_page` + `take_screenshot`) to confirm the reel and the comment are live.
6. **Report:** list each product with its post link, comment link and any problems.
   Remind the user that the Chrome profile may still be switched into the {{FB_PAGE_NAME}} page.

## social_links.md format

```markdown
| platform | status | post_url | comment_url | posted_at | notes |
|---|---|---|---|---|---|
| facebook | posted | https://www.facebook.com/reel/123… | https://www.facebook.com/reel/123…?comment_id=… | 2026-12-05T09:12:00+07:00 | {{FB_PAGE_NAME}} page |
```

`status` is one of:
- `posted`: reel and comment are both done
- `posted-no-comment`: reel posted, comment failed
- `failed`: nothing went live

Keep one row per platform, and replace the row on a retry.

## Hard rules

- Post **exactly** the text in the caption/comment files. Don't edit it in the browser. If it needs changing, change the file and tell the user.
- Never enter passwords or 2FA codes. If logged out or a checkpoint/CAPTCHA appears, stop and ask the user.
- Don't boost, promote, schedule, tag people or cross-post to Instagram, unless the user asks.
- Don't delete or edit existing posts without the user asking.
- If a step fails 2–3 times, stop and report. Don't retry by posting again, which could create a duplicate; check the page's Reels tab first.
