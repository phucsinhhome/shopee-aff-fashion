# Facebook Reel posting procedure ({{FB_PAGE_NAME}} page)

All paths here are relative to the project root (the folder that contains `.claude/`, `data/` and `remotion-promo/`). Run every command from there.

Browser: the `chrome` MCP server (`mcp__chrome__*` tools). It drives the "{{CHROME_PROFILE}}" Chrome on port 9333, which is logged in to Facebook.
Load the tools in one ToolSearch call:
`select:mcp__chrome__list_pages,mcp__chrome__new_page,mcp__chrome__select_page,mcp__chrome__navigate_page,mcp__chrome__take_snapshot,mcp__chrome__take_screenshot,mcp__chrome__click,mcp__chrome__fill,mcp__chrome__type_text,mcp__chrome__press_key,mcp__chrome__upload_file,mcp__chrome__wait_for,mcp__chrome__evaluate_script,mcp__chrome__close_page`

Work in **one new tab** (`new_page`) and close it at the end (step 7), also when you stop early. Never close the user's other tabs.
**Mark that tab right after opening it**: `evaluate_script` with `() => { window.name = "shopee-poster"; return window.name; }`.
The upload script uses only the marked tab, because the user may have their own tab on the same URL (e.g. the page's
Reels list). The mark survives `navigate_page` and Facebook's own page changes within facebook.com.
Prefer `take_snapshot`, which gives element uids, for finding elements, and `take_screenshot` to see the state.

## Per product

Inputs, from `<product>/output/`:
- `promo.mp4`
- `facebook_caption.md`
- `facebook_comment.md`
- `music.json` (optional): suggested trending `songs` (title, artist), plus `mood` and fallback `queries` (step 3.4)
- `cover.jpg` (you make it, below): the Reel's cover image

Read the text files first. Post their content **exactly**, trimmed of the trailing newline.

### 0. Choose the cover image

Every reel gets a cover you chose. Facebook's default is the video's first frame, which is a blurry mid-animation background.
Do this before opening Facebook.

1. If `output/cover.jpg` already exists, the user or an earlier try made it: look at it, use it, and go to step 1.
2. Look at the candidates in `<product>/media/` with Read: all `image_*.jpg`, and the first 4–6 `variation_*.jpg`.
   Pick **one** that would make someone stop scrolling. In order of importance:
   - the product is clear, large and fully in frame, and is the item the caption sells
   - worn by a model, or a clean single product shot; not a collage, size chart, or banner full of text
   - sharp and bright, with no big watermark, and nothing important at the very edges
   - for lingerie and sleepwear, the most modest image (product-only if there is one)

   If every image is a collage or banner, take the one with the least text.
3. Make the 9:16 cover from it (the whole image over a blurred copy of itself):
   ```bash
   ~/.local/opt/node/bin/node .claude/skills/social-video-poster/scripts/make_cover.mjs "data/<product>" "<file name in media/>"
   ```
   It writes `output/cover.jpg`. Check it with Read. If it looks bad, pick another image and run it again, at most twice.

### 1. Act as the page

1. `navigate_page` to `https://www.facebook.com/{{FB_PAGE_ID}}`.
2. You're acting as the page when there is a **"Manage Page"** sidebar with "Creator Dashboard" and "Edit". This was the case on 2026-12-05.
   If the header shows "Switch now" / "Switch Profile" / "Use Page" instead, click it to switch into **{{FB_PAGE_NAME}}** and confirm the dialog.

### 2. Create the Reel

1. `navigate_page` to `https://www.facebook.com/{{FB_PAGE_ID}}/reels/`.
   The direct `/reels/create` URL can leave the tab unreadable, so avoid it.
   **Note the newest reel's id first** (first tile link `/reel/<id>/…`), so you can spot the new one later.
   If the tab says "You haven't created any reels yet.", note "none".
2. **Don't click "Create reel" yourself.** A normal click opens a Windows "Open" file picker that you can't see from the
   page and that stays on the user's screen after the upload. The script in the next step clicks the button and intercepts the picker.
