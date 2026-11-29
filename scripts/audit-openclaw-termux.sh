#!/data/data/com.termux/files/usr/bin/bash
# Read-only OpenClaw / DigitalComputerOS compatibility audit for Termux.
# Does not install, configure, start, stop, or modify anything.
set -u

section() { printf '\n===== %s =====\n' "$1"; }
have() { command -v "$1" >/dev/null 2>&1; }

section "PLATFORM"
printf 'uname: '; uname -a 2>/dev/null || true
printf 'HOME: %s\n' "${HOME:-unset}"
printf 'PREFIX: %s\n' "${PREFIX:-not-Termux}"
if have getprop; then
  printf 'Android release: '; getprop ro.build.version.release 2>/dev/null || true
  printf 'Android SDK: '; getprop ro.build.version.sdk 2>/dev/null || true
else
  printf 'Android properties: getprop unavailable\n'
fi
printf 'Termux package manager: '
if have pkg; then echo "available"; else echo "not detected"; fi

section "RUNTIME REQUIREMENTS"
printf 'Node: '; if have node; then node --version; else echo "not installed"; fi
printf 'npm: '; if have npm; then npm --version; else echo "not installed"; fi
printf 'Git: '; if have git; then git --version; else echo "not installed"; fi
printf 'OpenClaw CLI: '
if have openclaw; then
  openclaw --version 2>&1 | head -n 1
else
  echo "not installed"
fi
echo "Official OpenClaw docs currently require Node 24.22.1+ or 26.12.1+."
echo "Android is documented as a companion node, not a Gateway host."

section "ARCHITECTURE"
printf 'CPU architecture: '; uname -m 2>/dev/null || echo unknown
printf 'OS kernel: '; uname -s 2>/dev/null || echo unknown
if [ -n "${PREFIX:-}" ] && [ -d "$PREFIX" ]; then
  echo "Termux prefix: present"
else
  echo "Termux prefix: not confirmed"
fi
if [ -d "${HOME:-}/.openclaw" ]; then
  echo "OpenClaw state directory: exists (contents intentionally not inspected)"
else
  echo "OpenClaw state directory: absent"
fi

section "MEMORY"
if [ -r /proc/meminfo ]; then
  awk '/^(MemTotal|MemAvailable|SwapTotal|SwapFree):/ {print}' /proc/meminfo
else
  echo "/proc/meminfo unavailable"
fi

section "STORAGE"
if have df; then df -h "${HOME:-.}" 2>/dev/null || true; else echo "df unavailable"; fi

section "RELEVANT LISTENING PORTS"
for port in 3000 3100 8787 11434 18789 8080; do
  found=0
  if have lsof; then
    line="$(lsof -nP -iTCP:"$port" -sTCP:LISTEN 2>/dev/null | tail -n +2 | head -n 1)"
    if [ -n "$line" ]; then
      printf 'Port %s: LISTENING (%s)\n' "$port" "$(printf '%s\n' "$line" | awk '{print $1, $2}')"
      found=1
    fi
  elif have ss; then
    if ss -ltn 2>/dev/null | grep -Eq "[:.]$port([[:space:]]|$)"; then
      printf 'Port %s: LISTENING\n' "$port"
      found=1
    fi
  fi
  [ "$found" -eq 1 ] || printf 'Port %s: no listener detected (or inspection tool unavailable)\n' "$port"
done

section "DIGITALCOMPUTEROS CHECKOUT"
if have git && git -C "${HOME:-.}/projects/DigitalComputerOS-" rev-parse --show-toplevel >/dev/null 2>&1; then
  repo="${HOME}/projects/DigitalComputerOS-"
  printf 'Repository: %s\n' "$repo"
  printf 'Branch: '; git -C "$repo" branch --show-current 2>/dev/null || true
  printf 'HEAD: '; git -C "$repo" rev-parse --short HEAD 2>/dev/null || true
  echo "Working tree:"
  git -C "$repo" status --short 2>/dev/null || true
  printf 'PR #21 companion files: '
  for f in public/companion.html public/companion.css public/companion.js; do
    [ -f "$repo/$f" ] && printf '%s ' "$f"
  done
  printf '\n'
else
  echo "Expected checkout not found at ~/projects/DigitalComputerOS-."
fi

section "AUDIT RESULT"
echo "READ-ONLY AUDIT COMPLETE."
echo "No packages installed; no services started/stopped; no configuration or project files changed."
echo "This report does not prove OpenClaw Gateway support on Android/Termux."
echo "Review official platform support and the measured results before any compatibility experiment."
