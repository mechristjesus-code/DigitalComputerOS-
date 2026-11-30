# OpenClaw health route integration

The server exposes `GET /api/openclaw/health` through the existing authenticated API middleware. It returns a minimized health snapshot only; it is not an agent command endpoint.

## Defaults

The integration is disabled unless the server process has:

```sh
DCOS_OPENCLAW_ENABLED=true
```

Optional environment settings:

- `DCOS_OPENCLAW_GATEWAY_URL`: Gateway WebSocket URL. The shared endpoint validator allows `ws://` only for loopback and requires `wss://` for remote hosts. Invalid endpoints are rejected before the probe runner is called.
- `DCOS_OPENCLAW_HEALTH_TIMEOUT_MS`: requested timeout, normalized to a default of 3 seconds when invalid and clamped to 100 ms–10 seconds.

The health route requires a valid DCOS session exactly like other private `/api/*` routes. It does not expose the endpoint URL, credentials, exception text, or raw Gateway payload.

## Critical current limitation

No OpenClaw transport is connected in this change. The default probe runner has no injected network probe, so enabling the flag reports an unreachable state rather than attempting a connection. This is intentional fail-closed behavior. A separately reviewed transport adapter must implement the documented protocol, TLS and Gateway identity verification, server-side credential retrieval, response-size limits, and cancellation before this endpoint can report a healthy authenticated Gateway.

This route does not install OpenClaw, start processes, read host files, execute shell commands, import memory, or authorize actions. Health status is informational only.

## Verification

Run `npm test` and `npm run check`. The route adapter tests verify disabled-by-default behavior, injected runner arguments, and fail-closed reporting.
