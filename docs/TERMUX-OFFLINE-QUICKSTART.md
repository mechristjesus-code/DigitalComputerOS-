# Offline Termux Quick Start

This guide checks out the DigitalComputerOS source from GitHub and runs the simulator on the same Android phone. It is not an APK or a static browser-only app: the Node.js server must remain running in Termux while the browser uses the local dashboard. The commands below use the public `feat/ai-context-gateway` branch.

## Clone and prepare once

In Termux, install Git and clone the feature branch:

```sh
pkg update -y
pkg install -y git
git clone --branch feat/ai-context-gateway --single-branch \
  https://github.com/mechristjesus-code/DigitalComputerOS-.git \
  ~/DigitalComputerOS
cd ~/DigitalComputerOS
bash scripts/install-termux.sh
node --version
```

The installer installs Node.js 20+, creates a private device token once, and defaults to the same feature branch. This repository is public, so GitHub sign-in is not required for cloning. The initial clone and Termux package setup need Internet; once installed, the simulator/dashboard runs locally without it. No `npm install` is required.

## Start locally

```sh
cd ~/DigitalComputerOS
bash scripts/start-termux.sh
```

The server defaults to `127.0.0.1:3000`, so it is reachable from the browser on this phone only. Leave this Termux session running. In Android's browser, open `http://127.0.0.1:3000`, unlock with the private token shown only by running `cat data/access-token` locally in Termux, and open the Companion page at `http://127.0.0.1:3000/companion.html` for the dashboard.

The launcher keeps the server running in the background. Stop it with `bash scripts/stop-termux.sh`. Do not change `HOST` to `0.0.0.0` or expose this local service through port forwarding.

## Offline limits and privacy

- The system overview, process/service catalog, and context projection are simulated app data. They are not Android CPU/RAM, host diagnostics, or phone telemetry.
- The local simulator and dashboard work without a provider. AI chat responses require a separately configured server-side provider and network access; provider keys must never be placed in browser code or committed files.
- The access token and workspace data live under `data/`. Keep the token private and back up `data/` separately. Runtime data is ignored by Git and excluded from the source ZIP.
- Android may suspend Termux when the app is backgrounded or the phone is in power-saving mode. This is a local handset app, not an always-on Gateway host.
- The app is not an OpenClaw Gateway. Android's OpenClaw integration is a companion node; direct Gateway hosting in Termux is unverified/experimental. See [the OpenClaw integration roadmap](OPENCLAW-INTEGRATION-ROADMAP.md).

## Updating from GitHub

Stop the background server with `bash scripts/stop-termux.sh`, then update the clean checkout:

```sh
cd ~/DigitalComputerOS
git status --short
git pull --ff-only origin feat/ai-context-gateway
bash scripts/start-termux.sh
```

The installer also updates this branch when rerun, but refuses to switch branches, overwrite local edits, or update a checkout with a different origin. The private `data/` folder is ignored by Git and remains on the phone during a fast-forward update. Back it up separately; never commit or share the access token.
