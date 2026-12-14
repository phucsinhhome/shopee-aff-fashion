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
- `music.json` (optional): suggested trending `songs` (title, artist), plus `mood` and fallback `queries` (step 3.4)

Read the text files first. Post their content **exactly**, trimmed of the trailing newline.

### 1. Act as the page

1. `navigate_page` to `https://www.facebook.com/{{FB_PAGE_ID}}`.
2. You're acting as the page when there is a **"Manage Page"** sidebar with "Creator Dashboard" and "Edit". This was the case on 2026-12-05.
   If the header shows "Switch now" / "Switch Profile" / "Use Page" instead, click it to switch into **{{FB_PAGE_NAME}}** and confirm the dialog.

### 2. Create the Reel

1. `navigate_page` to `https://www.facebook.com/{{FB_PAGE_ID}}/reels/`.
   The direct `/reels/create` URL can leave the tab unreadable, so avoid it.
   **Note the newest reel's id first** (first tile link `/reel/<id>/…`), so you can spot the new one later.
   If the tab says "You haven't created any reels yet.", note "none".
2. Click **Create reel**. As of 2026-12-14 **no modal opens** and no file picker shows: the button only arms a hidden
   page-level file input whose `accept` starts with `video/`. (An older flow opened a "Create reel" modal with
   "Add video or drag and drop"; the script below handles both.) Don't keep clicking the button waiting for a modal.
3. **Upload with the skill's script, not `mcp__chrome__upload_file`.** The MCP resolves paths in WSL, Chrome is on Windows,
   and both path styles end in "Your file can't be uploaded: promo.mp4". Run:
   ```bash
   ~/.local/opt/node/bin/node .claude/skills/social-video-poster/scripts/set_video_file.mjs "data/<product>/output/promo.mp4" "{{FB_PAGE_ID}}/reels"
   ```
   Run it from the project root, **right after clicking Create reel in your own tab** (the user may have another tab on
   the same URL; the script takes the most recently active one). It turns the relative path into `C:\...`, finds the newest tab whose URL contains the
   second argument, and sets the video-only file input (the page's photo composer also has an input that accepts video;
   the script skips it). It prints `ok … input_accept="video/…"`. `files=[]` can be normal: Facebook swaps the input once
   it has read the file. Judge by the page, not by that list.
4. Setting the file opens a **full-page editor** at `https://www.facebook.com/reels/create` with two steps, **Edit › Settings**.
   The upload goes "Uploading 0%" → (sometimes) "Checking for copyrighted content" → **"Your reel is safe to publish!"**,
   which usually takes about 30 s. Use `wait_for` on the text "safe to publish" only, max 90 s per call (waiting on
   "copyright" matches the checking message itself). Foreground `sleep` is blocked.
   **If it stays on "Checking for copyrighted content"** (seen 2026-12-14: it never resolved for one of two reels): keep
   waiting up to **10 minutes** while you type the caption. After that, if "Post" is enabled, post once anyway and add
   `posted while copyright check pending` to the notes in `social_links.md`; that reel posted and played normally.
   If "Post" is disabled, stop and report.

### 3. Caption and settings

