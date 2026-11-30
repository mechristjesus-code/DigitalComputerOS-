# OpenClaw Device Management HTTP Boundary

This module provides framework-neutral handlers for owner-scoped device inventory,
explicit enrollment, and explicit revocation.

## Security contract

- The hosting server must authenticate the request before calling these handlers.
- `resolveOwner(request)` must derive the owner identity from trusted server-side
  session state. Never derive owner identity or role from request JSON, query
  parameters, headers supplied by an untrusted client, or device identifiers.
- The handlers independently require a server-resolved `role: "owner"` identity.
- Enrollment requires `approved: true`; revocation requires
  `confirmRevoke: true`.
- Device IDs are bounded and restricted to ASCII letters, digits, underscore,
  and hyphen.
- All results explicitly retain `authenticated: false` and
  `executionAuthorized: false`. Device trust is not transport authentication,
  pairing completion, or permission to execute tools.
- The module does not create routes, sessions, cookies, CSRF exemptions,
  database connections, or network transports. The caller owns those concerns.
- Registry/store failures are returned as fail-closed responses. Internal
  exception messages are not returned.

## Handler contract

`createDeviceManagementHandlers({ registry, resolveOwner })` returns:

- `list(request)`: HTTP-style result with status and owner-scoped device list.
- `enroll(request, payload)`: requires a valid `deviceId` and explicit approval.
- `revoke(request, payload)`: requires a valid `deviceId` and explicit confirmation.

Each handler returns `{ status, body }`. The hosting server must map this to
its HTTP response and must not expose these handlers outside its authenticated
API boundary.

## Integration status

This is a boundary module and test suite, not a live server route. The current
server's access-token session authenticates access but does not yet expose a
separate role/identity object. A reviewed server integration must derive a
stable owner ID from server-controlled authentication state before wiring routes.
SQLite availability and durable-store initialization must also be verified on
the target Node/Termux runtime. No execution capability is enabled here.

## Server wiring and dashboard

The local server now initializes the device-trust SQLite store at
`data/device-trust.sqlite` using Node's built-in `node:sqlite` module. The
database is caller-owned by the server; the app sets restrictive file
permissions and does not require a third-party native SQLite package.

The existing bearer session is the authentication boundary. The server derives
a stable owner namespace from its server-side session signing key; request
payloads cannot choose an owner ID or role. Rotating the device access token
changes the derived owner namespace, so back up the data directory and plan
owner/device migration before rotating credentials.

Protected endpoints:

- `GET /api/openclaw/devices` — list the current owner's devices.
- `POST /api/openclaw/devices/enroll` — body requires
  `{ "deviceId": "...", "approved": true }`.
- `POST /api/openclaw/devices/revoke` — body requires
  `{ "deviceId": "...", "confirmRevoke": true }`.
- `GET /api/openclaw/devices/audit` — retrieve up to 50 owner-scoped audit
  events.

The UI exposes the inventory, explicit approval/revocation controls, last-seen
timestamps, and recent audit events. Internal owner identifiers are not
returned by the API.

The audit log is append-only through the application adapter and records
inventory views, enrollment, and revocation. It is not tamper-proof against a
host administrator with direct filesystem/database access. Audit writes occur
after the corresponding registry operation; a storage failure can therefore
leave an operation completed without a matching audit record. Back up the
database and inspect startup logs.

The feature requires a Node.js build that provides `node:sqlite` (Node 22.5+
is the practical baseline). If unavailable or database initialization fails,
the rest of DC/OS starts, while device-management endpoints fail closed with
HTTP 503. This does not enable OpenClaw agent execution, shell access, remote
Gateway transport, or arbitrary host actions.
