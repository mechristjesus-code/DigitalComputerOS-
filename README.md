# Digital Computer OS

A portable digital-computer simulator and web control desk for Android Termux and persistent cloud hosting. The Node.js host runs the web service; the repository itself is not a running cloud computer. CPU/RAM/process allocations are simulated, and the terminal runs only predefined simulator commands. The virtual file manager edits app-owned text files, not arbitrary Android or host files.

## Current development target: v1.0.0 preview

The v0.5 development branch adds a read-only modular architecture catalog across computer, operating system, virtual machine, server, desktop, storage, and AI layers. It distinguishes implemented simulator features from planned components; it does not claim to provide a physical kernel, real VM, database server, remote access, or autonomous AI agents.

The control deck includes a responsive virtual file manager, safe allowlisted terminal, simulated process manager, searchable app launcher with pinned/recent apps and internal simulated windows, optional read-only status assistant, workspace lock control, backup import/export, process and file filtering, explicit virtual paths for new files, and a versioned `/api/health` endpoint. The baseline `/readme.txt` remains protected. All metrics and files remain simulated or workspace-local, and the server never executes a host shell.

See the [v0.3 upgrade notes](docs/V0.3-UPGRADES.md) for delivered changes and verification details. The [v0.4 roadmap](docs/V0.4-ROADMAP.md) defines the next feature sequence, acceptance criteria, and explicit safety non-goals.

The v0.4 slices are implemented incrementally but not released: atomic virtual-file rename, metadata, unsaved-edit protection, activity filtering, runtime status, versioned backup migration with restore preview, and portability diagnostics. See [Workspace quality](docs/V0.4-WORKSPACE-QUALITY.md), [v0.4 operations](docs/V0.4-OPERATIONS.md), and the [v0.4 roadmap](docs/V0.4-ROADMAP.md). The [user manual](docs/USER-MANUAL.md), [plugin registry design](docs/V0.4-PLUGIN-REGISTRY-DESIGN.md), [plugin manifest specification](docs/PLUGIN-MANIFEST-SPEC.md), and [v0.4 security audit](docs/V0.4-SECURITY-AUDIT.md) document the next extension slice and its review boundaries.
The repository also includes a conservative GitHub developer-workflow baseline: a Node.js Codespace, Copilot instructions and setup steps, CodeQL and dependency review, Dependabot, issue forms, path labels, and tag-driven release notes. See [GitHub automation](docs/GITHUB-AUTOMATION.md) and the [GitHub platform integration map](docs/GITHUB-PLATFORM-MAP.md) for the exact enabled, configured, and owner-controlled capabilities. These workflows never read device state or publish tokens.

## v1.1 Recovery Manager and dashboard

The v1.1 Recovery Manager composes a read-only integrity audit, restore preview, and SHA-256 staging manifest. It never writes, restores, deletes, or overwrites files. Use `node scripts/recovery-manager.mjs BACKUP.json CURRENT-STATE.json --root .` to print a report. The Master Control Center's Recovery Review page can inspect that JSON locally without uploading it or performing recovery actions.

See [Recovery Manager](docs/V1.1-RECOVERY-MANAGER.md) and [Recovery Review dashboard](docs/V1.1-RECOVERY-DASHBOARD.md).

## Repository structure

