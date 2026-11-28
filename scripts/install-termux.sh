#!/data/data/com.termux/files/usr/bin/bash
set -euo pipefail
DEFAULT_REPO="https://github.com/YOUR_GITHUB_USERNAME/digital-computer-os.git"
REPO_URL="${1:-${DCOS_REPO_URL:-$DEFAULT_REPO}}"
DEST="${2:-${DCOS_HOME:-$HOME/DigitalComputerOS}}"
command -v pkg >/dev/null 2>&1 || { echo "Termux required. On Linux, install Node.js 20+ and Git." >&2; exit 1; }
if [ "$REPO_URL" = "$DEFAULT_REPO" ]; then echo "Usage: bash install-termux.sh https://github.com/YOUR_NAME/YOUR_REPO.git [folder]"; exit 2; fi
pkg update -y
pkg install -y nodejs-lts git
node -e 'if(Number(process.versions.node.split(".")[0])<20){console.error("Node.js 20+ required");process.exit(1)}'
if [ -d "$DEST/.git" ]; then git -C "$DEST" pull --ff-only; elif [ -e "$DEST" ]; then echo "Destination exists but is not a Git repo: $DEST" >&2; exit 1; else git clone "$REPO_URL" "$DEST"; fi
mkdir -p "$DEST/data"; chmod 700 "$DEST/data"
if [ ! -s "$DEST/data/access-token" ]; then node -e 'process.stdout.write(require("node:crypto").randomBytes(32).toString("base64url"))' > "$DEST/data/access-token"; chmod 600 "$DEST/data/access-token"; fi
printf 'Installed at %s\nDevice token (keep private): ' "$DEST"; cat "$DEST/data/access-token"
printf '\nStart: bash "%s/scripts/start-termux.sh"\n' "$DEST"
