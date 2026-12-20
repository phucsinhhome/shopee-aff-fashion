#!/usr/bin/env bash
# Fill this checkout's placeholders with the user's own values and install the Chrome MCP launcher.
#
#   bash setup/configure.sh --page-id mypage.vn --page-name "My Page VN" \
#        --chrome-profile "Default" --chrome-user-data-dir 'C:\Users\me\ChromeClaude\User Data' \
#        [--chrome-exe "C:/Program Files/Google/Chrome/Application/chrome.exe"] \
#        [--product-keywords "váy, áo len, đồ ngủ"] [--min-sold 100]
#   bash setup/configure.sh            # re-apply the values saved in setup/local.env (e.g. after git pull)
#   bash setup/configure.sh --reset    # put the placeholders back (do this before committing skill changes)
#
# Placeholders: {{FB_PAGE_ID}} {{FB_PAGE_NAME}} {{CHROME_PROFILE}} in .claude/ files,
# plus {{CHROME_USER_DATA_DIR}} {{CHROME_EXE}} in setup/chrome-mcp-wsl.template.
# Values are saved in setup/local.env, which git ignores.
#
# Product filter (optional, read by the shopee-affiliate-product grabber on every run):
#   --product-keywords  comma- or semicolon-separated Shopee search keywords; each fetch uses one of them at random.
#                       Pass "" to clear (then any product can be picked).
#   --min-sold          skip offers with fewer total sales than this (0 = no minimum).
set -euo pipefail
cd "$(dirname "$0")/.."
ENV_FILE=setup/local.env
LAUNCHER="$HOME/.local/bin/chrome-mcp-wsl"
# Windows: "python3" is usually the Microsoft Store stub, so use the first one that really runs.
PY=""
for c in python3 python; do "$c" -c "" >/dev/null 2>&1 && { PY=$c; break; }; done
[ -n "$PY" ] || { echo "Python 3 not found" >&2; exit 1; }
export PYTHONUTF8=1

FB_PAGE_ID="" FB_PAGE_NAME="" CHROME_PROFILE="" CHROME_USER_DATA_DIR="" CHROME_EXE="" PRODUCT_KEYWORDS="" MIN_SOLD="" RESET=0
[ -f "$ENV_FILE" ] && . "$ENV_FILE"
while [ $# -gt 0 ]; do
  case "$1" in
    --page-id) FB_PAGE_ID="$2"; shift 2 ;;
    --page-name) FB_PAGE_NAME="$2"; shift 2 ;;
    --chrome-profile) CHROME_PROFILE="$2"; shift 2 ;;
    --chrome-user-data-dir) CHROME_USER_DATA_DIR="$2"; shift 2 ;;
    --chrome-exe) CHROME_EXE="$2"; shift 2 ;;
    --product-keywords) PRODUCT_KEYWORDS="$2"; shift 2 ;;
    --min-sold) MIN_SOLD="$2"; shift 2 ;;
    --reset) RESET=1; shift ;;
    *) echo "unknown option: $1" >&2; exit 2 ;;
  esac
done
: "${CHROME_EXE:=C:/Program Files/Google/Chrome/Application/chrome.exe}"
: "${MIN_SOLD:=0}"
case "$MIN_SOLD" in ''|*[!0-9]*) echo "--min-sold must be a whole number, got: $MIN_SOLD" >&2; exit 2 ;; esac
case "$PRODUCT_KEYWORDS" in *$'\n'*|*'{{'*) echo "bad value for --product-keywords" >&2; exit 2 ;; esac

export FB_PAGE_ID FB_PAGE_NAME CHROME_PROFILE CHROME_USER_DATA_DIR CHROME_EXE RESET

"$PY" - <<'PY'
import os, pathlib, re, sys
keys = ["FB_PAGE_ID", "FB_PAGE_NAME", "CHROME_PROFILE"]
vals = {k: os.environ[k] for k in keys}
reset = os.environ["RESET"] == "1"

