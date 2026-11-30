# OpenClaw Gateway Health Monitor

The Stage 2 health monitor wraps the bounded probe runner with a short-lived in-memory cache and single-flight request coalescing.

## Behavior

- Integration must be explicitly enabled on every request.
- Disabled requests clear cached status and never invoke the probe.
- Concurrent enabled requests share one in-flight probe.
- Successful or failed normalized results are cached for a short bounded interval (default 5 seconds; maximum 30 seconds).
- The cache is process-local and is not persisted.
- `invalidate()` forces a fresh probe on the next enabled request.
- Returned objects are defensive copies; capabilities are limited to `read_context` and `read_task_status`.
- Probe exceptions become a generic unreachable state.

## Security and limitations

This is not a transport, authentication mechanism, or OpenClaw client. It does not read credentials, make network requests, install/start a Gateway, expose an API route, or execute agent tools. The injected runner must continue to satisfy the Stage 2 probe-runner contract, including TLS/identity verification for remote endpoints, server-side authentication, response bounds, and cancellation.

The cache is intentionally short-lived and in-memory. It must not be used as a durable audit record or as authorization for an action. Every consequential operation must independently require fresh owner approval.

## Validation

Run `node --test test/*.test.mjs`. The focused tests cover disabled behavior, request coalescing, TTL expiry, invalidation, exception redaction, capability filtering, and defensive copies.
