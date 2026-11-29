#!/data/data/com.termux/files/usr/bin/bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd -P)"
PID_FILE="$ROOT/data/server.pid"; LOG_FILE="$ROOT/data/server.log"
cd "$ROOT"; mkdir -p data; chmod 700 data
if [ ! -s data/access-token ]; then echo "No device token. Run scripts/install-termux.sh <GitHub URL> first." >&2; exit 1; fi
is_dcos_server() {
  local pid="$1" process_cwd process_args
  process_cwd="$(cd "/proc/$pid/cwd" 2>/dev/null && pwd -P)" || return 1
  process_args="$(tr '\0' ' ' < "/proc/$pid/cmdline" 2>/dev/null)" || return 1
  [ "$process_cwd" = "$ROOT" ] && [[ "$process_args" == *node*server.mjs* ]]
}
if [ -f "$PID_FILE" ]; then
  PID="$(cat "$PID_FILE")"
  case "$PID" in ''|*[!0-9]*|0|1) echo "Invalid PID file; inspect it before starting." >&2; exit 1;; esac
  if kill -0 "$PID" 2>/dev/null; then
    if is_dcos_server "$PID"; then echo "Already running (PID $PID)."; exit 0; fi
    echo "PID file refers to a different process; refusing to start." >&2; exit 1
  fi
  rm -f "$PID_FILE"
fi
HOST="${HOST:-127.0.0.1}" PORT="${PORT:-3000}" nohup node server.mjs >>"$LOG_FILE" 2>&1 &
PID=$!; printf '%s\n' "$PID" > "$PID_FILE"
for _ in $(seq 1 25); do if ! kill -0 "$PID" 2>/dev/null; then echo "Startup failed; see $LOG_FILE" >&2; rm -f "$PID_FILE"; exit 1; fi; if curl -fsS "http://127.0.0.1:${PORT:-3000}/api/health" >/dev/null 2>&1; then echo "Digital Computer OS: http://127.0.0.1:${PORT:-3000}"; echo "Browser token: cat '$ROOT/data/access-token'"; exit 0; fi; sleep 1; done
echo "Health check timed out; see $LOG_FILE" >&2; exit 1
