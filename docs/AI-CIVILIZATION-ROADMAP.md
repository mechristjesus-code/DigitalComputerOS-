# DigitalComputerOS AI Civilization Roadmap

This is the mandatory eight-stage delivery sequence. Each stage must have its own implementation, validation evidence, and owner-facing completion record. Do not silently skip, merge, or mark a stage complete based on a plan alone.

## Operating rules

- Android Termux is the primary user workflow.
- Inspect before changing; preserve existing working files and both original companion implementations.
- Use additive, staged changes and versioned backups for local modifications.
- Do not publish, merge, deploy, upload, or change external accounts without explicit owner approval.
- Keep secrets server-side and out of Git, browser code, logs, URLs, and model context.
- Consequential actions require a fresh, specific owner approval.
- A failed validation blocks advancement until diagnosed and corrected.
- Record evidence: commit/PR, tests, device result, and known limitations.

## Stage 1 — Consolidate the companion foundation and OpenClaw design

**Primary architecture:** GitHub PR #21, `feat/ai-companion-xui`, based on the existing DigitalComputerOS server and authenticated `/api/assistant` endpoint.

Deliverables:
- Preserve the PR #21 companion page, CSS, JavaScript, and UI test.
- Preserve any standalone Stage 1 prototype; do not overwrite or silently discard it.
- Add the OpenClaw integration architecture and read-only Termux compatibility audit.
- Keep OpenClaw separate from the DCOS server.
- Decide Gateway host compatibility from actual audit/test evidence.

Exit gate: architecture reviewed; audit script is read-only; companion and existing project tests pass; no installation or external exposure occurs automatically.

## Stage 2 — AI Context Gateway

Deliverables:
- Authenticated, server-side, allowlisted context interface.
- Minimized read-only summaries for system version, component catalog, service health, and architecture.
- Schema validation, output-size limits, rate limits, and timeouts.
- No raw file contents, credentials, host shell, or write access.

Exit gate: authorization, redaction, bounds, and negative tests pass.

## Stage 3 — Humanoid companion integration

Deliverables:
- Connect the avatar to the Context Gateway.
- Display what context was consulted and whether it is current.
- Retain text-first fallback and optional browser voice.
- Keep the companion usable if OpenClaw is offline.

Exit gate: authenticated context queries work; stale/unavailable context is clearly disclosed; no direct privileged browser access.

## Stage 4 — Multi-agent coordination

Deliverables:
- OpenClaw-backed coordinator and narrowly scoped specialist agents.
- Explicit agent identities, task boundaries, isolated sessions, and bounded delegation.
- Visible task plan, progress, and results.
- No agent may grant itself new permissions or delegate around owner approval.

Exit gate: routing, isolation, cancellation, and permission tests pass.

## Stage 5 — Owner-controlled persistent memory

Deliverables:
- Separate project memory from transient conversation history.
- Explicit retention, review, export, and deletion controls.
- Provenance and timestamps for remembered facts.
- No sensitive secrets or credentials in memory.

Exit gate: memory lifecycle and access-control tests pass; owner can inspect and control stored data.

## Stage 6 — Local AI integration

Deliverables:
- Evaluate GGUF/llama.cpp and Ollama-compatible endpoints.
- Keep model selection server-side and behind the provider adapter.
- Report model availability, context limits, and resource constraints honestly.
- Support offline operation where the installed runtime/model permits it.

Exit gate: local inference is tested on the actual device or clearly marked unavailable; remote provider keys remain protected.

## Stage 7 — Approved automation and task execution

Deliverables:
- Bounded job definitions, scheduling, pause/cancel, retries, and audit history.
- Preview exact operation, target, impact, and rollback before approval.
- Require fresh owner confirmation for each consequential execution.
- Fail closed on missing permissions, malformed results, or unavailable services.

Exit gate: approval, idempotency, cancellation, recovery, and audit tests pass.

## Stage 8 — Unified XUI control center

Deliverables:
- Unified responsive workspace for avatar, agents, context, memory, model status, approvals, jobs, and audit history.
- Integrate with the existing Master Control Center rather than replacing it.
- Clear status distinctions: available, planned, unavailable, disconnected, and error.
- Accessible phone-first navigation and text fallback.

Exit gate: end-to-end regression tests pass; all panels reflect real backend state; existing desktop, simulator, storage, snapshots, and recovery remain intact.

## Progress register

Update this table only with verified evidence.

| Stage | Status | Evidence |
|---|---|---|
| 1. Companion + OpenClaw architecture | In progress | PR #21 plus additive OpenClaw design/audit files |
| 2. AI Context Gateway | Not started | — |
| 3. Humanoid context integration | Not started | — |
| 4. Multi-agent coordination | Not started | — |
| 5. Persistent owner-controlled memory | Not started | — |
| 6. Local AI integration | Not started | — |
| 7. Approved automation | Not started | — |
| 8. Unified XUI | Not started | — |

Last updated: 2026-11-29.