missing = [k for k in keys if not vals[k]]
if missing:
    sys.exit(f"missing values: {', '.join(missing)} (pass them as options; see the top of this script)")
if not re.fullmatch(r"[A-Za-z0-9.]+", vals["FB_PAGE_ID"]):
    sys.exit(f"--page-id must be the id from the page URL (letters, digits, dots), got: {vals['FB_PAGE_ID']!r}")
for k in ("FB_PAGE_NAME", "CHROME_PROFILE"):
    if "{{" in vals[k] or "\n" in vals[k]:
        sys.exit(f"bad value for {k}")

files = [p for p in pathlib.Path(".claude").rglob("*") if p.is_file() and p.suffix in {".md", ".mjs", ".sh", ".js", ".json"}]
changed = 0
for p in files:
    s = p.read_text(encoding="utf-8")
    t = s
    for k in keys:
        if reset:
            # Longest, most specific values only: a value that is a common word would also hit unrelated text.
            if len(vals[k]) < 4 or vals[k] in {"Default", "Profile"}:
                if vals[k] in t:
                    print(f"warning: not resetting {k}={vals[k]!r} in {p}: too generic; fix by hand if needed", file=sys.stderr)
                continue
            t = t.replace(vals[k], "{{" + k + "}}")
        else:
            t = t.replace("{{" + k + "}}", vals[k])
    if t != s:
        p.write_text(t, encoding="utf-8", newline="\n")
        changed += 1
print(f"{'reset' if reset else 'configured'} {changed} file(s) under .claude/")

left = [str(p) for p in files if re.search(r"\{\{(FB_PAGE_ID|FB_PAGE_NAME|CHROME_PROFILE)\}\}", p.read_text(encoding="utf-8"))]
if not reset and left:
    sys.exit("placeholders still present in: " + ", ".join(left))
PY

[ "$RESET" = 1 ] && exit 0

# Single quotes unless the value has one (e.g. a page named "Mia's Closet"); then double quotes with \ " $ ` escaped.
q() { case "$1" in *"'"*) local v=${1//\\/\\\\}; v=${v//\"/\\\"}; v=${v//\$/\\\$}; v=${v//\`/\\\`}; printf '"%s"' "$v" ;; *) printf "'%s'" "$1" ;; esac; }
{
  echo "# Written by setup/configure.sh. Not committed (see .gitignore)."
  for k in FB_PAGE_ID FB_PAGE_NAME CHROME_PROFILE CHROME_USER_DATA_DIR CHROME_EXE PRODUCT_KEYWORDS MIN_SOLD; do echo "$k=$(q "${!k}")"; done
} > "$ENV_FILE"
echo "saved values to $ENV_FILE"
echo "product filter: keywords=${PRODUCT_KEYWORDS:-<any>}, min sold=$MIN_SOLD"

if [ -z "$CHROME_USER_DATA_DIR" ]; then
  echo "no --chrome-user-data-dir: Chrome launcher not installed"
  exit 0
fi
mkdir -p "$(dirname "$LAUNCHER")"
tmp=$(mktemp)
"$PY" - "$tmp" <<'PY'
import os, sys, pathlib
s = pathlib.Path("setup/chrome-mcp-wsl.template").read_text(encoding="utf-8")
for k in ["CHROME_PROFILE", "CHROME_USER_DATA_DIR", "CHROME_EXE"]:
    s = s.replace("{{" + k + "}}", os.environ[k])
pathlib.Path(sys.argv[1]).write_text(s, encoding="utf-8", newline="\n")
PY
if [ -f "$LAUNCHER" ] && ! cmp -s "$tmp" "$LAUNCHER"; then
  cp "$LAUNCHER" "$LAUNCHER.bak"
  echo "existing launcher saved as $LAUNCHER.bak"
fi
mv "$tmp" "$LAUNCHER"
chmod +x "$LAUNCHER"
echo "installed $LAUNCHER"
