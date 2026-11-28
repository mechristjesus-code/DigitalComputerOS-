#!/data/data/com.termux/files/usr/bin/bash
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
SOURCE="$ROOT/data/system.json"
DEST="${DCOS_BACKUP_DIR:-$ROOT/backups}"
if [ ! -f "$SOURCE" ]; then echo "No virtual state file exists yet: $SOURCE"; exit 0; fi
mkdir -p "$DEST"; chmod 700 "$DEST"
NAME="system-$(date -u +%Y%m%dT%H%M%SZ).json"
cp "$SOURCE" "$DEST/$NAME"; chmod 600 "$DEST/$NAME"
find "$DEST" -type f -name 'system-*.json' -printf '%T@ %p\n' | sort -rn | awk 'NR>14 {sub(/^[^ ]+ /, ""); print}' | while IFS= read -r old; do rm -f -- "$old"; done
echo "Created private local simulator backup: $DEST/$NAME"
