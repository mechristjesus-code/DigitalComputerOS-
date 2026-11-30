# OpenClaw SQLite device-trust store

## Runtime contract

- Uses a caller-owned synchronous SQLite connection compatible with Node's
  built-in `node:sqlite` `DatabaseSync` API.
- Adds no third-party native dependency.
- The caller chooses the database path, opens the connection, configures file
  permissions, backups and retention, and closes the connection.
- Creates only `openclaw_trusted_devices` and its owner lookup index.
- Does not open, truncate, migrate, or delete a database file.

## Durable operations

- Enrollment uses a single conditional `INSERT ... SELECT ... RETURNING`
  statement with a per-owner capacity check and a composite primary key.
- Revocation uses a conditional `UPDATE ... WHERE revoked_at IS NULL RETURNING`.
- Last-seen updates use a conditional `UPDATE ... WHERE revoked_at IS NULL RETURNING`.
- Owner-scoped reads never return another owner's devices.
- A revoked identity remains reserved; replacement/recovery requires a separately
  reviewed workflow.

SQLite serializes writers, and the conditional writes are the durable state
transition boundary for connections using the same database. Applications
must still authenticate the owner server-side and require explicit approval
before calling enrollment.

## Compatibility and safety

The module accepts an injected connection; importing it does not require
`node:sqlite`. Its integration tests skip automatically when that built-in
module is unavailable. This matters for Termux runtimes whose Node version
does not expose `node:sqlite`.

The adapter is not wired to the HTTP server, OpenClaw transport, pairing
challenge completion, login/session authentication, or an action executor.
A durable trusted-device record is not a login session and never authorizes
agent execution. The caller owns database lifecycle and must protect the
database file with appropriate OS permissions and backups.
