#!/bin/sh
# Builds the Chrome version of Deckfall into dist/chrome.
#
# manifest.json targets Firefox. Chrome needs a service worker instead of
# background scripts, and its own side panel keys, which Firefox warns about,
# so this derives a Chrome manifest from the Firefox one.
set -eu
cd "$(dirname "$0")"

out=dist/chrome
rm -rf "$out"
mkdir -p "$out"
cp -R src "$out/src"
cp chrome/worker.js "$out/src/worker.js"

jq '
  del(.sidebar_action, .commands, .browser_specific_settings)
  | .background = { service_worker: "src/worker.js" }
  | .permissions += ["sidePanel"]
  | .side_panel = { default_path: "src/popup.html?panel" }
' manifest.json > "$out/manifest.json"

echo "Built $out"
