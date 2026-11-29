#!/data/data/com.termux/files/usr/bin/bash
set -euo pipefail
DEFAULT_REPO="https://github.com/mechristjesus-code/DigitalComputerOS-.git"
DEFAULT_BRANCH="feat/ai-context-gateway"
REPO_URL="${1:-${DCOS_REPO_URL:-$DEFAULT_REPO}}"
BRANCH="${DCOS_BRANCH:-$DEFAULT_BRANCH}"
DEST="${2:-${DCOS_HOME:-$HOME/DigitalComputerOS}}"
command -v pkg >/dev/null 2>&1 || { echo "Termux required. On Linux, install Node.js 20+ and Git." >&2; exit 1; }
pkg update -y
pkg install -y nodejs-lts git
node -e 'if(Number(process.versions.node.split(".")[0])<20){console.error("Node.js 20+ required");process.exit(1)}'
if [ -d "$DEST/.git" ]; then
  REMOTE_URL="$(git -C "$DEST" remote get-url origin)"
  if [ "$REMOTE_URL" != "$REPO_URL" ]; then
    echo "Existing checkout has a different origin; refusing to update it." >&2
    exit 1
  fi
  CURRENT_BRANCH="$(git -C "$DEST" branch --show-current)"
  if [ "$CURRENT_BRANCH" != "$BRANCH" ]; then
    echo "Existing checkout is on '$CURRENT_BRANCH', not '$BRANCH'; refusing to switch branches." >&2
    exit 1
  fi
  if [ -n "$(git -C "$DEST" status --porcelain)" ]; then
    echo "Existing checkout has local changes; back them up and update it manually." >&2
    exit 1
  fi
  git -C "$DEST" pull --ff-only origin "$BRANCH"
elif [ -e "$DEST" ]; then
  echo "Destination exists but is not a Git repo: $DEST" >&2
  exit 1
else
  git clone --branch "$BRANCH" --single-branch "$REPO_URL" "$DEST"
fi
mkdir -p "$DEST/data"
chmod 700 "$DEST/data"
if [ ! -s "$DEST/data/access-token" ]; then
  node -e 'process.stdout.write(require("node:crypto").randomBytes(32).toString("base64url"))' > "$DEST/data/access-token"
  chmod 600 "$DEST/data/access-token"
fi
printf 'Installed at %s\nToken saved privately at %s/data/access-token\nStart: bash "%s/scripts/start-termux.sh"\n' "$DEST" "$DEST" "$DEST"
