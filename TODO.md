# TODO

- [x] **Inline desktop terminal and file manager:** Put the virtual file browser/editor and safe command terminal directly in the web desktop as usable interactive components, with accessible responsive layout and clear virtual/simulated boundaries.
- [x] **GitHub clone and Termux installer:** Provide a one-command installer that installs Termux prerequisites where possible, clones or updates the chosen GitHub repository, prepares private runtime state and access credentials, and explains start/stop/local browser usage.
- [x] **Protect API operations:** Require a per-install device token for state, process, workspace, backup and assistant APIs; issue only short session credentials after token verification, and keep token files out of Git.
- [x] **Project documentation and structure:** Document the complete repository tree, clone-and-run Termux flow, configurable repository URL and port, simulated/virtual boundaries, security and backup behavior.
- [x] **Verify and checkpoint:** Run syntax and API checks, validate authentication and file/terminal behaviors, and update the local runtime. A Git commit/push remains an explicit operator action.

## v0.2 delivered

- Dedicated optional AI status assistant panel with clear read-only boundaries.
- Lock workspace action, keyboard shortcut (`Ctrl/Cmd+K`), file deletion for non-protected files, and stronger empty/error states.
- Login throttling, retry hints, graceful SIGTERM/SIGINT shutdown, and a `npm run check` syntax gate.

## v0.3 enhancement pass

- Added process and virtual-file filtering for larger workspaces.
- Added safe new-file path editing with protected baseline handling.
- Added versioned health metadata and advertised simulator capabilities.
- Added a release-level syntax gate and runtime smoke verification.

## v0.4 progress

- [x] Atomic virtual-file rename with preserved content, metadata and file count.
- [x] File type and modification metadata with honest null fallback for legacy files.
- [x] Unsaved-edit tracking, discard action and edit-loss confirmation.
- [x] Serialized state mutations plus authenticated rename route tests.
- [x] Complete HTTP integration harness (login throttling, request limits, shutdown).
- [x] Shared capability manifest and authenticated capability endpoint.
- [x] Bounded activity filtering for file, process, and system events.
- [x] Versioned backup migrations, dry-run restore preview, and portability diagnostics.
- [x] Codespaces, Copilot, Dependabot, CodeQL, issue forms, PR templates, safe labeler, and release automation.
- [x] Implement and validate the reviewed data-only plugin registry, typed intent allowlist, explicit confirmation flow, and authenticated registry endpoint. Design/specification: `docs/V0.4-PLUGIN-REGISTRY-DESIGN.md` and `docs/PLUGIN-MANIFEST-SPEC.md`.
- [x] Resolve assistant response timeout/size validation, immutable GitHub Action pins, and dependency lockfile hardening items.
- [ ] Align version metadata before the v0.4 release candidate/tag.