```text
DigitalComputerOS/
├── server.mjs                 # HTTP server, API authentication and routes
├── package.json               # zero-dependency Node app commands
├── Dockerfile                 # non-root cloud container with persistent data volume and health check
├── docker-compose.yml         # self-hosted deployment with named persistent volume
├── render.yaml                # Render Blueprint; paid single-instance persistent service
├── LICENSE
├── README.md
├── plan.md                    # design and implementation architecture
├── TODO.md                    # delivery outcomes
├── data/
│   ├── .gitkeep               # tracked empty placeholder
│   ├── access-token           # generated private device token; ignored by Git
│   ├── system.json            # virtual machine state; ignored by Git
│   └── server.log / server.pid # local runtime files; ignored by Git
├── lib/
│   ├── computer-core.mjs      # mock processes, simulated telemetry, virtual files/backup
│   ├── resource-model.mjs     # bounded read-only simulated CPU/memory/storage accounting
│   ├── host-diagnostics.mjs   # opt-in, privacy-bounded real Node host diagnostics
│   ├── snapshot-store.mjs     # bounded local snapshot history with SHA-256 verification
│   └── runtime-diagnostics.mjs # safe Node/host/port portability checks
├── public/
│   ├── index.html             # desktop shell and modules
│   ├── app.js                 # terminal, files, dashboard and session unlock
│   ├── styles.css             # responsive Amber Terminal design
│   ├── favicon.svg
│   └── manus-routes.json
├── .devcontainer/
│   └── devcontainer.json        # Node.js 22 Codespaces configuration
├── .github/
│   ├── copilot-instructions.md  # repository safety and validation guidance
│   ├── dependabot.yml           # npm, Docker, and Actions update schedule
│   ├── ISSUE_TEMPLATE/          # structured bug and feature intake
│   └── workflows/               # CI, security, Copilot, labeling, release
├── test/
│   ├── core.test.mjs           # isolated Node test suite
│   ├── resource-model.test.mjs # simulated resource accounting tests
│   └── snapshot-store.test.mjs # snapshot integrity, retention, and validation tests
├── plugins/
│   └── README.md               # safe plugin and AI module interface guide
└── scripts/
    ├── install-termux.sh      # installs packages and clones/updates GitHub repo
    ├── start-termux.sh        # launches on loopback and records PID/log
    ├── stop-termux.sh          # stops the launcher-managed process
    ├── backup-state.sh         # local-only rotating data backups
    ├── make-fixture-backup.mjs # CI fixture, never reads phone data
    └── diagnose.mjs            # portable runtime diagnostic command
```

## Clone and run on Android with Termux

Install Termux from its official distribution. Open Termux and run these commands, replacing the example GitHub URL with your repository's HTTPS clone URL:

```sh
pkg update -y
pkg install -y git
bash -c "$(curl -fsSL https://raw.githubusercontent.com/YOUR_GITHUB_USERNAME/YOUR_REPOSITORY/main/scripts/install-termux.sh)" -- https://github.com/YOUR_GITHUB_USERNAME/YOUR_REPOSITORY.git
```

Or clone first and run the local installer (recommended; it lets you review the script):

```sh
pkg update -y
pkg install -y git
 git clone https://github.com/YOUR_GITHUB_USERNAME/YOUR_REPOSITORY.git ~/DigitalComputerOS
cd ~/DigitalComputerOS
bash scripts/install-termux.sh https://github.com/YOUR_GITHUB_USERNAME/YOUR_REPOSITORY.git
bash scripts/start-termux.sh
```

`install-termux.sh` installs `nodejs-lts` and Git in Termux, clones a new checkout or fast-forward-updates an existing checkout, creates a private `data/access-token`, and prints the token once for first unlock. Keep it private; it grants access to your virtual workspace and simulator APIs. Then open `http://127.0.0.1:3000` in the Android browser and paste that token into the unlock gate. Stop with:

```sh
bash ~/DigitalComputerOS/scripts/stop-termux.sh
```

The default listener is loopback-only and cannot be reached by other devices. Android may suspend background services; Termux is not an always-on host. Do not configure public port-forwarding. For updates, run `git pull --ff-only` in the clone, then start again. The runtime token and workspace JSON stay out of Git.

### Installer behavior and configuration

Script form: `bash scripts/install-termux.sh <github-clone-url> [destination]`. You may set `DCOS_REPO_URL` and `DCOS_HOME` instead of passing those arguments. A default placeholder URL is deliberately rejected, so replace `YOUR_GITHUB_USERNAME`/`YOUR_REPOSITORY`. The first run creates the checkout; repeat runs update it with a fast-forward-only pull. It refuses to overwrite an unrelated existing directory.

`PORT=3000` is the default. Change it for a one-session run with `PORT=3100 bash scripts/start-termux.sh`; bind stays `127.0.0.1`. Avoid setting `HOST=0.0.0.0` without adding HTTPS, authentication controls and a reviewed firewall. API routes require the per-install access token; login exchanges it for a 12-hour browser-session token held in session storage. A session remains valid through server restarts as long as its device token remains unchanged and the session has not expired. Reset a lost token by stopping the app and replacing `data/access-token` with a new random token, then restart and unlock again. Back up workspace data using the dashboard export; an OS backup is not committed into Git. New exports use backup schema 2; imports still accept schema 1 through the named `schema-1-to-schema-2` migration and show a bounded restore preview before confirmation. Run `npm run diagnose` before starting to check Node.js, port, and binding safety without printing secrets.

