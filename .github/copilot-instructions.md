# Digital Computer OS repository instructions

## Project shape

This is a zero-runtime-dependency Node.js 20+ ES-module application. `server.mjs` owns the HTTP server, authentication, request limits, and routes. `lib/computer-core.mjs` owns the simulated state, virtual files, processes, bounded activity log, and backup validation. The browser UI is plain HTML/CSS/JavaScript under `public/`; tests use Node's built-in test runner under `test/`.

## Required validation

Run `npm run check` and `npm test` for every code change. If a change affects backups, run `npm run backup:fixture` and inspect the generated disposable fixture. For HTTP behavior, run the isolated integration tests and a local `/api/health` smoke check. Do not add runtime dependencies unless there is a clear benefit and the lockfile is updated.

## Safety contract

The product is a simulator, not a host-control shell. Never add arbitrary command execution, unrestricted Android/filesystem access, browser-side secrets, automatic plugin code execution, public-by-default binding, or claims that simulated telemetry is physical hardware. Virtual paths must stay confined to the virtual namespace; request bodies, file size, file count, and activity history remain bounded. Device tokens and runtime state belong under ignored `data/` paths and must never enter tests, artifacts, logs, documentation examples, or commits.

Plugins and AI integrations are data-only/read-only by default. Any proposed mutation must be a kernel-owned typed intent with explicit user confirmation. Preserve protected `/readme.txt`, serialized state mutations, graceful shutdown, and authentication on non-public API routes.

## Change conventions

Prefer small, dependency-free modules and pure helper functions. Keep user-visible simulator boundaries explicit in labels and error messages. Add regression tests beside every new core or route behavior, including malformed input and concurrency cases. Do not weaken existing tests to make a change pass. Update `README.md`, `TODO.md`, or the relevant `docs/` file when a feature or safety boundary changes.
