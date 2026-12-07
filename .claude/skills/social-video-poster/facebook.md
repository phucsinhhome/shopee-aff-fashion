# Facebook Reel posting procedure ({{FB_PAGE_NAME}} page)

All paths here are relative to the project root (the folder that contains `.claude/`, `data/` and `remotion-promo/`). Run every command from there.

Browser: the `chrome` MCP server (`mcp__chrome__*` tools). It drives the "{{CHROME_PROFILE}}" Chrome on port 9333, which is logged in to Facebook.
Load the tools in one ToolSearch call:
`select:mcp__chrome__list_pages,mcp__chrome__new_page,mcp__chrome__select_page,mcp__chrome__navigate_page,mcp__chrome__take_snapshot,mcp__chrome__take_screenshot,mcp__chrome__click,mcp__chrome__fill,mcp__chrome__type_text,mcp__chrome__press_key,mcp__chrome__upload_file,mcp__chrome__wait_for,mcp__chrome__evaluate_script,mcp__chrome__close_page`

Work in **one new tab** (`new_page`) and close it at the end. Never close the user's other tabs.
Prefer `take_snapshot`, which gives element uids, for finding elements, and `take_screenshot` to see the state.

## Per product

Inputs, from `<product>/output/`:
- `promo.mp4`
- `facebook_caption.md`
- `facebook_comment.md`

Read both text files first. Post their content **exactly**, trimmed of the trailing newline.

### 1. Act as the page

1. `navigate_page` to `https://www.facebook.com/{{FB_PAGE_ID}}`.
2. You're acting as the page when there is a **"Manage Page"** sidebar with "Creator Dashboard" and "Edit". This was the case on 2026-12-05.
   If the header shows "Switch now" / "Switch Profile" / "Use Page" instead, click it to switch into **{{FB_PAGE_NAME}}** and confirm the dialog.

### 2. Create the Reel

1. `navigate_page` to `https://www.facebook.com/{{FB_PAGE_ID}}/reels/`.
   The direct `/reels/create` URL can leave the tab unreadable, so avoid it.
   **Note the newest reel's id first** (first tile link `/reel/<id>/…`), so you can spot the new one later.
2. Click **Create reel**. A "Create reel" modal opens and shows "Loading...", then **"Add video or drag and drop"**.
3. **Upload with the skill's script, not `mcp__chrome__upload_file`.** The MCP resolves paths in WSL, Chrome is on Windows,
   and both path styles end in "Your file can't be uploaded: promo.mp4". Run:
   ```bash
   ~/.local/opt/node/bin/node .claude/skills/social-video-poster/scripts/set_video_file.mjs "data/<product>/output/promo.mp4"
   ```
   Run it from the project root. It turns the relative path into `C:\...`, finds the newest facebook.com tab, and sets the dialog's video file input. It should print `ok … promo.mp4 (… bytes)`.
4. The labels then go "Uploading video", then "Checking for copyrighted content", then **"Your reel is safe to publish!"**, which takes about 30 s.
   Use `wait_for` on that text, max 90 s per call. Foreground `sleep` is blocked.
5. Click **Next** (→ "Edit reel" with "Trim video"), then **Next** again (→ **"Reel settings"**, with "Save" and "Post"). That's exactly two Next clicks.
   "Post" stays disabled for a moment while the step loads.

### 3. Caption and settings

1. Click the textbox **"Describe your reel..."** and type the caption one line at a time with `type_text`.
   Press `press_key Shift+Enter` between lines, twice for a blank line. Emojis type fine.
2. End the hashtag line with a space, so a hashtag suggestion isn't inserted. Press `Escape` if a popup stays open.
3. Read the box back via `evaluate_script` (its `innerText`) and compare it with the file, ignoring whitespace differences.
   If it differs, select all, delete and retype. At most 2 retries, then stop.
4. **Leave all settings at their defaults.** As of 2026-12-05 the step shows:
   - "Public — Anyone on or off Facebook"
   - "Tag and collaborate"
   - "Add AI label" (off; keep it off, the video is motion graphics from product photos)
   - "Remixing and use of original audio"
   - "Share to groups"
   - "Share to story: Off"
   - "Boost reel" (off; keep it off)
   - "Scheduling options: Publish now"

   There's no Instagram cross-post or branded-content option here. If one appears, leave it unticked.
5. Take a screenshot of the final form, then click **Post** once. You'll see "Posting", then the alerts
   "Your Post is successfully shared with EVERYONE" and "Your reel is being processed…".

### 4. Find the Reel URL

1. The reel shows up in the Reels tab only **about 2 minutes** after posting.
   Reload `https://www.facebook.com/{{FB_PAGE_ID}}/reels/` every 30–60 s, using `wait_for` with a timeout between reloads.
2. Tile links look like `/reel/<id>/?s=fb_shorts_profile&stack_idx=0`. The new reel is the first tile with an id different from the one you noted, and 0 views.
   Open it: it shows the caption's first line plus "… See more", "View insights" and "Boost reel".
   Record `https://www.facebook.com/reel/<id>`. The "View insights" link holds a separate post/content id, which is worth noting.
3. If it isn't there after about 5 minutes, check notifications.
   **Don't post again.** Check notifications / Professional dashboard → Content if needed.

### 5. Add the first comment, as the page

1. On the reel's page the panel shows "No comments yet". The textbox must read **"Comment as {{FB_PAGE_NAME}}"**.
   If it shows a different name, use the **"Switch to a different profile or Page"** button next to it.
2. Type the content of `facebook_comment.md` into the comment box and press `Enter`.
   For a line break inside the comment, use `Shift+Enter`, because a plain `Enter` sends it.
3. Confirm the comment appears under the page name and that the link is intact.
   Facebook may turn the link into a preview card, which is fine.
   You'll see the alert "Your comment was submitted". The comment is an `article` labelled "Comment by {{FB_PAGE_NAME}} …".
4. Get the comment link: the comment's timestamp (e.g. "1m") links to `…/reel/<id>/?comment_id=…`.
   Read its `href` via `snapshot` or `evaluate_script`. If you can't get it, record the reel URL plus `(comment posted)` and explain in notes.

### 6. Record

Write or replace the `facebook` row in `<product>/output/social_links.md`, using the format in `SKILL.md`.
The time is local time, from `date -Iseconds`. Then go on to the next product.

## Failure handling

- **Logged out, checkpoint, "confirm it's you", CAPTCHA:** stop and report. Never enter credentials.
- **Upload rejected:** report the exact error text.
- **Any step fails 2–3 times:** stop, take a screenshot, and report what you saw.
- If you're not sure whether the Post click went through, **check the Reels tab before doing anything else**. A duplicate post is worse than a stopped run.
