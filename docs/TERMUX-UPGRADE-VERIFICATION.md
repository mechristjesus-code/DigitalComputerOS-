# Termux Upgrade and Verification Guide

This guide updates an existing checkout safely. It does not create a second installation or discard local changes.

## 1. Inspect first
```bash
cd ~/projects/DigitalComputerOS- || exit 1
git status --short
git branch --show-current
git log -1 --oneline
```

If local changes are shown, stop and review them. Do not reset, clean, or overwrite them.

## 2. Fast-forward update
Proceed only with a clean working tree:
```bash
git fetch origin
git pull --ff-only origin main
npm ci
npm run check:all
```

## 3. Access token
Keep the token local and private. If the project requires a token and none exists, create one using the project's documented setup flow. Do not paste tokens into chats, issue trackers, or commits.

## 4. Start
Use the project's Termux start script:
```bash
bash scripts/start-termux.sh
```

Then open the local control center at `http://127.0.0.1:3000/control-center.html` if that is the configured port.

## 5. Report results
Record the commit SHA and test outcome. Do not report tests as passing unless they actually complete successfully.
