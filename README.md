# Digital Computer OS

A portable, local-first **computer simulator and control dashboard**. The repository is a blueprint that you run on a host; GitHub itself does not provide a persistent computer.

## Honest capability boundary

This first release simulates computer concepts. CPU and memory figures are illustrative. The process manager operates mock simulator processes, the network panel describes the local application and simulated loopback, and the virtual workspace is JSON-backed application data—not Android shared storage or an arbitrary host filesystem. The safe command interpreter accepts only predefined simulator actions. It cannot execute a shell, install software, control Android, or create a hardware virtual machine. The optional AI assistant is described in the roadmap; this portable standalone build does not send data to an AI provider.

## Run locally

Requires Node.js 20 or newer. From the repository root:

```sh
npm start
```

Open `http://127.0.0.1:3000`. Set `PORT` to change the port. To bind another interface explicitly, set `HOST=0.0.0.0`; do this only on a trusted network and only after adding authentication and reviewing the threat model. Do not expose an unauthenticated instance to the public internet.

No npm runtime dependencies are required. The app uses Node's built-in HTTP and filesystem modules. State is created at `data/system.json` and excluded from Git. Export backups from the dashboard; importing replaces the current simulated workspace.

## Android / Termux

Install Termux from its official source, then install Node.js and Git:

```sh
pkg update
pkg install nodejs-lts git
```

Clone your repository and enter its directory, or transfer the project folder to Termux. Then run:

```sh
bash scripts/install-termux.sh
bash scripts/start-termux.sh
```

Open `http://127.0.0.1:3000` in the phone browser. `bash scripts/stop-termux.sh` stops the process started by the script. Android may suspend background processes, especially under battery optimization; this is not an always-on server. The script binds to loopback by default. For access from another device on your private Wi-Fi, you must deliberately choose a LAN bind and configure network controls; do not use public port forwarding.

## Safe simulator commands

The command API only accepts: `help`, `status`, `process list`, `process start ID`, `process stop ID`, `files list`, and `clear`. `ID` is checked against a fixed app catalog or known optional service. Arbitrary paths, shell syntax, pipes, scripts, and operating-system commands are never executed. Core simulated services cannot be stopped.

The API is intended for trusted local use. There is no account/login system in this starter; do not deploy it publicly or treat loopback as sufficient protection when changing `HOST`. The server limits JSON request bodies and virtual files. The optional backup import is validated and limited to 2 MB at the UI.

## Repository layout

```text
server.mjs                Node HTTP server and allowlisted JSON API
lib/computer-core.mjs     simulator state, process catalog and virtual files
public/                   dashboard, JavaScript, CSS, route manifest, favicon
scripts/                  Termux lifecycle scripts
 data/                     runtime JSON state (ignored by Git)
Dockerfile                 container deployment starter
```

## Staged upgrade path

1. **Starter simulator (current):** local dashboard, mock resources/processes, safe command interpreter, virtual JSON workspace, backup/restore, and Termux lifecycle scripts.
2. **Portable service console:** add explicitly configured service health checks, authentication, and platform-specific persistent storage before allowing non-loopback access.
3. **Optional AI explainer:** wire a server-side provider integration with explicit consent, bounded status-only context, rate limits, and no agent tools or command execution.
4. **Real compute or virtualization:** integrate a separately provisioned host or hypervisor only when its privileges, isolation, network exposure, and persistent storage are deliberately configured. This repository alone cannot supply those resources.

## GitHub

Create an empty repository on GitHub, then use the standard Git commands to add it as a remote and push the project. Keep `.env`, `data/system.json`, backup exports, tokens, and keys out of commits. This project does not need a GitHub token to run.

## License

MIT; see `LICENSE`.
