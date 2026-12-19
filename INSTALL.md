# INSTALL: set up shopee-aff-fashion (for a Claude Code agent)

You are an agent setting up this repository for a user. This file is all you need: follow the steps in order.
Every step checks before it changes anything, so it is safe to rerun. When a step needs something only the user can do
(a `sudo` password, logging in to a website, restarting WSL), stop, tell them exactly what to do, wait, then check again.

What the repo does: Claude Code skills that grab Shopee affiliate products, render 9:16 promo videos with Remotion,
write Facebook/TikTok captions, and post Reels to a Facebook page. They use the user's Chrome over the DevTools port 9333.
Read `.claude/skills/shopee-pipeline/SKILL.md` after setup if you need the details.

**Supported setup:** Windows 11 + WSL2 (Ubuntu), Claude Code running in WSL, Google Chrome installed on Windows.
The repo must live on a Windows drive (`/mnt/c/...`), because Windows Chrome has to open the rendered videos to upload them.

## 0. Ask the user

Ask these in chat. They are free-text answers, so don't force them into a fixed list:

| # | Question | Default / rule | Used as |
|---|---|---|---|
| 1 | Where should the repo go? | `/mnt/c/apps/shopee-aff-fashion`. Must start with `/mnt/<drive>/` | `REPO` |
| 2 | Facebook page id: the part after `facebook.com/` in the page URL, e.g. `mypage.vn` for `https://www.facebook.com/mypage.vn` | letters, digits, dots only. If the page only has `profile.php?id=…`, use that number | `--page-id` |
| 3 | Facebook page name exactly as Facebook shows it, e.g. `My Page VN` | case and spaces matter: the posting agent checks "Comment as <name>" | `--page-name` |
| 4 | Chrome: create a new dedicated Chrome profile for automation (recommended), or reuse a user-data folder they already run with `--remote-debugging-port`? | new | step 4 |
| 5 | Use a Telegram bot to approve posts and get run reports? They can reuse the bot of another pipeline on this machine (step 7b shares it safely) or create one (2 minutes, needs the Telegram app). Without it, approval is asked in Claude Code instead | yes; reuse an existing bot if they have one | step 7b |
| 6 | Product filter: which product types to promote, as Shopee search keywords, comma-separated (e.g. `váy, áo len, đồ ngủ`), and the minimum number sold a product needs (e.g. `100`) | keywords empty = any product; minimum `0` = none. Commas separate keywords, so a keyword itself can't contain one | `--product-keywords`, `--min-sold` |

Also tell the user up front:
- They need to log in to **affiliate.shopee.vn** and to the **Facebook account that manages the page** in the automation Chrome window (step 7).
- They will be asked to run one `sudo` command in a separate WSL terminal (step 3).
- If they answered yes to question 5: they'll paste the token of their existing bot, or create one with @BotFather and paste
  its token (step 7b). The token is stored only in `.env` in the repo, which is git-ignored.

## 1. Prerequisites

```bash
grep -qi microsoft /proc/version && echo WSL || echo NOT-WSL
wslinfo --networking-mode 2>/dev/null || echo "unknown (older WSL)"
for c in git curl python3 claude; do command -v $c >/dev/null && echo "ok $c" || echo "MISSING $c"; done
ls "/mnt/c/Program Files/Google/Chrome/Application/chrome.exe" "/mnt/c/Program Files (x86)/Google/Chrome/Application/chrome.exe" 2>/dev/null
```

- **Not WSL:** stop and tell the user that this setup expects WSL2 on Windows. On native Linux or macOS the posting step needs changes, because `set_video_file.mjs` and the Chrome launcher assume Windows Chrome.
- **Networking mode is not `mirrored`:** WSL must reach Windows Chrome at `127.0.0.1:9333`. Ask the user to add this to `C:\Users\<them>\.wslconfig`, then run `wsl --shutdown` from PowerShell and reopen WSL and Claude Code:
  ```ini
  [wsl2]
  networkingMode=mirrored
  ```
