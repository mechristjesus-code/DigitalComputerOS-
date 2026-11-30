# OpenClaw Integration Foundation (Stage 1)

This is an additive, inactive integration boundary for DigitalComputerOS.

## Current state

- Gateway connection: disabled
- Automatic startup: disabled
- Agent execution: disabled
- Provider credentials: not configured
- Memory import: disabled
- Shell/filesystem tools: unavailable
- Remote/public Gateway access: not configured

## Components

- `config.example.json`: non-secret, disabled-by-default connection template.
- `policy.json`: default-deny capabilities and owner approval requirements.
- `adapter-contract.mjs`: pure validation/projection helpers; it performs no network requests.
- `test/openclaw-contract.test.mjs`: contract and redaction regression tests.

## Trust boundary

The DigitalComputerOS server remains the source of truth for its own sessions and state. The companion must continue to use the existing authenticated DCOS session. OpenClaw is a separate, optional Gateway; it must not replace the DCOS server, Context Gateway, companion, Control Center, storage, snapshots, or recovery.

Only minimized, allowlisted simulated metadata may cross the context boundary. Never forward device tokens, provider/Gateway credentials, raw logs, file contents, host diagnostics, environment variables, or arbitrary process details.

## Gateway endpoint rules

- Loopback `ws://` is accepted for local-only development.
- Non-loopback endpoints must use `wss://`.
- URL user-info, query strings, and fragments are rejected.
- No endpoint is contacted by these helpers.

## Next stages

1. Complete host compatibility review and select a supported Gateway host.
2. Add an authenticated server-side connection adapter with health checks and timeouts.
3. Connect companion status to real Gateway state.
4. Add provider lifecycle and owner-controlled memory.
5. Implement server-side, one-time owner approvals before any consequential tool.
6. Add isolated agents and bounded delegation only after the approval boundary is tested.

Do not treat this scaffold as a security enforcement layer until the server-side adapter and executor exist and pass authorization tests.
