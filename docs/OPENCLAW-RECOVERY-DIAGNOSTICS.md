# OpenClaw Stage 2.9 — Recovery Diagnostics

A bounded, pure in-memory summary of recovery-readiness outcomes.

`summarizeRecoveryIncidents(events, options)` accepts normalized readiness assessments and canonical UTC timestamps. It returns aggregate counts, an allowlisted blocker-frequency map, and blocker categories repeated at least twice.

- At most 100 input events are examined.
- Events older than 30 days, future-dated events, malformed timestamps and unknown statuses are ignored.
- Reporting window: 1 millisecond through 30 days (default 7 days).
- Unknown blocker values collapse to `unknown_blocker`.
- No event IDs, owner IDs, payloads, paths, tokens, digests, error messages or raw records are returned.

## Safety boundary

Pure in-memory only. No filesystem, database, network, persistence, backup creation, restore, execution or owner contact. The caller supplies time and events. Output always reports `persistenceEnabled: false`, `restoreAuthorized: false` and `executionStarted: false`. A durable incident store requires a separately reviewed stage.