- **`git`, `curl` or `python3` missing:** ask the user to run `sudo apt-get update && sudo apt-get install -y git curl python3` in a WSL terminal.
- **Chrome:** remember the path of the `chrome.exe` that exists (WSL form). It's `CHROME_EXE` in step 5. If none exists, ask the user to install Google Chrome on Windows.

## 2. Get the repository

```bash
REPO=/mnt/c/apps/shopee-aff-fashion        # the user's answer 1
if [ -d "$REPO/.git" ]; then git -C "$REPO" pull --ff-only; else git clone https://github.com/phucsinhhome/shopee-aff-fashion "$REPO"; fi
cd "$REPO"
```

If the clone asks for credentials, the repo is private: ask the user to run `! gh auth login` (or give access), then retry.
**From here on, run every command from `$REPO`.** All paths in the repo are relative to it.

If the repo was already configured before (`setup/local.env` exists) and `git pull` refused because of local changes,
run `bash setup/configure.sh --reset && git pull --ff-only && bash setup/configure.sh`.

## 3. Node and dependencies

The skills always use a Linux Node at `~/.local/opt/node`. The Windows `node`/`npx` on PATH break on WSL paths, so don't use them.

```bash
if [ ! -x ~/.local/opt/node/bin/node ]; then
  V=$(curl -s https://nodejs.org/dist/index.json | python3 -c 'import json,sys; print(next(r["version"] for r in json.load(sys.stdin) if r["lts"]))')
  mkdir -p ~/.local/opt && curl -fsSL "https://nodejs.org/dist/$V/node-$V-linux-x64.tar.xz" | tar -xJ -C ~/.local/opt
  rm -rf ~/.local/opt/node && mv ~/.local/opt/node-$V-linux-x64 ~/.local/opt/node
fi
export PATH=$HOME/.local/opt/node/bin:$PATH
node -v
npm ci || npm i                                         # root: playwright-core
(cd remotion-promo && (npm ci || npm i))                # Remotion project
command -v chrome-devtools-mcp >/dev/null || npm i -g chrome-devtools-mcp
(cd remotion-promo && node_modules/.bin/remotion browser ensure)   # downloads Remotion's headless Chrome
node remotion-promo/scripts/render-product.mjs --bundle-only        # builds remotion-promo/build/
```

Use a 10-minute timeout for the npm and `remotion browser ensure` commands. They download a lot.

**System libraries for Remotion's headless Chrome.** Find the missing ones:
```bash
ldd remotion-promo/node_modules/.remotion/chrome-headless-shell/*/*/chrome-headless-shell-*/chrome-headless-shell | grep 'not found'
```
If anything is listed, ask the user to run this in a **separate WSL terminal**. The `!` prompt can't ask for a sudo password.
```bash
sudo apt-get update && sudo apt-get install -y libnss3 libnspr4 libdbus-1-3 libatk1.0-0 libatk-bridge2.0-0 libgbm1 \
  libxkbcommon0 libxrandr2 libxfixes3 libxcomposite1 libxdamage1 libpango-1.0-0 libcairo2 libcups2 libasound2t64
```
On older Ubuntu, `libasound2t64` is called `libasound2`. If `ldd` still lists a library, search for its package with `apt-file search <lib>`.
Run the `ldd` check again until it prints nothing.

## 4. Chrome user-data folder

Chrome 136 and later refuse remote debugging on the default Chrome profile folder, so automation needs its own user-data folder.

Get the Windows user name: `WINUSER=$(cmd.exe /c 'echo %USERNAME%' 2>/dev/null | tr -d '\r')`

- **New dedicated profile (recommended):**
  - `CHROME_USER_DATA_DIR = C:\Users\$WINUSER\ChromeClaude\User Data`
  - `CHROME_PROFILE = Default`
  - Chrome creates the folder on first launch. Nothing else to do here.
