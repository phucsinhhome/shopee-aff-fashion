#!/usr/bin/env bash
# Check the 4 social post files and the music suggestion (music.json) of one or more product folders.
# Usage: bash check_social.sh "<product folder>" ["<product folder>" ...]
# Windows: "python3" is often the Microsoft Store stub, so use the first Python that really runs, in UTF-8 mode.
PY=""
for c in python3 python "py -3"; do $c -c "" >/dev/null 2>&1 && { PY=$c; break; }; done
export PYTHONUTF8=1
fail=0
for dir in "$@"; do
  out="$dir/output"
  link=$(grep -o 'https://s.shopee.vn/[A-Za-z0-9]*' "$dir/metadata.md" | head -1)
  echo "== $(basename "$dir")  ($link)"
  for f in facebook_caption facebook_comment tiktok_caption tiktok_comment; do
    p="$out/$f.md"
    [ -s "$p" ] || { echo "  FAIL $f.md missing or empty"; fail=1; continue; }
    txt=$(cat "$p")
    probs=()
    case $f in
      *_comment) grep -qF "$link" <<<"$txt" || probs+=("affiliate link missing") ;;
      *_caption) grep -q 'http' <<<"$txt" && probs+=("caption contains a URL") ;;
    esac
    case $f in
      facebook_caption) grep -qi '#tiepthilienket' <<<"$txt" || probs+=("no #tiepthilienket disclosure tag") ;;
      tiktok_caption) grep -qi '#quangcao' <<<"$txt" || probs+=("no #quangcao disclosure tag") ;;
      *_comment) grep -qiE 'affiliate|tiếp thị liên kết|hoa hồng' <<<"$txt" && probs+=("comment talks about affiliate/commission") ;;
    esac
    # Tone (social-posts.md): no price, no buying push, no first-hand use claims.
    price=$(sed -E 's/đánh giá//gI; s/[0-9][0-9.,]*[[:space:]]?(k|nghìn|ngàn|triệu)\+?[[:space:]]*(người|lượt|đơn|đã bán|bạn|chị em|khách)//gI' <<<"$txt" | grep -oiE '[0-9][0-9.,]*[[:space:]]?(₫|đ|k|nghìn|ngàn|triệu)([^[:alpha:]]|$)|₫[0-9]|giá|giảm|sale|voucher|deal' | sort -u | paste -sd, -)
    [ -n "$price" ] && probs+=("mentions price: $price")
    push=$(grep -oiE 'mua ngay|chốt đơn|đặt hàng|link mua|săn ngay|inbox|order|mua đi' <<<"$txt" | sort -u | paste -sd, -)
    [ -n "$push" ] && probs+=("buying push: $push")
    fake=$(grep -oiE 'mình (đã )?(mua|mặc thử|dùng|xài|mặc) (về|rồi|thử|được)|mua về mặc' <<<"$txt" | sort -u | paste -sd, -)
    [ -n "$fake" ] && probs+=("first-hand claim: $fake")
    tags=$(grep -oE '#[[:alnum:]_]+' <<<"$txt" | wc -l)
    [ "$f" = facebook_caption ] && { [ "$tags" -ge 3 ] && [ "$tags" -le 5 ] || probs+=("hashtags=$tags (want 3-5)"); }
    [ "$f" = tiktok_caption ] && { [ "$tags" -ge 4 ] && [ "$tags" -le 6 ] || probs+=("hashtags=$tags (want 4-6)"); }
    len=$(printf %s "$txt" | wc -m)
    [ "$f" = tiktok_caption ] && [ "$len" -gt 300 ] && probs+=("length=$len (>300)")
    bad=$(grep -oiE 'rẻ nhất|tốt nhất|số 1|duy nhất|gợi cảm|sexy|quyến rũ|nóng bỏng|like nếu|share để|tag [0-9]|\*\*' <<<"$txt" | sort -u | paste -sd, -)
    [ -n "$bad" ] && probs+=("banned: $bad")
    if [ ${#probs[@]} -eq 0 ]; then echo "  ok   $f.md ($len chars, $tags tags)"; else echo "  FAIL $f.md: ${probs[*]}"; fail=1; fi
  done
  # Music suggestion for the poster (searched in Facebook's "Add music"; the video itself is silent).
  m="$out/music.json"
  if [ ! -s "$m" ]; then echo "  FAIL music.json missing or empty"; fail=1
  elif [ -z "$PY" ]; then echo "  FAIL music.json: no working Python 3 (python3, python or py -3)"; fail=1
  elif mres=$($PY -c 'import json,sys
d=json.load(open(sys.argv[1],encoding="utf-8"))
assert isinstance(d.get("mood"),str) and d["mood"].strip(), "mood missing"
songs=d.get("songs")
assert isinstance(songs,list) and 1<=len(songs)<=4, "songs must be a list of 1-4 items"
for x in songs:
    assert isinstance(x,dict) and str(x.get("title","")).strip() and str(x.get("artist","")).strip(), "each song needs title and artist"
import os,re,unicodedata
tp=os.path.join(os.path.dirname(os.path.abspath(sys.argv[2])),"trending_songs.json")
if os.path.exists(tp):
    n=lambda t: re.sub(r"[\W_]+"," ",re.sub(r"\(.*?\)"," ",unicodedata.normalize("NFC",str(t).lower()))).strip()
    pool={n(x.get("title")) for x in json.load(open(tp,encoding="utf-8")).get("songs",[]) if x.get("lang")=="vi" and x.get("energy") in ("fast","fun")}
    off=[x["title"] for x in songs if n(x["title"]) not in pool]
    assert not off, "not from the fast/fun Vietnamese pool (run pick_songs.mjs): "+", ".join(off)
q=d.get("queries")
assert isinstance(q,list) and 1<=len(q)<=4 and all(isinstance(x,str) and x.strip() for x in q), "queries must be 1-4 non-empty strings"
print(len(songs), "songs, first:", songs[0]["title"].strip()[:30], "-", songs[0]["artist"].strip()[:20])' "$m" "$dir" 2>&1); then echo "  ok   music.json ($mres)"
  else echo "  FAIL music.json: $(tail -1 <<<"$mres")"; fail=1; fi
done
exit $fail
