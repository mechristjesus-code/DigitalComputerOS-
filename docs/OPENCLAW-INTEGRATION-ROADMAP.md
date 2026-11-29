# DigitalComputerOS + OpenClaw Integration Roadmap

**Status: proposed architecture only.** DigitalComputerOS currently has an authenticated, read-only projection of simulated app state and a Companion dashboard. That projection is not an OpenClaw Gateway, agent coordinator, permission engine, or real phone-telemetry feed. No OpenClaw installation, pairing, provider connection, or agent execution is configured by this document.

## Platform boundary

The official [OpenClaw Android documentation](https://docs.openclaw.ai/platforms/android) describes Android as a companion node and says it does not host the Gateway. The official [installation documentation](https://docs.openclaw.ai/install) lists macOS, Linux, and Windows/WSL2 as Gateway installation platforms. Direct Termux hosting is therefore unverified/experimental, not the supported default. Use a separately managed supported host for a future Gateway deployment, then pair the phone through an authenticated and encrypted connection. Check the official [Node.js compatibility requirements](https://docs.openclaw.ai/install/node), including the linked SQLite compatibility condition, on the chosen host.

## Proposed topology

```text
Owner
  -> DigitalComputerOS Companion/XUI
  -> authenticated DCOS adapter and bounded context API
  -> OpenClaw Gateway on a supported host
  -> coordinator, isolated agent roles, and explicitly selected providers

Any consequential action
  -> DCOS server-side permission policy
  -> fresh, exact, one-time owner approval
  -> narrowly scoped tool adapter
  -> audit result / cancellation / recovery
```

The owner is the final authority. Model output, an agent role, a Gateway configuration file, or a UI confirmation must never grant its own permissions. Keep the OpenClaw adapter isolated from the existing simulator core and preserve the current standalone Companion and Control Center.

## Configuration domains to design

These are design questions, not active environment variables or supported settings yet. Do not add real credentials to example configuration files or the browser bundle.

| Domain | Owner-configurable decisions to define | Required guardrail |
|---|---|---|
| Gateway target | Supported host, base URL, transport, TLS identity, environment, and health endpoint | Reject insecure or unapproved endpoints; never infer that a phone-local Gateway is supported. |
| Pairing and identity | Owner/device identity, pairing lifecycle, session expiry, revocation, and recovery | Authenticate both sides; support explicit unlink/revoke; do not reuse the DCOS device token as an OpenClaw credential. |
| Context scope | Simulator fields, optional host/device sources, freshness, and provenance | Default to minimum approved metadata; distinguish simulation from real host or phone telemetry. |
| Providers and models | Provider allowlist, model selection, capability, cost/resource limits, and offline behavior | Provider credentials remain server-side; model selection cannot elevate tools or permissions. |
| Agent roles | Role name, allowed task types, read-only context, delegation bounds, and model policy | Agents start disabled or read-only; role definitions cannot self-grant action rights. |
| Memory | Data categories, retention, export, deletion, encryption, and credential exclusion | Separate owner-controlled memory from simulator files and transient chat; obtain consent before importing data. |
| Tool permissions | Per-tool allowlist, target scope, rate/size limits, and approval requirements | Default deny; enforce at the server/executor boundary, not only in the UI. |
| Resource budgets | Token/output budgets, timeouts, retries, concurrency, and cancellation | Bound resource use, expose meaningful failure states, and support cancellation without implying rollback. |
| Sessions and tasks | Session isolation, task lifecycle, status updates, history, and cleanup | Bind every task to the authenticated owner and explicit context; avoid cross-session leakage. |
| Observability and updates | Health checks, privacy-bounded logs, compatibility version, backups, rollback, and update channel | Do not log secrets or personal context; updates never silently broaden permissions. |

Before implementation, choose explicit owner defaults and validate each field against the deployed Gateway version. Avoid creating a large set of nominal “variables” that have no runtime enforcement.

## Reconciled stages

Stage 0 is a read-only device/environment audit. After it, this proposal uses one consistent eight-stage implementation sequence; it supersedes neither an owner decision nor an installation approval.

| Stage | Work | Gate |
|---|---|---|
| 1 — Integration foundation | Inventory DCOS APIs; define adapter contracts, threat model, configuration schema, trust boundaries, versioning, and operator docs. | No installation, provider connection, or agent execution. A scaffold is not a security control. |
| 2 — Gateway deployment | Deploy on an officially supported host; secure authentication, TLS/private networking, pairing, health checks, backup, and recovery. | Explicit approval before installation or persistent service setup. Termux is not the default host. |
| 3 — Companion connection | Show actual Gateway connection, session, and task status through the authenticated adapter. | Never display simulator “operational” as proof of Gateway/provider health; preserve the current local-only dashboard. |
| 4 — Provider/model lifecycle | Add approved remote/local provider adapters and capability/health checks. | No automatic downloads or client-side provider secrets. Verify each runtime on its target platform. |
| 5 — Owner-controlled memory | Add a separate store with retention, export, deletion, audit, and credential exclusion. | Do not migrate existing files/chats without consent. |
| 6 — Permission and approval engine | Enforce default-deny policies and action-bound approval records in the server/tool executor. | Complete before enabling any consequential agent tools. |
| 7 — Agent coordination | Add named logical roles, coordinator, delegation bounds, task lifecycle, isolation, cancellation, and audit. | Agents cannot bypass Stage 6, approve themselves, or execute free-form shell actions. |
| 8 — Integration validation/release | Test supported-host/mobile pairing, authorization failures, concurrency, timeouts, cancellation, privacy, backup/rollback, and docs. | Push, PR, merge, release, and live publication are separate owner-approved actions. |

## Approval contract

For a consequential operation, the agent may produce a typed proposal. DCOS must normalize and validate it, then present the owner the exact operation, target/resource, expected impact, data exposed, recovery/rollback plan, and expiry. An owner approval should be a server-issued, single-use record bound to that exact normalized payload and session. The executor must re-check permissions and expiry, reject replay or payload changes, enforce resource bounds, and write a privacy-bounded audit outcome. Denials and cancellation must be honored; approval of one action does not approve a later action. UI-only confirmation is insufficient.

## Current status and safe next steps

The DCOS Context Gateway, Companion dashboard, and GitHub-to-Termux handoff are implemented on the `feat/ai-context-gateway` branch. This completes baseline project work, not an OpenClaw stage. No Gateway, provider, device pairing, or agent executor is installed or connected. See the [project status and proposed next steps](PROJECT-STATUS-AND-NEXT-STEPS.md).

1. Stage 0 remains unstarted: perform a read-only inventory on the actual phone and redact private paths/tokens before sharing any results.
2. Choose a supported Gateway host and verify its operating system, OpenClaw version, and Node.js/runtime requirements.
3. Agree on one bounded Stage 1 deliverable, such as a read-only adapter contract and threat model. Do not install software or configure credentials as part of that design step.
4. Keep consequential agent tools disabled until a server-enforced owner permission and action-bound approval layer is implemented and validated.