- **Existing folder:** ask the user for the folder (Windows path) and the profile *directory* name inside it (e.g. `Default`, `Profile 3`).
  It must not be Chrome's default `...\AppData\Local\Google\Chrome\User Data`.

If Chrome is already open with this same user-data folder **without** the debugging port, the port won't open. Ask the user to close that Chrome window first.

## 5. Fill in the placeholders and install the Chrome launcher

The skills contain `{{FB_PAGE_ID}}`, `{{FB_PAGE_NAME}}` and `{{CHROME_PROFILE}}`. This script fills them in, saves the values in
`setup/local.env` (git-ignored), and installs `~/.local/bin/chrome-mcp-wsl` from `setup/chrome-mcp-wsl.template`.
If a different launcher was already there, it backs it up as `chrome-mcp-wsl.bak`.

```bash
bash setup/configure.sh \
  --page-id "<answer 2>" \
  --page-name "<answer 3>" \
  --chrome-profile "<CHROME_PROFILE>" \
  --chrome-user-data-dir '<CHROME_USER_DATA_DIR>' \
  --chrome-exe "<CHROME_EXE from step 1>" \
  --product-keywords "<answer 6: keywords>" \
  --min-sold <answer 6: minimum sold>
grep -rn '{{' .claude || echo "all placeholders filled"
```

Use single quotes around the Windows path so bash keeps the backslashes.

The product filter is applied by the grabber on every run. To change it later, without repeating the other options:
`bash setup/configure.sh --product-keywords "váy, áo len" --min-sold 200`.

## 6. Register the Chrome MCP server in Claude Code

The skills use MCP tools named `mcp__chrome__*`, so the server must be called exactly `chrome`.

```bash
claude mcp get chrome 2>/dev/null || claude mcp add --scope user chrome -- "$HOME/.local/bin/chrome-mcp-wsl"
```

If `chrome` already exists with a different command, show the user both and ask before replacing it
(`claude mcp remove --scope user chrome`, then the `add` above).

## 7. Start Chrome and log in

```bash
~/.local/bin/chrome-mcp-wsl --start-only        # opens Windows Chrome with --remote-debugging-port=9333
curl -s --max-time 3 http://127.0.0.1:9333/json/version
```

If `curl` gets no answer:
- check that mirrored networking is on (step 1)
- check that no other Chrome window uses the same user-data folder (step 4)
- check that Windows Firewall isn't blocking it

Then ask the user to do this **in the Chrome window that just opened**, and to tell you when they're done:
1. Open `https://affiliate.shopee.vn/offer/product_offer` and log in with the Shopee account that has the affiliate program.
   If a CAPTCHA or "Please try again later" page shows, they solve it or wait a few minutes. Leave that tab open.
2. Open `https://www.facebook.com` and log in with the personal account that **manages the page** (admin or full control).
   They don't need to switch to the page: you do that next. If Facebook asks for a code or a checkpoint, they complete it.
3. Optional: log in to TikTok. The TikTok posting flow isn't built yet.

Then check the logins and switch Facebook into the page:
```bash
~/.local/opt/node/bin/node setup/check_logins.mjs --switch
```
It must print three `OK` lines: Shopee logged in, Facebook logged in, and Facebook acting as (or switched to) the page.
It reads the page id and name from `setup/local.env` (step 5), switches through the account menu if needed, and confirms the switch
by the page's numeric id. It never types passwords. Shopee is checked from cookies only, because scripted visits to Shopee trigger its CAPTCHA.
Don't run it in a loop.
- `Shopee: not logged in` / `Facebook: not logged in`: ask the user to log in (1 or 2), then rerun.
- `Shopee: a tab shows a CAPTCHA`: ask the user to solve it or wait a few minutes, then reload the affiliate tab and rerun.
- `couldn't read the numeric id`: the page id in step 5 is wrong, or this account can't see the page. Check the page URL with the user.
- `couldn't switch … automatically`: the account may not be a page admin. Ask the user to switch by hand:
  profile picture (top right) → **See all profiles** → the page. Then rerun **without** `--switch` to confirm.