1. The caption box is on the **Edit** step (next to "People", "Location", "Feeling/activity", "Choose cover", "Audio",
   "Crop", "Closed captions", "Audio descriptions", "Text transcripts" and "Next"; the preview has "Replace media or drag
   and drop", the duration and an "Add music" timeline. Only "Audio" / "Add music" is used, in step 4; leave the rest alone). Click the textbox **"Describe your reel..."** and type the caption one line at a
   time with `type_text`. Press `press_key Shift+Enter` between lines, twice for a blank line. Emojis type fine.
2. End the hashtag line with a space, so a hashtag suggestion isn't inserted. Press `Escape` if a popup stays open.
3. Read the box back via `evaluate_script` (its `innerText`) and compare it with the file, ignoring whitespace differences.
   If it differs, select all, delete and retype. At most 2 retries, then stop.
4. **Add music** with Facebook's "Add music", from `music.json` (still on the Edit step). The video is silent on purpose;
   never upload an audio file.
   1. Click **"Audio"** on the Edit step. The left column becomes: `Back`, title "Audio", a textbox **"Search for audio"**,
      tabs **"For you"** and **"New releases"**, a track list and a **"Done"** button. The list first shows "Loading..."
      placeholders; the search box appears after a few seconds.
   2. Each track row is one button labelled `"<title> <artist> · <N> reels · <duration> [Royalty-free] Play or pause …"`;
      the inner `Play or pause …` button only previews. The library has **both commercial hits and royalty-free tracks**
      (2026-12-14: "Golden" by HUNTR/X was found and used). Typing in the search box updates the list, but results can
      take **up to ~12 s**, with an empty list meanwhile (no submit button, no "no results" message). After typing,
      `wait_for` the text `reels ·` (timeout 15 s) before judging a search; never conclude "not found" from an empty list.
   3. For each song in `music.json`'s `songs`, in order: clear the box, type `<title> <artist>`, and take the first row
      whose label contains **both** the title and the artist (ignore case and accents; the artist may be one of several
      listed, e.g. "Golden HUNTR/X, EJAE, AUDREY NUNA, …"). Prefer the original over covers, remixes and other-language
      versions. If none matches, try the next song.
   4. No song found: search `queries` in order and take the first row that fits `mood`.
      Without `music.json`, search `nhạc trend` and take the top row.
   5. Click the **row** (not its play button), then **Done**. The timeline's "Add music" becomes an audio strip with the
      title and artist, `Change volume`, `Change audio` (start-point slider) and `Delete audio`. Keep the default start
      point and volume. Check the caption is unchanged (screenshot).
   6. **Music never blocks the post.** If the panel doesn't open or adding fails twice, click `Back`/`Escape`, check the
      caption, and go on without music. Note `no music: <reason>`.
5. Click **Next** once → the **Settings** step. "Post" stays disabled for a moment while the step loads.
6. **Leave all settings at their defaults.** As of 2026-12-14 the step shows:
   - "Share", "Post audience Public"
   - "Add AI label" (off; keep it off, the video is motion graphics from product photos)
   - "Add product", "Add to playlist"
   - "Share to story Off"
   - "Boost post" switch (off; keep it off)
   - "Remixing and use of original audio"

   There's no Instagram cross-post or branded-content option here. If one appears, leave it unticked.
7. The buttons are "Save as draft" (icon only), "Schedule" and "Post". Take a screenshot of the final form, then click **Post** once.
   The tab goes back to `/{{FB_PAGE_ID}}/reels/` with the alerts "Your Post is successfully shared with EVERYONE" and
   "Your post is being processed. We'll let you know when it's ready to view."

### 4. Find the Reel URL

1. The reel shows up in the Reels tab **1–2 minutes** after posting.
   Reload `https://www.facebook.com/{{FB_PAGE_ID}}/reels/` every 30–60 s, using `wait_for` with a timeout between reloads.
2. Tile links look like `/reel/<id>/?s=fb_shorts_profile&stack_idx=0`. The new reel is the first tile with an id different from the one you noted, and 0 views.
   Open it. The reel viewer also loads the next, unrelated reel in the snapshot: use the right-hand panel, which holds
   "View insights" and the "Comment as {{FB_PAGE_NAME}}" box. It shows the caption's first line plus "… See more", "View insights" and "Boost reel".
   Record `https://www.facebook.com/reel/<id>`. The "View insights" link holds a separate post/content id, which is worth noting.
3. If it isn't there after about 5 minutes, check notifications.
   **Don't post again.** Check notifications / Professional dashboard → Content if needed.

### 5. Add the first comment, as the page

1. On the reel's page the comment panel may not open by itself (2026-12-14: only the player showed). Then click the
   reel's own **"Comment"** button (the first one, under our caption; the next, unrelated reel's buttons are also in
   the snapshot). The panel shows "No comments yet". The textbox must read **"Comment as {{FB_PAGE_NAME}}"**.
   If it shows a different name, use the **"Switch to a different profile or Page"** button next to it.
2. Type the content of `facebook_comment.md` into the comment box and press `Enter`.
   For a line break inside the comment, use `Shift+Enter`, because a plain `Enter` sends it.
3. Confirm the comment appears under the page name and that the link is intact.
   Facebook may turn the link into a preview card, which is fine.
   Use `wait_for` on the alert **"Your comment was submitted"**. The comment is an `article` whose aria-label is
   "Comment by {{FB_PAGE_NAME}} …"; that is not page text, so `wait_for` on it times out. Check it in a snapshot instead.
4. Get the comment link: the comment's timestamp (e.g. "1m") links to `…/reel/<id>/?comment_id=…`.
   Read its `href` via `snapshot` or `evaluate_script`. If you can't get it, record the reel URL plus `(comment posted)` and explain in notes.

### 6. Record

Write or replace the `facebook` row in `<product>/output/social_links.md`, using the format in `SKILL.md`.
In `notes`, add the music: `music: <title> — <artist> (suggested song)`, `music: <title> — <artist> (fallback "<query>")`,
or `no music: <reason>`. If Facebook shows a copyright notice (audio muted, Reel blocked or limited), quote it in the notes
and in your report. Don't repost or edit the Reel because of it.
The time is local time, from `date -Iseconds`. Then go on to the next product.

## Failure handling

- **Logged out, checkpoint, "confirm it's you", CAPTCHA:** stop and report. Never enter credentials.
- **Upload rejected:** report the exact error text.
- **Any step fails 2–3 times:** stop, take a screenshot, and report what you saw.
- If you're not sure whether the Post click went through, **check the Reels tab before doing anything else**. A duplicate post is worse than a stopped run.
