# Digital Computer OS user manual

## What this project is

Digital Computer OS is a local-first simulated computer dashboard. It provides a virtual workspace, simulated processes, bounded backups, runtime diagnostics, and an optional read-only assistant. It does not expose your Android or Linux filesystem, does not provide a host shell, and does not claim that simulated telemetry represents physical hardware.

## Requirements

- Node.js 20 or newer.
- Git for installation or updates.
- A local terminal. Termux is supported by the repository scripts.

The application has no runtime npm dependencies. The simulator stores its state under the repository's ignored `data/` directory.

## Install and start

From a fresh checkout:

```sh
git clone https://github.com/mechristjesus-code/DigitalComputerOS-.git
cd DigitalComputerOS-
npm run check
npm test
npm start
```

For Termux:

```sh
bash scripts/install-termux.sh https://github.com/mechristjesus-code/DigitalComputerOS-.git
bash scripts/start-termux.sh
```

The default listener is `http://127.0.0.1:3000`. The first start creates `data/access-token` with restrictive permissions and prints the token once. Treat it as a private local credential; never commit or paste it into an issue.

## Configuration and diagnostics

Use environment variables when needed:

```sh
PORT=3100 HOST=127.0.0.1 npm start
```

Run the portable diagnostic without starting the server:

```sh
node scripts/diagnose.mjs
# or
npm run diagnose
```

The diagnostic checks the Node.js version, port, binding, loopback safety, and actionable Linux/Termux recommendations. A non-loopback binding is intentionally reported as a warning because it can expose the local dashboard to other devices.

## Unlocking the dashboard

Open the displayed local URL, enter the device token, and unlock. The server exchanges the device token for a short-lived signed session token. API routes require that session. The server throttles repeated failed unlock attempts and never returns the device token from status, diagnostics, health, or backup routes.

If the token is lost, stop the server, remove `data/access-token`, and start again locally to generate a new one. This invalidates access for anyone who had the old token. Do not perform this while another trusted session needs the existing token.

## Workspace and processes

The workspace is virtual. File paths must be absolute virtual paths such as `/projects/notes.txt`; traversal, directories, control characters, oversized files, and the protected `/readme.txt` are rejected. The workspace is bounded to 100 files and 32 KB per file.

The process panel controls only the approved simulator catalog. Core processes cannot be stopped. The safe terminal accepts a small command vocabulary such as `help`, `status`, `process list`, `process start ID`, `process stop ID`, `files list`, and `clear`; it never invokes a host shell.

## Backups and restore

Use the dashboard backup action or the authenticated backup endpoint to export a JSON backup. New exports use envelope schema 2. The on-disk simulator state remains schema 1 for compatibility.

Before a restore, the dashboard performs a non-mutating preview. It reports the source schema, target schema, migration name, file count, process count, byte total, and warnings. Schema 1 backups use the named `schema-1-to-schema-2` migration; unknown timestamps remain `null` rather than being invented. Confirm only after reviewing the preview.

Restore rejects malformed JSON, unsupported schema versions, traversal paths, invalid metadata, oversized files, and file-count violations before replacing state. Backups do not contain the device token.

## Runtime status and activity

The status card shows safe metadata such as simulated mode, PID, start time, Node support, host/port, and loopback state. It does not show host metrics, environment variables, credentials, or virtual-file contents. Activity entries are bounded and non-sensitive.

## Validated data-only plugins (v0.4)

The registry accepts reviewed JSON manifests only. The current fixture includes a read-only workspace summary and explicit Notes process suggestions. A plugin can provide metadata, read-only cards, and typed intent suggestions. It cannot load JavaScript, run commands, access host files, make network calls, read secrets, or return HTML.

The developer contract is documented in [PLUGIN-MANIFEST-SPEC.md](PLUGIN-MANIFEST-SPEC.md). The design is documented in [V0.4-PLUGIN-REGISTRY-DESIGN.md](V0.4-PLUGIN-REGISTRY-DESIGN.md). Runtime plugin enablement should not be assumed until the registry implementation and its integration tests are released.

A plugin suggestion is only a proposal. The dashboard displays the exact simulated intent and asks for confirmation. The server requires the confirmation flag, matches the request to the registered suggestion, and passes it through a kernel-owned typed-intent validator before changing a simulated process. Do not install or auto-import arbitrary files under `plugins/`.

## Security and maintenance checks

Before committing changes:

```sh
npm run check
npm test
npm run check:all
npm audit --omit=dev --audit-level=low
git diff --check
```

Review changed workflows and manifests for new permissions, dependencies, URLs, secrets, shell execution, and dynamic imports. Keep the repository's local-first safety boundary intact.

## Troubleshooting

- **Port already in use:** choose another valid `PORT`, then rerun `npm run diagnose`.
- **Unsafe binding warning:** use `HOST=127.0.0.1` unless you intentionally understand the network exposure.
- **Invalid token:** use the token generated for this checkout, not a backup or another installation.
- **State reset unexpectedly:** inspect the server log and confirm that `data/system.json` is writable; malformed state is rejected and replaced with a fresh simulator state.
- **Restore rejected:** run the dashboard preview and correct the reported schema, path, metadata, size, or file-count issue; do not bypass validation.
