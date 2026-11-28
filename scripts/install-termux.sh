#!/data/data/com.termux/files/usr/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
command -v node >/dev/null 2>&1 || { echo "Node.js is required. Install it with: pkg install nodejs-lts" >&2; exit 1; }
major="$(node -p 'Number(process.versions.node.split(".")[0])')"
if [ "$major" -lt 20 ]; then echo "Node.js 20 or newer is required; found $(node --version)." >&2; exit 1; fi
mkdir -p data
chmod 700 data
printf 'Digital Computer OS ready. Run: bash scripts/start-termux.sh\n'
