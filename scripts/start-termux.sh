#!/data/data/com.termux/files/usr/bin/bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PID_FILE="$ROOT/data/server.pid"; LOG_FILE="$ROOT/data/server.log"
cd "$ROOT"; mkdir -p data; chmod 700 data
if [ ! -s data/access-token ]; then echo "No device token. Run scripts/install-termux.sh <GitHub URL> first." >&2; exit 1; fi
if [ -f "$PID_FILE" ] && kill -0 "$(cat "$PID_FILE")" 2>/dev/null; then echo "Already running (PID $(cat "$PID_FILE"))."; exit 0; fi
HOST="${HOST:-127.0.0.1}" PORT="${PORT:-3000}" nohup node server.mjs >>"$LOG_FILE" 2>&1 &
PID=$!; printf '%s\n' "$PID" > "$PID_FILE"
for _ in $(seq 1 25); do if ! kill -0 "$PID" 2>/dev/null; then echo "Startup failed; see $LOG_FILE" >&2; rm -f "$PID_FILE"; exit 1; fi; if curl -fsS "http://127.0.0.1:${PORT:-3000}/api/health" >/dev/null 2>&1; then echo "Digital Computer OS: http://127.0.0.1:${PORT:-3000}"; echo "Browser token: cat '$ROOT/data/access-token'"; exit 0; fi; sleep 1; done
echo "Health check timed out; see $LOG_FILE" >&2; exit 1