3. **Upload with the skill's script, not `mcp__chrome__upload_file`.** The MCP resolves paths in WSL, Chrome is on Windows,
   and both path styles end in "Your file can't be uploaded: promo.mp4". From the project root, with your Reels tab open
   and loaded, run the command below. Among the tabs whose URL contains the second argument, the script uses the one marked
   `shopee-poster` (see the top of this file). If it says `ERR … none is marked "shopee-poster"`, set the mark again in your
   tab with `evaluate_script` and rerun; never close or use the user's tabs to get past it.
   ```bash
   ~/.local/opt/node/bin/node .claude/skills/social-video-poster/scripts/set_video_file.mjs "data/<product>/output/promo.mp4" "{{FB_PAGE_ID}}/reels" --click "Create reel"
   ```
   It prints `file picker intercepted`, then `ok … input_accept="video/…"`. `files=[]` can be normal: Facebook swaps the
   input once it has read the file. Judge by the page, not by that list.
   If it says `expected 1 "Create reel" button, found 0`, the page is still loading: wait for the button and run it again.
   **Since 2026-12-19 the click may load a new page** (`https://www.facebook.com/reels/create`) instead of a modal. That page
   first shows a "What's on your mind, <page>?" box, an **"Add video / or drag and drop"** box and a disabled "Next". The script
   notices the navigation (`page is navigating; waiting for it to load`, then `waiting for the upload input …`) and sets
   the file on the new page. If it still ends in `ERR`
   (e.g. `Cannot find context with specified id` or `no video file input found`) and the tab is now on `/reels/create`
   showing "Add video", run it once more **without `--click`**, on that tab:
   ```bash
   ~/.local/opt/node/bin/node .claude/skills/social-video-poster/scripts/set_video_file.mjs "data/<product>/output/promo.mp4" "reels/create"
   ```
   It must print `ok … input_accept="video/…"`. Never click "Add video" yourself (it opens a Windows file picker).
4. Setting the file opens (or fills) a **full-page editor** at `https://www.facebook.com/reels/create` with two steps, **Edit › Settings**.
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
   and drop", the duration and an "Add music" timeline. Only "Audio" / "Add music" (step 4) and "Choose cover" (step 5) are used; leave the rest alone). Click the textbox **"Describe your reel..."** and type the caption one line at a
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
      `wait_for` the **artist name followed by " ·"** (e.g. `GREY D ·`, timeout 15 s) before judging a search. Don't wait
      for `reels ·`: the "For you" list already contains it, so that wait returns at once (seen 2026-12-19).
      If the wait times out, the song isn't there; never conclude "not found" from an empty list without that wait.
   3. For each song in `music.json`'s `songs`, in order: clear the box, type `<title> <artist>`, and take the first row
      whose label contains **both** the title and the artist (ignore case and accents; the artist may be one of several
      listed, e.g. "Golden HUNTR/X, EJAE, AUDREY NUNA, …"). If the song has a `version` (e.g. "Nam Con Remix",
      "Speed Up"), prefer the row whose label has that version: it's the fast TikTok version the user wants. Also try
      `<title> <version>` as a second search. Otherwise prefer the original over covers and other-language versions.
      If none matches, try the next song. Note in `social_links.md` which version you used.
   4. No song found: search `queries` in order and take the first row that fits `mood`.
      Without `music.json`, search `nhạc trend` and take the top row.
   5. Click the **row** (not its play button), then **Done**. The timeline's "Add music" becomes an audio strip with the
      title and artist, `Change volume`, `Change audio` (start-point slider) and `Delete audio`. Keep the default start
      point and volume. Check the caption is unchanged (screenshot).
   6. **Music never blocks the post.** If the panel doesn't open or adding fails twice, click `Back`/`Escape`, check the
      caption, and go on without music. Note `no music: <reason>`.
