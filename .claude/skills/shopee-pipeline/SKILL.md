---
name: shopee-pipeline
description: End-to-end orchestrator for Shopee affiliate content. Step 1 grabs products (product_picker agent, shopee-affiliate-product skill). Step 2 makes the promo video, captions and comments in parallel (promo_video_maker agents, shopee-promo-video skill). Step 3 posts to each social platform (one poster agent per platform, social-video-poster skill). Use when the user asks to run the whole pipeline or several of its steps in one go ("chạy pipeline", "lấy sản phẩm rồi làm video rồi đăng", "grab N products and post them"), or to resume a pipeline run. Arguments, all optional: count=N keyword="..." platforms=facebook,tiktok workers=2 from=pick|video|post folders="<path>;<path>".
---

# Shopee pipeline orchestrator

**You, the main session, are the orchestrator.** Subagents can't start other subagents, so every agent below is launched from here.
Don't hand this skill to a subagent.

```
 [1] product_picker ──► folders ──► [2] promo_video_maker × N (parallel) ──► ok folders
                                                                               │
                           user confirms (posts are public) ◄──────────────────┘
                                                                               │
                         [3] facebook_poster ──► tiktok_poster ──► …  (one agent per platform)
```

All paths here are relative to the project root (the folder that contains `.claude/`, `data/` and `remotion-promo/`). Run every command from there.
Product folders live in `data/<code>_<name>/`. Files on disk are the hand-off between steps. Every step can be rerun or resumed from the folders' state.

## 0. Parse the request

| Arg | Default | Meaning |
|---|---|---|
| `count` | 1 | products to grab in step 1 |
| `keyword` | none | passed to step 1 |
| `platforms` | every platform marked **ready** below | where to post |
| `workers` | 2 | max parallel `promo_video_maker` agents. Rendering is CPU-heavy, so don't go above 3 |
| `from` | `pick` | `video`: skip step 1 and use the TODO folders (or `folders`). `post`: skip steps 1–2 |
| `folders` | none | explicit product folders instead of step 1's output (paths under `data/`) |

Restate the plan in one line, then start. Don't ask questions before step 3's confirmation unless the request is unclear.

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
- Read the `NEW_FOLDERS:` block from its report. If it's empty, report the error to the user and stop.

## 2. Make videos and posts: parallel `promo_video_maker` agents

Folders: step 1's list, or `folders`, or the TODO list from the `shopee-promo-video` skill's section 1.

1. **Prepare once, yourself, before launching any agent** (the skill's section 2):
   ```bash
   ls remotion-promo/node_modules/remotion >/dev/null || PATH=$HOME/.local/opt/node/bin:$PATH npm --prefix remotion-promo i
   PATH=$HOME/.local/opt/node/bin:$PATH node remotion-promo/scripts/render-product.mjs --bundle-only
   ```
   Agents never rebuild, so the bundle must exist first.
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

## 3. Post: one agent per platform

Posting is public and hard to undo. Follow the `social-video-poster` skill's rules.

1. **Confirmation gate (always, AskUserQuestion).** Show the platforms, the page (Facebook: {{FB_PAGE_NAME}}), each product's name and video length,
   and the first line of each caption. Say the posts will be public. Offer: post all / post first product only / don't post.
   Skip this only if the user already approved these exact products for these platforms in this conversation.
   On the first run of a new platform, or after a posting flow changed, post **one** product only and let the user check it.
2. Drop products that already show `posted` for that platform (see the registry's "Done when" column).
3. Check Chrome on port 9333 again.
4. For each **ready** platform, launch its poster agent with the folder paths, in order, and say the confirmation is done.
   **Run platform agents one after another, not in parallel.** They all drive the same Chrome through the same `chrome` MCP server,
   which has one selected tab. Parallel agents would click in each other's tabs.
   If an agent type isn't loaded (the session started before its file existed), use `general-purpose` and tell it to read and follow `.claude/agents/<name>.md`.
5. After each agent reports, check as in `social-video-poster` step 5: read `social_links.md` and open the post URL with the chrome MCP.
   If a platform agent fails, keep going with the other platforms, and don't retry by posting again.

## 4. Final report

One table, one row per product:

| product | video | facebook | tiktok | notes |
|---|---|---|---|---|

Put the post links in the platform columns, or `skipped` / `failed: <reason>`. Then add the reminders from `shopee-promo-video` section 4
and `social-video-poster` step 6. Keep the report short.

## Resuming

Every step's state is on disk, so `from=video` or `from=post` picks up where a run stopped:
- no `output/promo.mp4` → step 2 TODO
- `promo.mp4` present but no `posted` row for a platform → step 3 TODO for that platform