## GitHub Actions: tests and backups

`.github/workflows/ci.yml` runs on pushes to `main`, pull requests, and manual dispatch. It checks Node syntax, runs `npm test`, and uploads a seven-day artifact named `dcos-simulator-fixture-*`. `npm test` exercises process behavior, path confinement, safe terminal commands, capability sharing, backup migration/preview, HTTP authentication/throttling/request limits, and backup import/export inside a temporary directory. `npm run check:all` runs the complete local gate, including a disposable fixture backup.

**Important:** GitHub-hosted Actions cannot reach into your Android phone or Termux private app storage. The artifact is a disposable clean test fixture, not a backup of your phone's live state. Do not commit `data/system.json` or `data/access-token`, and do not use a workflow to push personal simulator state into the repository. For actual device state, run `bash scripts/backup-state.sh`; it writes mode-0600 copies under ignored `backups/` and retains the latest 14. You can run this on demand or schedule it with a Termux-compatible scheduler while Termux is awake. Android may suspend jobs; periodically copy an encrypted backup to storage you control. Never put the access token in an Actions artifact.

To inspect the workflow in GitHub, open **Actions → Simulator CI and fixture backup**. After pushing, every main-branch update and PR runs the tests automatically. The upload step provides a downloadable *fixture only* artifact under that workflow run.

## Writing custom plugins and AI agent modules

The present kernel is a simulation. v0.4 now loads one reviewed JSON data-only registry from [`plugins/registry.json`](plugins/registry.json) and exposes it through an authenticated endpoint and dashboard panel. See [`plugins/README.md`](plugins/README.md) and the [plugin manifest specification](docs/PLUGIN-MANIFEST-SPEC.md). The registry provides bounded cards and typed suggestions; the kernel validates every intent and the UI requires confirmation. There is still no JavaScript plugin loader. Never `eval` plugin code, scan/import arbitrary files, run shell commands, accept unrestricted paths, or expose environment secrets. Node modules are not sandboxed merely because they are called plugins.

AI modules should be status explainers or constrained planners. Give them only minimized simulator metrics, no tools for shell/filesystem/network/process actions, and no token or file content. Validate structured output against an allowlist, show any action proposal to the user, and require confirmation before the core applies it. The current optional assistant only explains status; it has no tool loop or mutation capability. The v0.4 plugin registry design remains data-only and is not a runtime JavaScript loader.

## Simulator boundary and safety

Only `help`, `status`, `process list`, `process start ID`, `process stop ID`, and `files list` are accepted by the virtual terminal. The server never invokes a host shell. File paths are confined to a virtual namespace, text files have size/count limits, JSON bodies are bounded, and access tokens/session signatures protect state, process, file, backup and assistant APIs. AI assistance is optional and only works when the host injects a supported server-side credential; no AI key belongs in browser code, Git, or chat.

The included container configuration binds `0.0.0.0` for managed hosting. Private site visibility does not automatically gate `/api/*`. Before public deployment, configure secure persistent token provisioning, TLS, rate limiting, backup persistence and an explicit production security review. Never publish a local device token or runtime data file.

## Persistent cloud deployment

The project now includes a production container, Docker Compose configuration, and a Render Blueprint. The cloud runtime can keep the virtual workspace and verified snapshot history on a persistent data volume across container restarts. Production startup requires a private access token; the Render Blueprint generates one and disables automatic deploys. The cloud service still runs the simulator: its terminal is not a host shell and its CPU/RAM/process values are not physical hardware telemetry.

**Render uses a paid Starter service plus a persistent disk.** Review current provider pricing before creating it. No cloud service is deployed by a GitHub commit. For setup, token handling, backups, and the self-hosted Docker option, read [Cloud deployment and persistent runtime](docs/CLOUD-DEPLOYMENT.md).

For production, set `DCOS_DATA_DIR` to a persistent mounted volume. Both the server's authentication token storage and the virtual computer state/snapshot store use that directory. Local Termux defaults remain under the repository's ignored `data/` folder. The production runtime refuses to start without a provisioned access token of at least 32 bytes.

## License

MIT; see `LICENSE`.

