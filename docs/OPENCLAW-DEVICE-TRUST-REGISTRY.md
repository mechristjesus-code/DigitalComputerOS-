# OpenClaw device trust registry

## Status

This layer adds an owner-controlled device trust service after the pairing
challenge. Enrollment requires a trusted server-side owner identity and an
explicit `approved: true` decision. It does not automatically convert a
verified pairing challenge into device trust.

## Behavior

- Owner-scoped device identity; device IDs are validated and never accepted
  as proof of identity by themselves.
- Explicit approval is required for enrollment.
- Duplicate enrollment is rejected, including attempts to re-enroll a revoked
  identity. A separate, reviewed recovery workflow is required for replacement.
- Owners can list only their own registered devices and revoke individual
  devices.
- Active trust checks update `lastSeenAt`; revoked and unknown devices fail
  closed.
- Default capacity is 100 devices per owner, with a hard maximum of 500.
- All responses keep `authenticated: false` and
  `executionAuthorized: false`.

## Storage contract and production requirements

The injected store must implement atomic `enrollIfAbsent`, `revoke`, and
`touchIfActive` operations, with owner and device matching performed inside
the storage operation. Production use requires a durable store with unique
(owner_id, device_id) identity, transactional conditional updates, retention
and backup policy, and concurrency tests. The included in-memory adapter is
only a test/reference implementation; it is not durable and is not suitable
for multi-process deployments.

This module is not wired to an HTTP route, OpenClaw transport, pairing
challenge completion, session authenticator, or action executor. A trusted
device record is not a login session and does not authorize shell, filesystem,
memory, network, or agent actions.

## Tests

Run `node --test test/openclaw-device-trust-registry.test.mjs` and then
`npm run check` / `npm test`.
