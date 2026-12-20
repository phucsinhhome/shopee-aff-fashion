#!/usr/bin/env bash
# Readiness check for this repository. Prints OK / FAIL / WARN per item and exits 1 if anything FAILs.
#   bash setup/check.sh            # everything
#   bash setup/check.sh --no-chrome  # skip the browser checks
cd "$(dirname "$0")/.."
NODE="$HOME/.local/opt/node/bin/node"
NPM="$HOME/.local/opt/node/bin/npm"
CDP=http://127.0.0.1:9333
fail=0
ok()   { printf '  OK    %s\n' "$*"; }
bad()  { printf '  FAIL  %s\n' "$*"; fail=1; }
warn() { printf '  WARN  %s\n' "$*"; }

echo "== system"
case "$(uname -s)" in MINGW*|MSYS*) ok "running in Git Bash on Windows";; *) bad "this checkout is set up for native Windows: run it in Git Bash";; esac
for c in git curl; do command -v $c >/dev/null && ok "$c" || bad "$c not installed"; done
{ python3 -c "" || python -c ""; } >/dev/null 2>&1 && ok "python" || bad "Python 3 not installed"
[ -x "$NODE" ] && ok "node $("$NODE" -v) at ~/.local/opt/node" || bad "Node missing at ~/.local/opt/node/bin/node"
[ -x "$NPM" ] || bad "npm missing at ~/.local/opt/node/bin/npm"

echo "== dependencies"
[ -d node_modules/playwright-core ] && ok "playwright-core (root)" || bad "root npm install not done (playwright-core)"
[ -d remotion-promo/node_modules/remotion ] && ok "remotion-promo npm install" || bad "remotion-promo npm install not done"
if [ -x "$NODE" ] && [ -d remotion-promo/node_modules/remotion ]; then
  if (cd remotion-promo && PATH="$HOME/.local/opt/node/bin:$PATH" timeout 300 node_modules/.bin/remotion browser ensure >/tmp/remotion-browser.$$ 2>&1); then
    ok "Remotion headless browser"
  else
    bad "Remotion headless browser: $(tail -2 /tmp/remotion-browser.$$ | tr '\n' ' ')"
  fi
  rm -f /tmp/remotion-browser.$$
fi
[ -d remotion-promo/public ] && ok "remotion-promo/public exists" || bad "remotion-promo/public missing: mkdir remotion-promo/public"
[ -d remotion-promo/build ] && ok "Remotion bundle built" || warn "Remotion bundle not built yet (the pipeline builds it)"
PATH="$HOME/.local/opt/node/bin:$PATH" command -v chrome-devtools-mcp >/dev/null && ok "chrome-devtools-mcp" || bad "chrome-devtools-mcp not installed globally"
command -v claude >/dev/null && ok "claude CLI" || warn "claude CLI not on PATH"

echo "== configuration"
if [ -x "$NODE" ]; then
  tg=$("$NODE" .claude/skills/shopee-pipeline/scripts/telegram.mjs check 2>&1 | tail -1)
  case "$tg" in OK*) ok "Telegram: ${tg#OK }";; *) warn "Telegram not working (approval falls back to Claude Code): $tg";; esac
fi
if grep -rlE '\{\{(FB_PAGE_ID|FB_PAGE_NAME|CHROME_PROFILE)\}\}' .claude >/dev/null 2>&1; then
  bad "placeholders not filled: run setup/configure.sh"
else
  ok "placeholders filled ($( . setup/local.env 2>/dev/null; echo "page $FB_PAGE_ID / $FB_PAGE_NAME, profile $CHROME_PROFILE"))"
  ok "product filter: $( . setup/local.env 2>/dev/null; echo "keywords ${PRODUCT_KEYWORDS:-<any>}, min sold ${MIN_SOLD:-0}")"
fi
[ -x "$HOME/.local/bin/chrome-mcp-wsl" ] && ok "Chrome MCP launcher ~/.local/bin/chrome-mcp-wsl" || bad "Chrome MCP launcher not installed"
if command -v claude >/dev/null; then
  claude mcp get chrome >/dev/null 2>&1 && ok "MCP server 'chrome' registered in Claude Code" || bad "MCP server 'chrome' not registered (claude mcp add)"
fi

if [ "${1:-}" != "--no-chrome" ]; then
  echo "== browser"
  if v=$(curl -s --max-time 3 "$CDP/json/version"); then
    ok "Chrome debugging port 9333: $(grep -o '"Browser"[^,]*' <<<"$v")"
    if [ -x "$NODE" ] && [ -d node_modules/playwright-core ]; then
      logins=$("$NODE" setup/check_logins.mjs 2>&1); rc=$?
      printf '%s\n' "$logins"; [ $rc = 0 ] || fail=1
    else
      warn "login check skipped (needs Node and the root npm install)"
    fi
  else
    bad "nothing answers on $CDP: start Chrome with ~/.local/bin/chrome-mcp-wsl --start-only"
  fi
fi

echo
[ $fail = 0 ] && echo "READY" || echo "NOT READY: fix the FAIL lines above"
exit $fail
