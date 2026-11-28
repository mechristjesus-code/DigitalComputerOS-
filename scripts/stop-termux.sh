#!/data/data/com.termux/files/usr/bin/bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PID_FILE="$ROOT/data/server.pid"
if [ ! -f "$PID_FILE" ]; then echo "No PID file found. Server may not be running."; exit 0; fi
PID="$(cat "$PID_FILE")"
case "$PID" in ''|*[!0-9]*) echo "Invalid PID file; remove it manually after checking the running processes." >&2; exit 1;; esac
if kill -0 "$PID" 2>/dev/null; then kill "$PID"; echo "Stopped Digital Computer OS (PID $PID)."; else echo "Server process was not running."; fi
rm -f "$PID_FILE"
