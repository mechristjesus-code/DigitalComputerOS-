#!/data/data/com.termux/files/usr/bin/bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd -P)"
PID_FILE="$ROOT/data/server.pid"
if [ ! -f "$PID_FILE" ]; then echo "No PID file found. Server may not be running."; exit 0; fi
PID="$(cat "$PID_FILE")"
case "$PID" in ''|*[!0-9]*|0|1) echo "Invalid PID file; inspect it manually before continuing." >&2; exit 1;; esac
if kill -0 "$PID" 2>/dev/null; then
  PROCESS_CWD="$(cd "/proc/$PID/cwd" 2>/dev/null && pwd -P)" || PROCESS_CWD=""
  PROCESS_ARGS="$(tr '\0' ' ' < "/proc/$PID/cmdline" 2>/dev/null)" || PROCESS_ARGS=""
  if [ "$PROCESS_CWD" != "$ROOT" ] || [[ "$PROCESS_ARGS" != *node*server.mjs* ]]; then
    echo "PID $PID does not identify this checkout's Node server; refusing to signal it." >&2
    exit 1
  fi
  kill "$PID"
  echo "Stopped Digital Computer OS (PID $PID)."
else
  echo "Server process was not running; removing the stale PID file."
fi
rm -f "$PID_FILE"
