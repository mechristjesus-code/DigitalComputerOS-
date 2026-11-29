# Offline Termux Quick Start

This guide runs the DigitalComputerOS simulator from a downloaded source ZIP on the same Android phone. It is not an APK or a static browser-only app: the Node.js server must remain running in Termux while the browser uses the local dashboard.

## Download and prepare once

1. Download and extract the `DigitalComputerOS-ai-context-gateway.zip` bundle into a folder such as `~/apps/DigitalComputerOS-ai-context-gateway`.
2. If the ZIP is in Android shared storage, run `termux-setup-storage` once and approve the Android prompt. Then install the runtime tools while connected:

   ```sh
   pkg update -y
   pkg install -y nodejs-lts unzip
   ```

3. In Termux, enter the extracted project folder and check that Node.js is version 20 or newer:

   ```sh
   cd ~/apps/DigitalComputerOS-ai-context-gateway
   node --version
   ```

   This project has no npm runtime dependencies, so `npm install` is not required. The initial Termux package install and ZIP download need connectivity; after those are available, the simulator/dashboard can run locally without Internet.

## Start locally

Run these commands once for a first install, or skip token creation if `data/access-token` already exists:

```sh
cd ~/apps/DigitalComputerOS-ai-context-gateway
mkdir -p data
chmod 700 data
if [ ! -s data/access-token ]; then
  node -e 'process.stdout.write(require("node:crypto").randomBytes(32).toString("base64url"))' > data/access-token
  chmod 600 data/access-token
fi
node server.mjs
```

The server defaults to `127.0.0.1:3000`, so it is reachable from the browser on this phone only. Leave this Termux session running. In Android's browser, open `http://127.0.0.1:3000`, unlock with the private token from `cat data/access-token`, and open the Companion page at `http://127.0.0.1:3000/companion.html` for the dashboard.

Stop the foreground server with **Ctrl+C** in the Termux session. Do not change `HOST` to `0.0.0.0` or expose this local service through port forwarding.

## Offline limits and privacy

- The system overview, process/service catalog, and context projection are simulated app data. They are not Android CPU/RAM, host diagnostics, or phone telemetry.
- The local simulator and dashboard work without a provider. AI chat responses require a separately configured server-side provider and network access; provider keys must never be placed in browser code or committed files.
- The access token and workspace data live under `data/`. Keep the token private and keep a separate backup of `data/` before replacing or re-extracting application files. Do not include runtime data in the GitHub repository or share it with the ZIP.
- Android may suspend Termux when the app is backgrounded or the phone is in power-saving mode. This is a local handset app, not an always-on Gateway host.
- The app is not an OpenClaw Gateway. Android's OpenClaw integration is a companion node; direct Gateway hosting in Termux is unverified/experimental. See [the OpenClaw integration roadmap](OPENCLAW-INTEGRATION-ROADMAP.md).

## Updating the source

Download a new ZIP, stop the running server with Ctrl+C, and extract the new source into a separate folder. Preserve the existing `data/` folder and access token; do not replace it with the ZIP's empty data placeholder. After checking the new source and making a backup, copy only the required application files or choose a new code folder while retaining the same private data location through a deliberate `DCOS_DATA_DIR` setup. Do not run a blind overwrite of the existing app directory.
