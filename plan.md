# Digital Computer OS — Plan

## Product and architecture

Build a portable personal digital-computer control center as a plain Node.js application with a browser UI and JSON-backed simulator. The repository is an installation blueprint; CPU, RAM, OS, processes, and network panels are explicitly simulated and do not provide a hypervisor, kernel, or unrestricted host shell. Keep the first release free of npm runtime dependencies and usable on Termux.

The Node server exposes a small allowlisted HTTP API and serves the UI. Persistent state is stored only in a repository-local data file; the browser uses a virtual workspace model rather than arbitrary filesystem access. API routes support system status, a short list of predefined terminal actions, virtual files, backup export/import, and optional AI explanations. The AI route may call Manus's server-side built-in LLM proxy when its injected credentials are present; it will expose no key to the browser, accept only a bounded user question and fixed status context, and have no tools or command execution. Outside Manus, the assistant reports that the platform AI integration is unavailable until configured.

## Main project structure

- `server.mjs`: Node built-in HTTP server, static asset delivery, API routing, bounded JSON request parsing, and safe error handling.
- `lib/computer-core.mjs`: simulated machine state, process allowlist, status snapshots, terminal command interpreter, and virtual filesystem validation.
- `public/index.html`: accessible single-page dashboard shell.
- `public/app.js`: dashboard interactions, polling, process/file controls, safe terminal console, backup actions, and assistant chat.
- `public/styles.css`: responsive Amber Terminal visual system using warm amber on aubergine, readable mono headings, and calm compact status layouts.
- `data/system.json`: runtime-created persistent simulator state, excluded from Git; `data/.gitkeep` keeps the directory present.
- `scripts/install-termux.sh`, `scripts/start-termux.sh`, `scripts/stop-termux.sh`: Termux setup and process controls, defaulting to loopback access.
- `README.md`: capabilities, limitations, security notes, desktop and Termux setup, configuration, backups, and staged upgrade guidance.
- `Dockerfile`, `.gitignore`, `LICENSE`, `package.json`, and `public/manus-routes.json`: portable packaging, clean data/secrets handling, metadata, and build/runtime support.

## Design system

**Design Movement:** Amber Terminal, as selected in the approved Blueprint: a warm maker-lab interface, not a military or literal operating-system imitation.

**Core Principles:** Legible at phone widths; make simulated-vs-real boundaries clear; keep the system state inspectable; constrain every action to an explicit allowlist.

**Color Philosophy:** Deep aubergine surfaces convey a focused workbench, while amber denotes attention and active computation. Muted gray-green secondary text keeps dense status information readable.

**Layout Paradigm:** A narrow left navigation rail on desktop and compact top navigation on mobile, paired with a broad work surface. Prioritize a system overview, then a flexible set of process, files, terminal, and assistant panels rather than a generic centered landing page.

**Signature Elements:** Amber instrument ticks and status dots; thin warm-gray separators; a small geometric “DC” mark resembling two linked modules.

**Interaction Philosophy:** Every action gives immediate, plain-language feedback. State changes use clear buttons and confirmations only where destructive. Terminal input maps to predefined actions, and unrecognized input explains its restricted command set.

**Animation:** Brief, low-motion status transitions and a restrained CPU meter shimmer. Respect `prefers-reduced-motion`; never imply real hardware execution with cinematic effects.

**Typography System:** Space Grotesk for titles and IBM Plex Mono/system monospace for terminal and telemetry, with system fallbacks and no network font dependency. Use tabular numerals for metrics.

**Brand Essence:** A portable simulator and safe control panel for people building their own digital environment; practical, transparent, curious.

**Brand Voice:** Concise, steady, explicit about what is simulated. Example lines: “The machine is simulated. Your files stay in this workspace.” “Run an approved action; nothing here executes a host shell.”

**Wordmark & Logo:** `DC / OS` with a two-square interlock mark, made in CSS/SVG so it has no external asset dependency.

**Signature Brand Color:** Warm signal amber `#F2B84B`.

## Safety and deployment

Bind to loopback by default for local/Termux runs. Honor `PORT` and `HOST` for managed hosting, with explicit docs that a public deployment needs authentication and durable private storage before enabling user files or privileged actions. The application never runs arbitrary commands, evaluates user code, accepts unrestricted paths, or exposes environment variables. Apply request-size limits, file-size limits, endpoint allowlists, and safe JSON responses. Do not add a simulated metric label that implies measurement of actual CPU/RAM; show real host facts only as explicitly labeled process uptime/status where appropriate.
