#!/bin/bash
# Uploads this folder's saved commits to GitHub (origin = jpmanta/stag-hunt). Double-click to run.
cd "$(dirname "$0")"
git push origin main
echo; echo "Done. You can close this window."