The posting agent also checks it is acting as the page before each post, so a later switch back to the personal profile is caught there.

## 7b. Telegram bot (approval before posting)

The pipeline sends each product's video to Telegram with ✅ / ❌ buttons and posts only the approved ones. It also sends the run report there.
Skip this step if the user answered no to question 5: approval then falls back to asking in Claude Code.

Helpers for this step (run from `$REPO`):
```bash
TG="$HOME/.local/opt/node/bin/node .claude/skills/shopee-pipeline/scripts/telegram.mjs"
set_env() {  # set_env KEY VALUE: replace the line in .env, or add it
  touch .env
  if grep -q "^$1=" .env; then sed -i "s|^$1=.*|$1=$2|" .env; else printf '%s=%s\n' "$1" "$2" >> .env; fi
}
```

**Sharing one bot between pipelines.** Several pipelines on this machine (other copies of this repo, e.g. one per Facebook
page, or other agent pipelines that use this same `telegram.mjs`) can use **one bot token and one chat**. Telegram lets only one
program read a bot's updates at a time, so `telegram.mjs` coordinates: while pipelines wait for button presses, one of them
holds a lock, reads the updates, and copies them to a shared folder; each pipeline picks out its own presses by a random run id,
and a press for a run that no longer waits is answered "Nút này đã hết hạn". Each message starts with `[<label>]` so the user
can tell pipelines apart. For this to work:
- Every pipeline sharing the token must run the current `telegram.mjs` (with `TELEGRAM_SHARED_DIR` support). An older copy
  polls on its own and makes the others fail with `getUpdates conflict`: update it, or give it its own bot.
- They must run as the same Linux user in the same WSL distro, so they share `~/.local/state/telegram-bridge/<bot id>/`
  (override with `TELEGRAM_SHARED_DIR`, the same value in every pipeline). Pipelines on another computer, in another distro,
  or a separate bot service can't share the token: each of those needs its own bot.
- Give each pipeline its own label (`TELEGRAM_PIPELINE_NAME`, step 4 below).

