# OpenClaw Policy Gate

The policy gate is a pure, fail-closed decision helper. It evaluates an action name against the Stage 1 owner policy and can verify that an approval record is bound to the exact action payload.

## Decisions

- `allow_read_only`: only `read_minimized_simulated_context` may be directly allowed.
- `deny`: unknown actions, malformed policies, denied permissions, and unsafe allow rules.
- `approval_required`: a mutating or external action has no valid owner approval.
- `approval_verified_pending_consumption`: an owner approval matches the action and canonical payload digest and has not expired.

**Important:** approval verification does not authorize execution. The result always keeps `executionAllowed: false` for approval-required actions. A future server-side approval store must atomically consume a single-use approval record, recheck expiry and payload binding at execution time, and reject replay before any side effect. This module has no persistence, network, shell, filesystem, or execution capability.

## Approval binding

The digest is SHA-256 over canonical JSON with sorted object keys and bounded payload size/depth. Approval records must identify the owner role, exact action, exact payload digest, a unique approval ID, and a future ISO expiry. Agent self-approval is rejected.

## Security boundary

This module does not create approvals, authenticate a human, store approval records, prevent replay, or execute actions. It is a policy decision seam for a later server-side approval-consumption service. Keep all external and mutating actions disabled until that service is implemented and tested.
