# OpenClaw integration: read-only protocol boundary

## Status

This is a **DCOS-owned adapter contract**, not an implementation or assertion
of OpenClaw's native wire protocol. The native protocol must be verified
against the official OpenClaw documentation and a reviewed transport before
any connection is enabled.

## What this layer does

- Validates a bounded JSON `hello` envelope (8 KiB maximum by default).
- Requires protocol identifier `dcos.openclaw.bridge` and a numeric
  major/minor version string.
- Requires a bounded request identifier and a supported version overlap.
- Intersects peer capabilities with the fixed read-only allowlist:
  `read_context` and `read_task_status`.
- Validates Gateway WebSocket endpoints: `wss://` for remote hosts and `ws://` only for loopback.
- Rejects endpoint credentials, query strings, and fragments.
- Reports `authenticated: false`, `executionEnabled: false`, and
  `writesEnabled: false` in every successful negotiation result.

## What it does not do

There is no socket, fetch, DNS lookup, credential exchange, pairing, agent
execution, memory import, filesystem access, or persistent state mutation.
A successful local contract validation is **not authentication** and does
not establish that a remote peer is trusted.

## Next gate

Before transport work: verify the supported OpenClaw protocol/version from
official documentation, design authenticated pairing and replay protection,
then review a transport adapter independently. Keep execution and write
capabilities disabled until a separate owner-approved policy and security
review is complete.

## Tests

Run `npm test` to execute the repository test suite, including
`test/openclaw-protocol-contract.test.mjs`.
