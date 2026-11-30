# OpenClaw Owner Approval Service

This module defines the service boundary for short-lived owner approvals.

- `authorizeOwner(actor)` must derive identity from a server-validated session or identity provider. Never trust role or owner ID fields from an HTTP request body.
- `insertApproval(record)` must durably insert a unique record.
- `consumeApprovalOnce(input)` must atomically match approval ID, owner ID, action, payload digest, expiry, and `consumed_at IS NULL`; exactly one concurrent caller may return true.

The service creates fresh approvals with a 10-second to 15-minute lifetime, re-authenticates the owner when consuming, rechecks policy, and binds approval to the exact canonical payload.

A successful consumption result means only that the one-time ledger record was consumed. It deliberately returns `approvalConsumed: true` and `executionAuthorized: false`, and exposes neither owner ID nor payload digest. It does not execute or authorize the protected action. Any future executor must implement a separate server-side authorization boundary and must never treat ledger consumption as execution permission.

No HTTP route, session integration, or executor is included. The SQLite adapter is separately opt-in and caller-owned. Tests use an in-memory adapter solely to verify the service contract; production must use a durable transactional database with a tested atomic conditional update.
