#!/usr/bin/env bash
# Daily Facebook schedule, run by Windows Task Scheduler (see scheduler/install_tasks.ps1 and scheduler/README.md).
#
#   bash scheduler/run.sh prepare        05:30: grab today's products, make the videos, ask for approval on Telegram
#   bash scheduler/run.sh slot HH:MM     at each post time: post the next approved video (does nothing if HH:MM isn't a slot today)
#   bash scheduler/run.sh summary        23:00: send the day's report to Telegram
#
# Logs: data/schedule/logs/<date>.log
set -uo pipefail
cd "$(dirname "$0")/.."
export PATH="$HOME/.local/opt/node/bin:$HOME/.local/bin:$PATH"
for d in "$LOCALAPPDATA"/Microsoft/WinGet/Packages/Anthropic.ClaudeCode_*; do [ -d "$d" ] && PATH="$d:$PATH"; done
export PYTHONUTF8=1
NODE="$HOME/.local/opt/node/bin/node"
TG=".claude/skills/shopee-pipeline/scripts/telegram.mjs"
S="$NODE scheduler/schedule.mjs"
DATE=$(date +%F)
mkdir -p data/schedule/logs
LOG="data/schedule/logs/$DATE.log"
exec >>"$LOG" 2>&1
log() { echo "[$(date '+%F %T')] $*"; }
log "start: $*"
tg() { "$NODE" "$TG" send "$1" >/dev/null 2>&1 || log "telegram send failed"; }

# Only one Claude run at a time: they share one Chrome. Wait up to 45 min for the lock.
LOCK=data/schedule/.lock
lock() {
  for i in $(seq 1 270); do mkdir "$LOCK" 2>/dev/null && { echo $$ >"$LOCK/pid"; trap 'rm -rf "$LOCK"' EXIT; return 0; }; sleep 10; done
  log "lock still held after 45 min (pid $(cat "$LOCK/pid" 2>/dev/null)); giving up"; return 1
}
chrome() { ~/.local/bin/chrome-mcp-wsl --start-only || { tg "⚠️ Không mở được Chrome tự động (cổng 9333). Lịch đăng $1 bị bỏ qua."; return 1; }; }

# Unattended Claude: no one can answer permission prompts, so the tools the pipeline needs are allowed up front.
TOOLS="Bash Read Write Edit Glob Grep Agent Skill WebSearch WebFetch ToolSearch mcp__chrome"
UNATTENDED="This is an unattended scheduled run: nobody is at the computer. Never use AskUserQuestion and never wait for an answer in chat.
Launch subagents in the foreground (several in one message run in parallel). If Shopee blocks the product grab, don't alert and wait:
send one line with telegram.mjs send, keep the folders already saved, and continue."

case "${1:-}" in
  prepare)
    lock || exit 1
    SLOTS=$($S count); CARRY=$($S carryover "$DATE"); N=$(( SLOTS > CARRY ? SLOTS - CARRY : 0 ))
    W=$("$NODE" -e "console.log(require('./scheduler/schedule.json').video_workers || 1)")
    log "prepare: $SLOTS posts today at $($S slots | tr '\n' ' '); $CARRY carried over from earlier days; grabbing $N"
    if [ "$N" -gt 0 ]; then
      chrome "chuẩn bị" || exit 1
      claude -p --permission-mode auto --allowedTools $TOOLS -- \
        "/shopee-pipeline count=$N platforms=facebook workers=$W until=video

$UNATTENDED" || log "claude prepare exited $?"
    fi
    mapfile -t C < <($S candidates)
    if [ ${#C[@]} -eq 0 ]; then
      if [ "$CARRY" -gt 0 ]; then tg "Lịch đăng Facebook hôm nay: $($S slots | paste -sd ' ' -). Đăng $CARRY video đã duyệt từ hôm trước, không có video mới cần duyệt."; log "only carried-over videos today"; exit 0; fi
      tg "⚠️ Hôm nay không có video nào sẵn sàng để đăng (xem log $LOG)."; log "no candidates"; exit 1
    fi
    T=$($S approval-timeout)
    log "asking approval for ${#C[@]} folder(s), timeout ${T}s"
    rm -rf "$LOCK"; trap - EXIT   # don't block slots while waiting for the user
    EXTRA=""; [ "$CARRY" -gt 0 ] && EXTRA=" $CARRY video đã duyệt từ hôm trước sẽ đăng trước."
    tg "Lịch đăng Facebook hôm nay: $($S slots | paste -sd ' ' -).$EXTRA Duyệt ${#C[@]} video bên dưới trước $(date -d "+$T sec" +%H:%M). Video duyệt mà chưa đến lượt sẽ đăng vào ngày sau."
    "$NODE" "$TG" ask --platforms "$("$NODE" -e "console.log(require('./scheduler/schedule.json').platforms)")" \
      --timeout "$T" --out "data/schedule/$DATE.approval.json" "${C[@]}" || { log "approval failed"; tg "⚠️ Gửi yêu cầu duyệt thất bại, hôm nay chỉ đăng video đã duyệt từ hôm trước (nếu có)."; exit 1; }
    ;;
  slot)
    T="${2:?slot time HH:MM}"
    $S slots | grep -qx "$T" || exit 0
    lock || { tg "⚠️ Khung $T bị bỏ qua: lượt đăng trước vẫn đang chạy."; exit 1; }
    F=$($S next "$DATE") || { log "slot $T: nothing approved left"; exit 0; }
    log "slot $T: posting $F"
    chrome "$T" || exit 1
    claude -p --agent facebook_poster --permission-mode auto --allowedTools $TOOLS -- \
      "Post this approved product as a Facebook Reel. The user approved it on Telegram (data/schedule/$DATE.approval.json), so the confirmation is done.
Folder: $F
$UNATTENDED" || log "claude post exited $?"
    if $S posted "$F"; then log "slot $T: posted"
    else log "slot $T: NOT posted"; tg "⚠️ Khung $T: đăng thất bại cho \"$(basename "$F" | cut -d_ -f2- | cut -c1-60)\". Không tự đăng lại để tránh trùng; xem log $LOG."; fi
    ;;
  summary)
    tg "$($S summary "$DATE")"
    ;;
  *) echo "usage: run.sh prepare | slot HH:MM | summary" >&2; exit 2 ;;
esac
