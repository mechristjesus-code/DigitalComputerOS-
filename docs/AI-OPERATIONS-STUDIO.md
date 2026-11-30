# AI Operations Studio

The additive `/ai-operations.html` page introduces an owner-facing workspace for research planning, communication drafts, automation definitions, agent-role visibility and approval-queue review.

## Current behavior

- Research desk creates a structured local research plan; it does not fetch live sources.
- Communication desk creates a draft task; it does not send messages.
- Automation planner creates an in-page draft; it does not schedule background jobs.
- Agent team lists proposed specialist roles; no agents are launched.
- Approval queue displays tasks created during the current page session; it is not durable.

## Integration roadmap

1. Authenticated server-side connector registry with explicit per-connector scopes.
2. Read-only research adapters with citations, provenance and bounded response sizes.
3. Durable task records and resumable worker lifecycle (pause, resume, cancel, checkpoints).
4. Communication draft adapters; exact-content owner approval before sending.
5. Automation scheduler with dry-run previews, quotas, idempotency and audit history.
6. Specialist agents coordinated with minimized task context and independent policy checks.

## Security boundary

Static preview only. No external scripts, network calls, browser storage or background work. It does not send messages, execute shell commands, access host files, publish content or invoke a live model. Connector status is deliberately shown as not configured. Later integrations must reuse the server session and policy/approval services; client controls are not authorization.
