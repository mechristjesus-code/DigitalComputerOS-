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
