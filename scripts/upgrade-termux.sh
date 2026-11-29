#!/data/data/com.termux/files/usr/bin/bash
# Safe staged fast-forward upgrade; user data and token are preserved.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
BACKUP_ROOT="${DCOS_UPGRADE_BACKUP_DIR:-$HOME/.dcos-upgrade-backups}"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
BACKUP_DIR="$BACKUP_ROOT/$STAMP"
BRANCH="$(git -C "$ROOT" branch --show-current)"
command -v git >/dev/null 2>&1 || { echo "Git is required." >&2; exit 1; }
command -v node >/dev/null 2>&1 || { echo "Node.js 20+ is required." >&2; exit 1; }
node -e 'if(Number(process.versions.node.split(".")[0])<20){console.error("Node.js 20+ required");process.exit(1)}'
git -C "$ROOT" rev-parse --is-inside-work-tree >/dev/null
[ "$BRANCH" = "main" ] || { echo "Refusing upgrade: checkout must be on main (current: $BRANCH)." >&2; exit 1; }
[ -z "$(git -C "$ROOT" status --porcelain)" ] || { echo "Refusing upgrade: working tree is not clean. Commit or back up your changes first." >&2; exit 1; }
mkdir -p "$BACKUP_DIR"; chmod 700 "$BACKUP_ROOT" "$BACKUP_DIR"
OLD_HEAD="$(git -C "$ROOT" rev-parse HEAD)"
git -C "$ROOT" bundle create "$BACKUP_DIR/repository.bundle" --all
if [ -f "$ROOT/data/system.json" ]; then cp "$ROOT/data/system.json" "$BACKUP_DIR/system.json"; chmod 600 "$BACKUP_DIR/system.json"; fi
if [ -f "$ROOT/data/access-token" ]; then cp "$ROOT/data/access-token" "$BACKUP_DIR/access-token"; chmod 600 "$BACKUP_DIR/access-token"; fi
printf "%s\n" "$OLD_HEAD" > "$BACKUP_DIR/previous-head.txt"; chmod 600 "$BACKUP_DIR/previous-head.txt"
git -C "$ROOT" fetch origin main
NEW_HEAD="$(git -C "$ROOT" rev-parse origin/main)"
if [ "$OLD_HEAD" = "$NEW_HEAD" ]; then echo "Already up to date. Backup: $BACKUP_DIR"; exit 0; fi
git -C "$ROOT" merge-base --is-ancestor "$OLD_HEAD" "$NEW_HEAD" || { echo "Refusing non-fast-forward update. No tracked files changed. Backup: $BACKUP_DIR" >&2; exit 1; }
git -C "$ROOT" merge --ff-only "$NEW_HEAD"
if (cd "$ROOT" && npm run check:all); then
  echo "Upgrade validated successfully."
  echo "Previous revision: $OLD_HEAD"
  echo "Current revision:  $(git -C "$ROOT" rev-parse HEAD)"
  echo "Recovery bundle and local state backup: $BACKUP_DIR"
else
  echo "Validation failed. Rolling tracked code back to $OLD_HEAD." >&2
  git -C "$ROOT" reset --hard "$OLD_HEAD"
  echo "Tracked code restored. User data and backup remain untouched: $BACKUP_DIR" >&2
  exit 1
fi