## v0.6 modular service registry

The authenticated `GET /api/services` endpoint exposes a validated service catalog and dependency graph for the Dashboard API, virtual workspace, and simulated network adapter. The existing `/api/state` service array remains compatible with the dashboard. This registry is descriptive metadata, not a host daemon manager. See [v0.6 service registry notes](docs/V0.6-SERVICE-REGISTRY.md).

## v0.5 modular architecture

The authenticated endpoint `GET /api/architecture` returns a bounded, read-only catalog for seven layers: Computer, Operating System, Virtual Machine, Server, Desktop, Storage, and AI. Every component is marked `available` or `planned`, with an explicit description of what exists in this simulator. The catalog is descriptive metadata only; it does not load modules dynamically, execute plugins, grant host access, create users, expose remote networking, or turn simulated CPU/RAM into hardware telemetry.

### Safe Termux staged upgrade

From the existing checkout, run `npm run upgrade:termux` or `bash scripts/upgrade-termux.sh`. The script requires a clean Git working tree and the `main` branch, creates a local Git bundle and simulator-state backup before fetching, fast-forwards only, and runs `npm run check:all`. If validation fails, it resets tracked code to the previous commit; the backup remains available under `~/.dcos-upgrade-backups/`. It does not delete or replace the private device token or working data directory. Review the script before running it and keep a separate copy of important personal files.


## v0.7 simulated resource model

The authenticated `GET /api/resources` endpoint adds a read-only resource projection: four virtual CPU cores, a 2,048 MB simulated memory capacity, a 1 GiB virtual workspace capacity, and per-process allocation summaries. These values are generated from simulator state only; they are not Android or host hardware measurements. The endpoint does not inspect host metrics, run shell commands, or change simulator state. Existing state and backup formats remain unchanged. See [v0.7 resource model notes](docs/V0.7-RESOURCE-MODEL.md).


## v0.8 opt-in host diagnostics

The authenticated `GET /api/host/diagnostics` endpoint reports a small on-demand snapshot of the machine running Node.js: platform identifier, CPU architecture, Node.js version/support, logical core count, total/free/used memory, and uptime. This is real host/runtime information and is separate from the simulated `GET /api/resources` model. It is evaluated only when requested; there is no background polling. The response excludes hostname, username, paths, environment variables, network addresses, device identifiers, process listings, and file contents. On Android, Node may identify the platform as `linux`; this endpoint does not claim Android-specific hardware discovery. See [v0.8 host diagnostics notes](docs/V0.8-HOST-DIAGNOSTICS.md).


## v0.9 verified virtual snapshots

The authenticated snapshot API adds local point-in-time history without changing existing backup schema 1 or 2. Create a snapshot with `POST /api/snapshots`, list history with `GET /api/snapshots`, and inspect a non-mutating restore preview with `POST /api/snapshots/preview` and a snapshot ID. A restore requires `confirmRestore: true` plus the exact SHA-256 digest returned by preview. The core serializes the pre-restore safety snapshot and restore as one operation, preventing intervening workspace writes from being lost. The local `data/snapshots/` store retains the newest 10 snapshots, each up to 5 MiB, and reports corrupted entries as invalid while blocking their restore. SHA-256 detects payload changes but is not a digital signature against an attacker who can rewrite both data and digest. No snapshot is uploaded or synced. See [v0.9 verified snapshot notes](docs/V0.9-VERIFIED-SNAPSHOTS.md).


## v1.0 Master Control Center preview

A separate phone-responsive control surface is available at `/control-center.html`. It adds pages for overview, simulated computer resources, process/app controls, the virtual file manager, safe terminal, backup and verified snapshots, runtime/network diagnostics, service catalog, read-only AI assistant, architecture, security boundaries, automation status, updates, and browser settings. The existing desktop remains available at `/` and now links to the new page. The control center reuses existing authenticated APIs and adds no server routes or npm runtime dependencies. See [v1.0 Master Control Center documentation](docs/V1.0-CONTROL-CENTER.md).

The interface does not provide a host shell, arbitrary Android filesystem access, Wi-Fi controls, physical hardware control, service-daemon management, in-browser Git operations, or a local automation scheduler. Features that are not implemented are labeled as planned or unavailable. CPU, memory, processes, and virtual storage remain simulator values.
