#!/data/data/com.termux/files/usr/bin/bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PID_FILE="$ROOT/data/server.pid"
LOG_FILE="$ROOT/data/server.log"
cd "$ROOT"
if [ -f "$PID_FILE" ] && kill -0 "$(cat "$PID_FILE")" 2>/dev/null; then echo "Already running (PID $(cat "$PID_FILE"))."; exit 0; fi
HOST="${HOST:-127.0.0.1}" PORT="${PORT:-3000}" nohup node server.mjs >>"$LOG_FILE" 2>&1 &
PID=$!
printf '%s\n' "$PID" > "$PID_FILE"
for _ in $(seq 1 30); do
  if ! kill -0 "$PID" 2>/dev/null; then echo "Server did not start. Check $LOG_FILE" >&2; rm -f "$PID_FILE"; exit 1; fi
  if node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 3000) + '/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"; then
    echo "Digital Computer OS is running at http://127.0.0.1:${PORT:-3000} (PID $PID)."; exit 0
  fi
  sleep 1
done
echo "Server started but health check timed out. Check $LOG_FILE" >&2
