---
name: shopee-pipeline
description: End-to-end orchestrator for Shopee affiliate content. Step 1 grabs products (product_picker agent, shopee-affiliate-product skill). Step 2 makes the promo video, captions and comments in parallel (promo_video_maker agents, shopee-promo-video skill). Step 3 posts to each social platform (one poster agent per platform, social-video-poster skill). Use when the user asks to run the whole pipeline or several of its steps in one go ("chạy pipeline", "lấy sản phẩm rồi làm video rồi đăng", "grab N products and post them"), or to resume a pipeline run. Arguments, all optional: count=N keyword="..." platforms=facebook,tiktok workers=2 from=pick|video|post folders="<path>;<path>" until=video|post.
---

# Shopee pipeline orchestrator

**You, the main session, are the orchestrator.** Subagents can't start other subagents, so every agent below is launched from here.
Don't hand this skill to a subagent.

```
 [1] product_picker ──► folders ──► [2] promo_video_maker × N (parallel) ──► ok folders
                                                                               │
              user approves on Telegram (posts are public) ◄───────────────────┘
                                                                               │
                         [3] facebook_poster ──► tiktok_poster ──► …  (one agent per platform)
```

All paths here are relative to the project root (the folder that contains `.claude/`, `data/` and `remotion-promo/`). Run every command from there.
Product folders live in `data/<code>_<name>/`. Files on disk are the hand-off between steps. Every step can be rerun or resumed from the folders' state.

## 0. Parse the request

| Arg | Default | Meaning |
|---|---|---|
| `count` | 1 | products to grab in step 1 |
| `keyword` | saved filter | passed to step 1. Without it, step 1 uses the product filter saved at setup (keywords and minimum sold count in `setup/local.env`) |
| `platforms` | every platform marked **ready** below | where to post |
| `workers` | 2 | max parallel `promo_video_maker` agents. Rendering is CPU-heavy, so don't go above 3 |
| `from` | `pick` | `video`: skip step 1 and use the TODO folders (or `folders`). `post`: skip steps 1–2 |
| `until` | `post` | `video`: stop after step 2. No approval, no posting, no step 4 report. Used by the daily schedule (`scheduler/`), which asks for approval and posts at set times itself |
| `folders` | none | explicit product folders instead of step 1's output (paths under `data/`) |

Restate the plan in one line, then start. Don't ask questions before step 3's confirmation unless the request is unclear.

### Telegram

The orchestrator talks to the user through a Telegram bot: it asks for posting approval there (step 3) and sends the
final report there (step 4). The helper is `.claude/skills/shopee-pipeline/scripts/telegram.mjs` (run it with
`$HOME/.local/opt/node/bin/node`). It reads `TELEGRAM_BOT_TOKEN` and `TELEGRAM_CHAT_ID` from `.env` in the project root.

At the start of a run, check it once: `node .claude/skills/shopee-pipeline/scripts/telegram.mjs check` must print `OK …`.
If it fails (no `.env`, bad token, webhook set), say so in one line and fall back to AskUserQuestion for step 3 and to
chat only for step 4. Don't stop the run because of it.
The bot may be shared with other pipelines on this machine: `OK …; another pipeline … is polling it now` is normal, and
`ask`/`alert` coordinate with them on their own (see `INSTALL.md` step 7b). Never kill another pipeline's `telegram.mjs`.

