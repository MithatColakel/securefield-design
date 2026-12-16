#!/usr/bin/env bash
# Refresh this review copy from a commit on the design-system branch of SecureField.
# The update runs in steps. Each picture part ends within one agent run (VPN-1986).
#
#   tools/update.sh <SecureField checkout> <commit>   1. prepare: copy, check, build viewer/data.json, clear shots/
#   tools/update.sh --status                          2. list the parts and the pictures each still needs
#   tools/update.sh --part <name>                     3. shoot one part (run each part in its own run)
#   tools/update.sh --publish "<commit message>"      4. only when every part is done: check, commit, push main
#
# Parts: ds (Design System cards), screens-iphone, screens-ipad, screens-mac,
#        paywalls-iphone, paywalls-ipad, paywalls-mac (one per canvas page; --status shows the list).
# A part writes each picture to a temporary file and renames it when it is complete. A picture that exists is
# not shot again. So a part that stops (run time ended) continues from its last saved picture when you run the
# same --part command again, and a done part costs nothing. A part also stops by itself after
# SHOOT_MAX_MINUTES (default 20) and says how many pictures are left; run the same command in the next run.
# --publish refuses while any part has pictures left, so the page is never published half-made.
#
# Copies only the published folders: design-canvas/project (screen canvas), design-paywalls/project and
# design-paywalls/assets (paywall canvas), design-system/project (Design System page).
# Stops if a copied file names the other app or a person, holds a secret or personal data, or loads from an Apple host.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
export PLAYWRIGHT_BROWSERS_PATH="${PLAYWRIGHT_BROWSERS_PATH:-/opt/ms-playwright}"
shoot() { node "$ROOT/tools/shoot.cjs" "$@"; }

case "${1:-}" in
  --status) shoot --status; exit ;;
  --part) [ -n "${2:-}" ] || { echo "usage: tools/update.sh --part <name>" >&2; exit 2; }
    shoot --part "$2"; exit ;;
  --publish) MSG="${2:?usage: tools/update.sh --publish \"<commit message>\"}"
    if ! shoot --status; then echo "STOP: parts are left. Shoot them first; nothing published." >&2; exit 1; fi
    find "$ROOT/shots" -name '*.tmp' -delete
    python3 "$ROOT/tools/check_public.py" "$ROOT"
    git -C "$ROOT" add -A
    git -C "$ROOT" commit -q -m "$MSG"
    git -C "$ROOT" push origin main
    echo "Published. Check the live page in 1-2 minutes."; exit ;;
  ""|-*) echo "usage: see the top of tools/update.sh" >&2; exit 2 ;;
esac

SRC="$1"; COMMIT="$2"
PATHS=()
for p in design-canvas/project design-paywalls/project design-paywalls/assets design-system/project; do
  if [ -n "$(git -C "$SRC" ls-tree -d --name-only "$COMMIT" -- "$p")" ]; then PATHS+=("$p"); fi
done
for p in design-canvas/project design-paywalls/project design-system/project; do
  case " ${PATHS[*]} " in *" $p "*) ;; *) echo "STOP: $p is missing at $COMMIT" >&2; exit 1 ;; esac
done
rm -rf "$ROOT/design-canvas" "$ROOT/design-paywalls" "$ROOT/design-system" "$ROOT/shots"
git -C "$SRC" archive "$COMMIT" "${PATHS[@]}" | tar -x -C "$ROOT"
# Public page (board, 2026-11-15): no other app, no person, no secret, no personal data, no Apple host.
python3 "$ROOT/tools/check_public.py" "$ROOT"
# Claude Design supplies support.js on claude.ai; a normal browser needs no script.
for d in design-canvas/project design-paywalls/project; do
  printf '/* Placeholder: Claude Design provides support.js on claude.ai. The frames need no script in a normal browser. */\n' > "$ROOT/$d/support.js"
done
# Keep the review copy out of search engines.
find "$ROOT/design-canvas" "$ROOT/design-paywalls" "$ROOT/design-system" -name '*.html' -exec sed -i '0,/<meta charset="utf-8">/s//<meta charset="utf-8">\n<meta name="robots" content="noindex,nofollow">/' {} +
python3 "$ROOT/tools/build_data.py" "$(git -C "$SRC" rev-parse --short "$COMMIT")"
shoot --status || true
echo "Prepared. Shoot each part with tools/update.sh --part <name> (one part per run), then tools/update.sh --publish."
