# OpenClaw Stage 2.7 — Approval Backup Verifier

## Purpose
A deterministic, read-only metadata comparison for a future approval-ledger backup workflow.

## Contract
`verifyApprovalBackup({ manifest, observed, expected, now, maxAgeMs })` compares:
- backup format version;
- expected database and schema identifiers;
- declared and observed byte size (bounded to 1 TB);
- SHA-256 digest shape and equality;
- UTC creation timestamp equality, age, and future-date checks.

The `observed` object must come from a separately reviewed, read-only local inspection adapter. This module intentionally accepts no filesystem path, database connection, file bytes, network client, or restore callback.

## Security boundary
- No file reads or writes occur in this module.
- No SQLite queries, migrations, restore, rollback, deletion, or execution occur.
- No raw database content, owner IDs, approval IDs, payloads, or digest values are returned.
- A successful result means metadata matched; it does **not** prove the database is semantically valid or recoverable.
- `restoreAuthorized` is always false. A separate owner-controlled recovery design and independent authorization boundary would be required before any restore feature.

## Validation
Tests cover matching metadata, checksum/size/identity mismatches, stale and future timestamps, malformed inputs, and the non-authorizing result.

No real backup file has been created, inspected, or restored by this change. No Termux device test is claimed.
