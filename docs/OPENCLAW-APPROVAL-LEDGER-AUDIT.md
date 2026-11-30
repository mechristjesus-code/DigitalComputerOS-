# OpenClaw approval-ledger audit

This stage adds read-only aggregate diagnostics for the optional SQLite owner-approval ledger.

## What it checks

- Whether the expected approval table and required columns exist.
- SQLite's `PRAGMA integrity_check` result.
- Aggregate totals for all, consumed, pending, expired, and malformed records.

## Privacy and safety

The returned report contains counts and status codes only. It never returns approval IDs, owner IDs, actions, payload digests, or record contents. The module issues only SELECT and PRAGMA statements; it does not insert, update, delete, migrate, compact, or vacuum data. The caller owns the database connection and its access controls.

A healthy ledger report is not proof that an owner is authenticated, that a policy decision is correct, or that any action may execute. Existing policy and one-time approval consumption remain mandatory. No action executor, server route, UI, Gateway connection, or automatic cleanup is added.

## Runtime compatibility

The audit module accepts an injected synchronous SQLite connection and does not import `node:sqlite` itself. The test uses Node's built-in `node:sqlite` when available and skips the SQLite-specific cases on runtimes without it. No third-party dependencies are added.
