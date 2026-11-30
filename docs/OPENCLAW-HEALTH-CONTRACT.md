# OpenClaw Gateway Health Contract

Status: Stage 2 preparation only. This contract does not connect to or authenticate with an OpenClaw Gateway.

## Purpose

`normalizeGatewayHealth` converts a result from a future DigitalComputerOS-owned server-side probe into a small, stable status object for the Companion UI. It performs no network I/O and is not an authentication control.

## Required server-side adapter behavior

A future adapter must, before producing this input:

1. Authenticate the DCOS owner/session using the existing DCOS server session.
2. Verify the Gateway connection using the selected OpenClaw-supported authentication and pairing mechanism.
3. Validate TLS and the configured Gateway identity for non-loopback connections.
4. Apply a short timeout, bounded response size, rate limit, and cancellation.
5. Never forward Gateway tokens, provider credentials, headers, raw response bodies, or private error text.

The browser must not call the Gateway directly or receive Gateway credentials.

## Normalized states

| State | Meaning |
|---|---|
| disabled | Integration is explicitly disabled. |
| unconfigured | No approved Gateway endpoint is configured. |
| unreachable | Probe failed, timed out, or returned an unknown state. |
| unauthorized | Authentication was rejected or could not be verified. |
| incompatible | The server-side adapter identified an unsupported Gateway version/protocol. |
| degraded | Probe is stale, timestamp-invalid, or reports degraded service. |
| healthy | A fresh probe explicitly reports successful authentication and status. |

Only `read_context` and `read_task_status` are currently recognized as displayable capabilities. Unknown capabilities are discarded. No capability in this contract grants permission to execute an action.

## Freshness and privacy

- Probe timestamps must be strict ISO-8601 UTC values.
- Default freshness is 30 seconds; caller limits are clamped to 1–300 seconds.
- Latency is bounded to 120 seconds.
- Version strings are bounded and control characters are removed.
- Raw errors, URLs, credentials, response bodies, and arbitrary fields are never returned.
- Missing authentication fails closed; a healthy status is impossible without `authenticated: true`.

## Validation

Run the repository test suite with:

`npm test`

The tests cover fail-closed states, stale/future timestamps, capability allowlisting, output bounds, and error redaction.

## Not included

No Gateway installation, pairing, provider setup, persistent service, network request, secret storage, agent execution, or permission grant is implemented here. Those require a separately reviewed server-side adapter and explicit owner approval.
