#!/usr/bin/env bash
set -euo pipefail
cd "$RUNNER_TEMP"
curl --fail --silent --show-error --retry 3 -o chrome.zip https://storage.googleapis.com/chrome-for-testing-public/159.0.8154.113/linux64/chrome-headless-shell-linux64.zip
unzip -q chrome.zip
./chrome-headless-shell-linux64/chrome-headless-shell --no-sandbox --disable-dev-shm-usage --enable-experimental-web-platform-features --enable-features=WebMCPTesting,WebMCP --remote-debugging-port=19482 --user-data-dir="$RUNNER_TEMP/search-profile" about:blank >chrome.log 2>&1 &
chrome_pid=$!
trap 'kill "$chrome_pid" 2>/dev/null || true' EXIT
curl --fail --silent --show-error --retry 15 --retry-connrefused --retry-delay 1 http://127.0.0.1:19482/json/version >/dev/null
status=0
node "$GITHUB_WORKSPACE/tests/search-transport-parity.mjs" "$1" || status=$?
if [[ "$status" == 75 ]]; then
  echo "Registration timed out. Rechecking once in a fresh tab."
  sleep 5
  node "$GITHUB_WORKSPACE/tests/search-transport-parity.mjs" "$1"
else
  exit "$status"
fi
