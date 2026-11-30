# Bounded OpenClaw Probe Runner

This module is a server-side orchestration seam for a future OpenClaw Gateway health adapter. It is intentionally transport-agnostic: it does not open sockets, make HTTP/WebSocket requests, load credentials, or install software.

## Contract

`runBoundedGatewayProbe`:
- Returns `disabled` without invoking a probe unless integration is explicitly enabled.
- Rejects missing endpoints and validates the endpoint using the Stage 1 URL contract.
- Requires an injected server-side probe function.
- Supplies a bounded AbortSignal timeout (100 ms–10 seconds).
- Minimizes the probe result to status, authentication evidence, timestamp, version, latency, and a small capability list.
- Delegates final state classification to `normalizeGatewayHealth`.
- Returns generic failure states and never forwards raw exception text or arbitrary probe fields.

## Required responsibilities of a future transport

The injected probe must:
1. Use a Gateway protocol and version confirmed against the deployed OpenClaw release.
2. Retrieve credentials from protected server-side storage; never accept credentials from browser input or URLs.
3. Verify TLS and Gateway identity for remote endpoints.
4. Set `authenticated: true` only after successful cryptographic/authentication verification.
5. Honor the supplied abort signal and enforce response-size limits.
6. Avoid logging secrets, raw responses, or private context.

The helper does not establish any of these transport properties by itself. A caller must not treat the returned health state as proof of authentication unless the injected probe implements the requirements above.

## Validation

`npm test` covers disabled behavior, endpoint rejection, abort/timeout, authentication fail-closed behavior, capability minimization, and error redaction.

No route is wired, no credentials are configured, and no Gateway is contacted by this module.