1. **Already set up?** `$TG check`. If it prints `OK …`, tell the user which bot, chat and label it uses and go to step 8.
2. **Token.** If `.env` has no working `TELEGRAM_BOT_TOKEN`:
   - **Reuse a bot (preferred when they have one):** ask whether another pipeline on this machine already uses a Telegram bot.
     If so, ask them to paste that token, or, if they tell you the other project's folder, copy its token and chat id
     from its `.env` without printing them:
     ```bash
     OTHER="<other project>/.env"
     for k in TELEGRAM_BOT_TOKEN TELEGRAM_CHAT_ID; do set_env $k "$(grep -m1 "^$k=" "$OTHER" | cut -d= -f2-)"; done
     ```
     Then skip to step 4 (with a copied chat id, step 3 isn't needed).
   - **New bot:** ask the user to open Telegram, message **@BotFather**, send `/newbot`, choose a name and a username ending
     in `bot`, and paste the token it gives (looks like `123456789:AAH…`).

   Check a pasted token's format (`^[0-9]+:[A-Za-z0-9_-]+$`), then:
   ```bash
   set_env TELEGRAM_BOT_TOKEN '<token>'
   ```
   Don't echo the token back in chat or write it anywhere else.
3. **Chat id.** Ask the user to open their new bot in Telegram, press **Start** (or send `hi`), and tell you when done. Then run `$TG chat-id`.
   It prints `<id>  <type>  <name>` per chat that messaged the bot. Pick the user's private chat (type `private`); if there are several, ask which.
   If it prints "No messages yet", ask them to send a message again and rerun.
   ```bash
   set_env TELEGRAM_CHAT_ID '<id>'
   ```
   To get messages in a group instead: add the bot to the group, send a message there, and use the group's id (negative number).
   With a reused bot, the user's chat with it already exists: `chat-id` still lists it if they send `hi` to the bot again.
   If another pipeline is waiting for a button press at that moment, `chat-id` waits up to 30 s for it, then asks you to retry.
4. **Label.** Messages start with `[<label>]`; the default is the repo folder's name. Ask the user for a short name for this
   pipeline if they share the bot (e.g. the Facebook page name); otherwise keep the default.
   ```bash
   set_env TELEGRAM_PIPELINE_NAME '<label>'   # skip to keep the folder name
   ```
5. **Check:** `$TG check` must print `OK bot @<bot> -> chat <id> (…); label "<label>", shared state …`. If another pipeline
   is polling the bot at that moment, it says so and still prints `OK`: that is the shared reader, not a conflict.
   Then send a test: `$TG send "Kết nối Telegram OK"` and ask the user if it arrived with the `[<label>]` prefix.
   - `Unauthorized` / `Not Found`: wrong token, redo 2.
   - `chat not found`: wrong chat id, or the user didn't press Start, redo 3.
   - `a webhook is set`: the bot is used by something else. Ask the user to make a new bot just for this.
   - `getUpdates conflict`: something outside the shared setup reads this bot (another computer, a bot service, or a pipeline
     with an older `telegram.mjs`). Update that pipeline's `telegram.mjs`, stop the other program, or use a new bot.

Share the bot only with pipelines that run the current `telegram.mjs` on this machine (see above). If any other program reads
its updates (polling or webhook), the approval buttons won't reach the pipelines.

## 8. Verify

```bash
bash setup/check.sh
```

All lines must be `OK` and the last line `READY`. `WARN` lines are fine. Fix every `FAIL` using the step it points to, then run it again.

## 9. Finish

Tell the user:
- Setup is done. **Restart Claude Code** in `$REPO` so it loads the `chrome` MCP server, the skills and the agents.
- First run: `/shopee-pipeline count=1 platforms=facebook`. It grabs one product, renders it, and asks before posting:
  in Telegram (✅ Đăng / ❌ Bỏ qua under the video) if step 7b was done, otherwise in Claude Code.
  Only approved products are posted, and a product with no answer within an hour is skipped. The run report also arrives in Telegram.
  The first Facebook post is always one product only, so they can check it.
- Product data goes to `data/` (git-ignored). The Telegram token and chat id are in `.env` (git-ignored).
- To update later: `bash setup/configure.sh --reset && git pull --ff-only && bash setup/configure.sh`.
- Before committing changes to the skills: run `bash setup/configure.sh --reset` first, so the page id and name aren't committed. After committing, run `bash setup/configure.sh` again.

## Reference

| Item | Where |
|---|---|
| Linux Node | `~/.local/opt/node/bin` |
| Chrome DevTools port | `127.0.0.1:9333` (fixed in skills and scripts) |
| Chrome launcher / MCP | `~/.local/bin/chrome-mcp-wsl`, registered as MCP server `chrome` (user scope) |
| User values | `setup/local.env` (git-ignored), applied by `setup/configure.sh`. Includes the product filter `PRODUCT_KEYWORDS` / `MIN_SOLD` |
| Telegram bot | `.env` (`TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`, optional `TELEGRAM_PIPELINE_NAME` label), helper `.claude/skills/shopee-pipeline/scripts/telegram.mjs` |
| Shared Telegram state | `~/.local/state/telegram-bridge/<bot id>/` (poller lock, saved offset, update spool), shared by every pipeline using the bot; `TELEGRAM_SHARED_DIR` overrides the parent folder |
| Login + fan page check | `setup/check_logins.mjs` (`--switch` switches Facebook into the page) |
| Readiness check | `setup/check.sh` (`--no-chrome` skips the browser checks) |
| Product folders | `data/<affiliate code>_<product name>/` |
