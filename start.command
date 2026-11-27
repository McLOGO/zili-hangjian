#!/bin/bash
cd "$(dirname "$0")" || exit 1
PORT=8090
if lsof -nP -iTCP:$PORT -sTCP:LISTEN >/dev/null 2>&1; then
  open "http://127.0.0.1:$PORT"
  exit 0
fi
nohup python3 -m http.server "$PORT" --bind 127.0.0.1 >/tmp/zili-site.log 2>&1 &
disown
sleep 1
open "http://127.0.0.1:$PORT"