Optionally send a short progress line after steps 1 and 2 (`telegram.mjs send "…"`), e.g. `Đã render 3/3 video, chờ duyệt.`
When a step needs the user to act on the computer (e.g. Shopee's anti-bot challenge in step 1), use `telegram.mjs alert`,
which sends buttons and waits for the answer.

### Platform registry

| Platform | Agent (`subagent_type`) | Status | Done when `output/social_links.md` has |
|---|---|---|---|
| facebook | `facebook_poster` | **ready** | `\| facebook \| posted \|` |
| tiktok | `tiktok_poster` | not set up: no agent yet, Chrome not logged in | `\| tiktok \| posted \|` |

To add a platform: write `.claude/agents/<platform>_poster.md` and `.claude/skills/social-video-poster/<platform>.md`
(copy the Facebook ones), then mark it **ready** here. If the user asks for a platform that isn't ready, say so and skip it.

## 1. Pick products: one `product_picker` agent

Skip if `from` is `video`/`post` or `folders` is given.

- Check Chrome first: `curl -s --max-time 3 http://127.0.0.1:9333/json/version`.
- Launch `subagent_type: "product_picker"` (foreground) with: `count`, `keyword`, and the project root.
- Read the `NEW_FOLDERS:` block from its report. If there's no `BLOCKED:` line and the block is empty, report the error to the user and stop.

### Blocked by Shopee (anti-bot challenge or login)

If the report has a `BLOCKED: captcha <url>` or `BLOCKED: login <url>` line, a person has to act in the automation Chrome.
Don't retry and don't touch Shopee pages yourself: repeated attempts make the block last longer.

1. Keep the folders already listed under `NEW_FOLDERS:`; they're fine.
2. **Alert the user on Telegram** and wait for the answer (`run_in_background: true`; you're notified when it finishes, don't poll):
   ```bash
   $HOME/.local/opt/node/bin/node .claude/skills/shopee-pipeline/scripts/telegram.mjs alert --timeout 1800 \
     --buttons "done=✅ Đã xử lý xong;stop=❌ Dừng pipeline" \
     "⚠️ Shopee chặn bot khi lấy sản phẩm (<captcha: cần giải captcha | login: cần đăng nhập lại>).
   Vào máy tính, mở cửa sổ Chrome tự động (tab affiliate.shopee.vn đang ở trang đó), xử lý xong rồi bấm ✅.
   Đã lấy được <k>/<count> sản phẩm."
   ```
   Also tell the user in chat. Without Telegram (`check` failed at the start), ask with AskUserQuestion instead (done / stop).
3. Read the `ANSWER` line:
   - `done`: check passively with `$HOME/.local/opt/node/bin/node setup/check_logins.mjs` (it never opens Shopee pages).
     If its Shopee lines are `OK`, relaunch `product_picker` for the **remaining** count (`count` − folders already saved).
     If they still FAIL, alert again with the FAIL text.
   - `stop` or `none` (no answer in 30 minutes): don't relaunch. Go on with the folders already saved, if any; otherwise
     go to step 4 and report "stopped: Shopee blocked".
4. At most **2 alert rounds** per run. If it's blocked a third time, stop step 1 and continue with what was saved.
   Send `telegram.mjs send` with the outcome so the user knows what happened.

## 2. Make videos and posts: parallel `promo_video_maker` agents

Folders: step 1's list, or `folders`, or the TODO list from the `shopee-promo-video` skill's section 1.

1. **Prepare once, yourself, before launching any agent** (the skill's section 2):
   ```bash
   ls remotion-promo/node_modules/remotion >/dev/null || PATH=$HOME/.local/opt/node/bin:$PATH npm --prefix remotion-promo i
   PATH=$HOME/.local/opt/node/bin:$PATH node remotion-promo/scripts/render-product.mjs --bundle-only
   ```
   Agents never rebuild, so the bundle must exist first.
1.1 **Research trending songs in Vietnam, once per run, yourself** (subagents may not have web search). Skip it if
   `data/trending_songs.json` has `researched_on` within the last 3 days.
   - Search the web (several searches in one turn), e.g. "nhạc trend tiktok việt nam tháng <month> <year>",
     "top bài hát thịnh hành Zing MP3 tuần này", "Spotify Top 50 Vietnam". Use extended search if standard results are thin or old.
   - The user wants **fast, fun Vietnamese** songs. Keep 10–15 Vietnamese songs that current sources agree on (TikTok
     Vietnam chart, Zing MP3, Spotify Vietnam), with **at least 8 tagged `fast` or `fun`** (remix, speed-up, dance tempo,
     bright V-pop). Prefer the TikTok-trending version (e.g. "Nam Con Remix") and record it as `version`. Tag slow songs
     `chill` / `ballad`: they are never picked. Don't fill gaps from memory.
   - Write `data/trending_songs.json` (git-ignored):
     ```json
     {"researched_on": "YYYY-MM-DD", "sources": ["url", "…"],
      "songs": [{"title": "base title", "version": "Remix name or ''", "artist": "exact artist", "lang": "vi",
                 "energy": "fast | fun | chill | ballad", "source": "chart and rank"}]}
     ```
   - Each `promo_video_maker` runs `pick_songs.mjs`, which picks at random from the fast/fun songs in that file.
2. Split the folders round-robin across `min(workers, number of folders)` agents (letters a, b, c).
   With a single folder, still use one agent, so the main context stays small.
3. Launch them **all in one message**: `subagent_type: "promo_video_maker"`, `run_in_background: true`. Give each:
   - its folder paths (`data/<code>_<name>`, relative to the project root), in order
   - its frame folder: `<scratchpad>/promo-<letter>/`
4. Wait with Yield until every agent has reported. Collect the `RESULTS:` lines.
5. If an agent reports a template bug, fix it as the `shopee-promo-video` skill's section 4 says, then relaunch only for the affected folders.
6. Double-check each `ok` folder yourself:
   `bash .claude/skills/shopee-promo-video/check_social.sh "<folder>"` and `ls -la "<folder>/output/promo.mp4"`.

Only folders that pass go to step 3.

**With `until=video`, stop here.** Print a `READY_FOLDERS:` block (one passing folder per line) and end the run.
The daily schedule (`scheduler/run.sh`) then sends the approval request on Telegram and posts each approved video at its time slot.

## 3. Post: one agent per platform

Posting is public and hard to undo. Follow the `social-video-poster` skill's rules.

1. **Drop products that already show `posted`** for every requested platform (see the registry's "Done when" column).
2. **Approval gate (always). Only approved products get posted.**
   Skip it only if the user already approved these exact products for these platforms in this conversation.
   - **Telegram (default):** run, with `run_in_background: true` (the user may take a while to answer):
     ```bash
     $HOME/.local/opt/node/bin/node .claude/skills/shopee-pipeline/scripts/telegram.mjs ask \
       --platforms facebook --timeout 3600 --out <scratchpad>/approval.json "<folder>" "<folder>" …
     ```
     It sends a header (platforms, posts are public), then each product's video with its name and the first lines of the
     caption, with **✅ Đăng / ❌ Bỏ qua** buttons (plus "all" buttons for several products). Tell the user in chat that the
     approval request is waiting in Telegram. Wait for the background command to finish (you are notified; don't poll),
     then read its output: one `APPROVED <folder>` / `REJECTED <folder>` / `NO_ANSWER <folder>` line per product, then `APPROVAL_DONE`.
     **Post only the `APPROVED` folders.** `REJECTED` and `NO_ANSWER` are skipped, never posted. If none is approved, skip to step 4.
     If the command exits with `ERROR:`, don't post anything yet: use the AskUserQuestion fallback.
   - **Fallback (Telegram not working): AskUserQuestion.** Show the platforms, the page (Facebook: {{FB_PAGE_NAME}}), each product's name
     and video length, and the first line of each caption. Say the posts will be public. Offer: post all / post first product only / don't post.
   - On the first run of a new platform, or after a posting flow changed, send **one** product only for approval and let the user check the post.
3. Check Chrome on port 9333 again.
4. For each **ready** platform, launch its poster agent with the **approved** folder paths only, in order, and say the confirmation is done.
   **Run platform agents one after another, not in parallel.** They all drive the same Chrome through the same `chrome` MCP server,
   which has one selected tab. Parallel agents would click in each other's tabs.
   If an agent type isn't loaded (the session started before its file existed), use `general-purpose` and tell it to read and follow `.claude/agents/<name>.md`.
5. After each agent reports, check as in `social-video-poster` step 5: read `social_links.md` and open the post URL with the chrome MCP.
   If a platform agent fails, keep going with the other platforms, and don't retry by posting again.

## 4. Final report

One table, one row per product:

| product | video | facebook | tiktok | notes |
|---|---|---|---|---|

Put the post links in the platform columns, or `skipped` / `rejected` / `no answer` / `failed: <reason>`. Then add the reminders from `shopee-promo-video` section 4
and `social-video-poster` step 6. Keep the report short.

Also send it to Telegram (plain text, one line per product: name, then each platform's link or status), piped on stdin:
`printf '%s\n' "…" | $HOME/.local/opt/node/bin/node .claude/skills/shopee-pipeline/scripts/telegram.mjs send`

## Resuming

Every step's state is on disk, so `from=video` or `from=post` picks up where a run stopped:
- no `output/promo.mp4` → step 2 TODO
- `promo.mp4` present but no `posted` row for a platform → step 3 TODO for that platform
