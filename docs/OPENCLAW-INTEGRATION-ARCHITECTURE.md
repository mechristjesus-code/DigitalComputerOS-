# OpenClaw Integration Architecture

Status: proposed integration design; no OpenClaw runtime is installed or enabled by this document.

## Decision

DigitalComputerOS remains the host operating environment and source of truth for its own state. OpenClaw is the proposed agent gateway/runtime behind the DigitalComputerOS AI experience. The existing humanoid companion remains the user-facing surface and must continue using the existing authenticated DigitalComputerOS session.

Do not replace the DigitalComputerOS server, Control Center, virtual computer, storage, snapshots, recovery, or current assistant endpoint with OpenClaw. Keep the integration behind a narrow server-side adapter.

## Verified platform constraints

The current official OpenClaw documentation states:

- The supported Gateway host paths are macOS, Linux, and Windows through WSL2.
- The official Android app is a companion node and does not host the Gateway; it requires a Gateway running on another supported host.
- The current Getting Started requirements specify Node.js 24.22.1+ or 26.12.1+ (Node 26 recommended).
- Android connects to a Gateway using authenticated device pairing. Remote/public connections require a secure `wss://` endpoint; plaintext WebSocket is limited to loopback/private LAN cases.

References:
- https://docs.openclaw.ai/getting-started
- https://docs.openclaw.ai/platforms/android
- https://docs.openclaw.ai/pairing
- https://docs.openclaw.ai/gateway/config-gateway

**Termux decision:** Android/Termux is not listed as an officially supported Gateway host. A Termux attempt must therefore remain an isolated compatibility experiment after a read-only audit; do not describe it as supported or install it automatically. The user's previously reported Node.js 26.12.1 satisfies the documented Node version floor, but that alone does not establish Android/Termux host compatibility. If the Gateway cannot run reliably on the phone, use a supported Linux/macOS/WSL2 host and connect the Android device as a paired node over an authenticated secure route.

## Logical topology

```text
DigitalComputerOS Companion (existing authenticated browser session)
                  |
                  v
        DCOS AI Integration Adapter
        - session authentication
        - context minimization
        - schema validation
        - permission checks
                  |
                  v
        OpenClaw Gateway (separate process)
        - agent/session routing
        - approved model providers
        - specialist agents
        - controlled skills/tools
                  |
                  v
        Owner Approval Broker
        - exact action preview
        - target and impact
        - expiry and one-time approval
        - audit record
                  |
                  v
        Narrow DCOS tool adapters
        - read-only status/architecture first
        - snapshots and diagnostics later
        - bounded operations only after approval
```

OpenClaw must not receive direct unrestricted access to the host shell, Android filesystem, Git credentials, device token, or DigitalComputerOS private runtime data. Do not expose `data/access-token`, `data/system.json`, environment variables, raw logs, or arbitrary file contents to model context.

## Trust and permission boundaries

1. Keep the OpenClaw Gateway separate from the DCOS HTTP server and its port.
2. Start with loopback-only Gateway binding. Do not bind to `0.0.0.0`, create public tunnels, or enable remote channels during initial development.
3. Use OpenClaw's authentication and device-pairing mechanisms. Treat setup codes, bootstrap tokens, Gateway tokens, and pairing QR codes as credentials.
4. Require explicit owner approval for every consequential action. Approval must describe the exact operation, target, impact, and rollback/compensation plan; it must expire and must not authorize later unrelated actions.
5. Use allowlisted, typed tool schemas. Reject unknown fields, oversized input, unbounded output, path traversal, and arbitrary command strings.
6. Keep read-only context separate from mutation tools. The initial Context Gateway may expose only minimized system summary, component availability, service catalog, and health/diagnostic summaries.
7. Store secrets only in protected server-side environment/configuration. Never place provider or Gateway secrets in browser JavaScript, committed files, logs, URLs, or chat.
8. Keep an audit trail of approvals and tool outcomes without storing secrets or unnecessary prompt contents.
9. Add rate limits, timeouts, bounded concurrency, cancellation, and fail-closed behavior.
10. If OpenClaw is unavailable, DCOS's existing desktop and companion must continue to work in their existing informational mode.

## Integration stages

This document supports the mandatory eight-stage roadmap in `docs/AI-CIVILIZATION-ROADMAP.md`. Do not skip stages or implement later-stage capabilities implicitly.

- Stage 1: preserve and reconcile PR #21 companion foundation; add this OpenClaw architecture and a read-only Termux audit.
- Stage 2: implement the DCOS Context Gateway as read-only, authenticated, minimized endpoints.
- Stage 3: connect the humanoid companion to approved context and display provenance/status.
- Stage 4: add multi-agent coordination through OpenClaw with isolated roles and explicit delegation.
- Stage 5: add owner-controlled persistent memory, retention, export, and deletion workflows.
- Stage 6: evaluate local GGUF/Ollama-compatible providers behind the same server-side adapter.
- Stage 7: add bounded automation, explicit approvals, pause/cancel, and audit logs.
- Stage 8: unify the XUI panels for avatar, context, agents, memory, model status, approvals, and audit history.

## Termux audit

Run the read-only audit from the existing checkout:

```bash
bash scripts/audit-openclaw-termux.sh
```

The audit reports platform/version/resource/port/repository facts. It does not install packages, run onboarding, start/stop services, read OpenClaw configuration, or modify files. Review the output before deciding whether a separate compatibility experiment is justified.

## Acceptance gates before enabling OpenClaw

- [ ] Read-only Termux audit completed and reviewed.
- [ ] Gateway host support decision documented; no unsupported-host claim.
- [ ] OpenClaw runs separately without changing DCOS's existing service ports.
- [ ] Gateway authentication and pairing are verified.
- [ ] Gateway is loopback-only for local testing.
- [ ] DCOS adapter rejects unauthenticated and malformed requests.
- [ ] No secrets or raw private state cross the adapter.
- [ ] Read-only context tools pass tests.
- [ ] Mutation tools remain disabled until the owner-approval broker is implemented and tested.
- [ ] Existing DCOS tests, backup/recovery checks, and companion tests pass.

## Non-goals for this slice

No OpenClaw installation, package changes, Gateway startup, channel configuration, public exposure, model-provider setup, agent tool execution, memory migration, or file mutation is performed by this architecture document.
