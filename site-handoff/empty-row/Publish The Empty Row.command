#!/bin/bash
# Dec 15, 2026: publishes the new essay "The Empty Row" (TEDxMIT, serendipity). Jonathan: "Can you add this essay to my
# website and publish it?" The man he met stays anonymous. Made by Claude.
cd "$(dirname "$0")" || exit 1
fail() { echo; echo "Nothing was published. Tell Claude what this window says."; exit 1; }
START=$(ls -t worker/worker-*.js 2>/dev/null | head -1)
NEW=worker/worker-2026-12-15-2130-empty-row.js
[ -n "$START" ] || { echo "No snapshot in worker/"; fail; }
[ -f "$NEW" ] && { echo "$NEW already exists. Already published?"; fail; }
echo "Starting from $START"
echo "1. Making the new version..."
python3 tools/patch-2026-12-15-empty-row.py "$START" "$NEW" || fail
echo "2. Publishing (deploy.sh checks the live site still matches $START)..."
if bash ./deploy.sh "$START" "$NEW"; then
  sleep 3
  curl -s "https://jonathanmanta.com/essays/the-empty-row?x=$RANDOM$RANDOM" | grep -q "<h1>The Empty Row</h1>" && echo "Live: the essay page is up." || echo "Check: the live page does not show the essay yet."
  curl -s "https://jonathanmanta.com/now?x=$RANDOM$RANDOM" | grep -q 'href="/essays/the-empty-row"' && echo "Live: /now lists it as the newest essay." || echo "Check: /now does not list it yet."
  mkdir -p essays && cp tools/the-empty-row.md essays/the-empty-row.md
  git add "$NEW" tools/patch-2026-12-15-empty-row.py tools/the-empty-row.md essays/the-empty-row.md "Publish The Empty Row.command" && git commit -m "Dec 15: new essay The Empty Row (TEDxMIT, serendipity)" >/dev/null
  echo; echo "Done. https://jonathanmanta.com/essays/the-empty-row"
  echo "You can close this window."
else
  fail
fi