5. **Set the cover** to the `cover.jpg` from step 0 (still on the Edit step).
   1. Click **"Choose cover"** on the video tile under "Uploaded media". A dialog **"Choose a thumbnail"** opens, with a frame
      slider, **"Upload"** and **"Save"**. Don't click "Upload" (a normal click opens a Windows file picker that stays open). With the dialog open, run:
      ```bash
      ~/.local/opt/node/bin/node .claude/skills/social-video-poster/scripts/set_video_file.mjs "data/<product>/output/cover.jpg" "reels/create"
      ```
      It prints `ok … input_accept=".png,.jpg,.jpeg"`.
   2. The dialog **closes by itself** within a few seconds and the cover is applied; there's no "Save" to click (seen 2026-12-17).
      If it's still open after 10 s and "Save" is enabled, click "Save".
   3. Take a screenshot: the tile marked "Cover" must show your image, and the caption and music must be unchanged.
      The big Preview keeps playing the video; that's normal.
   4. If it fails twice, use a video frame instead: in the dialog, move the slider "Scrub through video timeline" (0–1000;
      focus it and use the arrow keys) to a sharp frame that shows the product, click "Save", and note `cover: video frame (<reason>)`.
      If that fails too, close the dialog, post with the default cover and note `cover: default (<reason>)`.
6. Click **Next** once → the **Settings** step. "Post" stays disabled for a moment while the step loads.
7. **Leave all settings at their defaults.** As of 2026-12-14 the step shows:
   - "Share", "Post audience Public"
   - "Add AI label" (off; keep it off, the video is motion graphics from product photos)
   - "Add product", "Add to playlist"
   - "Share to story Off"
   - "Boost post" switch (off; keep it off)
   - "Remixing and use of original audio"

   There's no Instagram cross-post or branded-content option here. If one appears, leave it unticked.
   While the step loads it may briefly show "Monetization Earn money on your content." before "Add product" (2026-12-19).
   Wait until the list above is shown and leave Monetization alone.
8. The buttons are "Save as draft" (icon only), "Schedule" and "Post". Take a screenshot of the final form, then click **Post** once.
   The tab goes back to `/{{FB_PAGE_ID}}/reels/` with the alerts "Your Post is successfully shared with EVERYONE" and
   "Your post is being processed. We'll let you know when it's ready to view."
   **Or** (seen 2026-12-19) it goes to the home feed `https://www.facebook.com/` and those alerts never show, so a `wait_for`
   on them times out. That's not a failure: **don't click Post again.** Go to step 4 and look for the new reel in the Reels tab.

### 4. Find the Reel URL

1. The reel shows up in the Reels tab **1–2 minutes** after posting.
   Reload `https://www.facebook.com/{{FB_PAGE_ID}}/reels/` every 30–60 s, using `wait_for` with a timeout between reloads.
2. Tile links look like `/reel/<id>/?s=fb_shorts_profile&stack_idx=0`. The new reel is the first tile with an id different from the one you noted, and 0 views.
   Open it. The reel viewer also loads the next, unrelated reel in the snapshot: use the right-hand panel, which holds
   "View insights" and the "Comment as {{FB_PAGE_NAME}}" box. It shows the caption's first line plus "… See more", "View insights" and "Boost reel".
   Record `https://www.facebook.com/reel/<id>`. The "View insights" link holds a separate post/content id, which is worth noting.
   The panel may have no "View insights" link (2026-12-19: only the caption, "See more", "Comments" and "No comments yet").
   Then skip the content id; the reel URL is enough.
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
or `no music: <reason>`. Also add the cover: `cover: <file name in media/>` (or the fallback note from step 3.5). If Facebook shows a copyright notice (audio muted, Reel blocked or limited), quote it in the notes
and in your report. Don't repost or edit the Reel because of it.
The time is local time, from `date -Iseconds`. Then go on to the next product.

### 7. Clean up (after the last product, and whenever you stop early)

1. Close any leftover Windows file picker. It only touches pickers owned by the automation Chrome:
   ```bash
   ~/.local/opt/node/bin/node .claude/skills/social-video-poster/scripts/close_file_pickers.mjs
   ```
   It should print `ok closed=0 left=0`. If `closed` isn't 0, something opened a picker: say so in your report.
   If it prints `ERR` or `left` isn't 0, tell the user that a file window may still be open.
2. Close your own tab with `close_page`. Exception: if you stopped on a login, checkpoint or CAPTCHA screen, leave that tab
   open for the user.

## Failure handling

- **Logged out, checkpoint, "confirm it's you", CAPTCHA:** stop and report. Never enter credentials.
- **Upload rejected:** report the exact error text.
- **Any step fails 2–3 times:** stop, take a screenshot, and report what you saw.
- If you're not sure whether the Post click went through, **check the Reels tab before doing anything else**. A duplicate post is worse than a stopped run.
