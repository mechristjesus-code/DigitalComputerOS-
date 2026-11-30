# OpenClaw SQLite owner-approval store

This stage adds a durable SQLite adapter for the owner-approval service. It is an opt-in storage component only; it is not connected to the HTTP server, session middleware, a task executor, or an external OpenClaw Gateway.

## Runtime contract

- Uses a caller-owned synchronous SQLite connection compatible with Node's built-in `node:sqlite` `DatabaseSync` API.
- No third-party native dependency is added. This avoids adding a native package that may not build on Android/Termux.
- The caller chooses the database path, creates the connection, applies filesystem permissions, handles backups, and closes the connection.
- The adapter creates only the `openclaw_owner_approvals` table and its expiry index.
- It does not open, truncate, migrate, or delete a database file.

## Single-use guarantee

Consumption is one SQL `UPDATE ... WHERE ... RETURNING` statement. It matches the approval ID, owner ID, action, payload digest, unconsumed state, and expiry. A successful update changes exactly one row; a replay or mismatch changes none. SQLite serializes competing writers, so the conditional update is the durable single-use boundary across connections using the same database.

The application must still authenticate the owner server-side and re-evaluate policy and payload immediately before consumption. Consuming an approval does not execute the approved action.

## Compatibility and validation

The adapter accepts an injected database connection, so importing the module does not require `node:sqlite`. The dedicated integration test uses the built-in module when available and is skipped on Node versions without it. No external packages or network access are required.

## Still intentionally not implemented

- No database path or connection is selected by the application.
- No HTTP endpoint, login/session integration, or UI is added.
- No approval executor or automatic shell, file, Git, publishing, or network action is added.
- No retention/deletion job is enabled. Expired records remain inert until a separately reviewed retention policy is added.
- No claim is made that the user's Termux runtime has been tested by this GitHub change.
