#!/bin/zsh
set -eu
cd "${0:A:h}"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
url=http://127.0.0.1:5173/
label=local.pocketbank.demo
ready() {
  curl --max-time 2 -fs "$url" | grep -q '<title>PocketBank'
}
if ! ready; then
  mkdir -p .local
  log="$PWD/.local/demo.log"
  if ! launchctl list "$label" >/dev/null 2>&1; then
    launchctl submit -l "$label" -o "$log" -e "$log" -- "$(command -v node)" "$PWD/server/dev.js"
  fi
  for attempt in {1..30}; do
    ready && break
    sleep 0.5
  done
  if ! ready; then
    echo "PocketBank se nepodařilo spustit. Zkontrolujte PostgreSQL a port 5173."
    tail -20 "$log"
    exit 1
  fi
fi
open -a "Google Chrome" "$url" || open "$url"
