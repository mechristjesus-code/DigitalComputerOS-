# TODO

## v1.0 Master Control Center preview in this branch

- [x] Add a separate phone-responsive Master Control Center page while preserving the existing desktop.
- [x] Add navigation for overview, computer, processes/apps, files, safe terminal, storage/snapshots, network, services, AI, architecture, security, automation, updates, and settings.
- [x] Connect supported controls to existing authenticated APIs without adding server routes or runtime dependencies.
- [x] Add backup preview before import and digest-bound verified snapshot restore flow.
- [x] Clearly label simulated hardware, virtual files, read-only service metadata, and integrations that are not yet implemented.
- [x] Add static UI contract tests and JavaScript syntax validation.
- [x] Add simulator process restart, virtual file rename, file metadata, and explicit host-diagnostics controls.
- [ ] Complete GitHub validation for the latest UI controls and verify on the Termux phone.
- [ ] Run the complete Node.js 22/24/26 GitHub Actions matrix and review the live checks.
- [ ] Verify the page on the user's Termux Android device with a non-sensitive test workspace.

## v0.9 delivered in this branch

- [x] Local point-in-time snapshots stored separately from existing backup files.
- [x] SHA-256 payload integrity checks; corrupted snapshots cannot be previewed or restored.
- [x] Authenticated list/create/preview/restore API with explicit digest-bound restore confirmation.
- [x] Automatic pre-restore safety snapshot and bounded 10-item / 5 MiB retention policy.
- [x] Existing backup schema 1 and 2 formats remain unchanged.
- [x] Unit and HTTP tests for immutability, corruption, retention, authentication, and restore safeguards.

## v0.8 delivered in this branch

- [x] Authenticated, on-demand host diagnostics endpoint separate from simulated resource metrics.
- [x] Report Node platform/architecture/version, logical core count, memory totals, and host uptime.
- [x] Exclude host identifiers, paths, environment variables, network addresses, process listings, and file contents.
- [x] Add input-boundary, privacy, API-authentication, and architecture regression tests.
- [x] No new dependencies, Android permissions, background polling, or telemetry transmission.

## v0.7 delivered in this branch

- [x] Read-only resource model for simulated CPU, memory, virtual storage, and process allocation.
- [x] Authenticated GET /api/resources endpoint.
- [x] Bounded input validation and resource-model regression tests.
- [x] Explicit distinction between simulated resource estimates and host hardware telemetry.
- [x] No backup-schema changes, new dependencies, or Android permissions.

## v0.6 delivered

- [x] Validated modular service registry with unique IDs, dependency references, cycle detection, and bounded definitions.
- [x] Authenticated `GET /api/services` endpoint with summary counts.
- [x] Backward-compatible service array in `GET /api/state`.
- [x] Service registry capability and architecture catalog integration.
- [x] Registry validation and boundary regression tests.

## v0.5 delivered

- [x] Seven-layer read-only architecture catalog with available/planned classifications.
- [x] Authenticated GET /api/architecture endpoint.
- [x] Package, lockfile, server, and dashboard release version alignment at 0.5.0.
- [x] Termux fast-forward updater with Git bundle and simulator-state backups.
- [x] Unit and HTTP integration coverage for architecture and authentication.

## GitHub platform integration

- [x] Node.js 22/24/26 CI matrix.
- [x] Dependency audit and SPDX SBOM artifact.
- [x] Tag-to-package-version validation.
- [x] Release source archive and SHA-256 checksum asset.
- [x] GitHub issue security/documentation contact links.
- [x] Document observed GitHub feature status and owner-only activation steps.
- [ ] Owner: enable Discussions and configure categories if wanted.
- [ ] Owner: enable Dependabot security updates, secret scanning, and push protection if available.
- [ ] Owner: protect main with reviewed required status checks and no force-push/deletion.
- [ ] Owner: review Pages decision; keep disabled for the local-first server app.
- [ ] Owner: create a Projects board if desired.

## Next product milestones

- [x] Implement a validated service metadata boundary behind the v0.6 architecture catalog.
- [x] Add a computer resource/process abstraction while keeping simulator telemetry explicitly labeled.
- [ ] Design an isolated VM profile and disk/network adapter interface before implementing any hypervisor.
- [x] Add a local storage snapshot adapter and verified snapshot/restore tests without changing existing backup schemas.
- [ ] Add local AI provider interface with no shell tools, explicit user confirmation, and secret isolation.
- [x] Add opt-in host/runtime diagnostics that distinguish host metrics from simulated machine metrics. Android-specific sensor and hardware discovery remains future work.
