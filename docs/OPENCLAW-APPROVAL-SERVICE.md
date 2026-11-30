# OpenClaw Owner Approval Service

This module defines the service boundary for short-lived owner approvals.

- `authorizeOwner(actor)` must derive identity from a server-validated session or identity provider. Never trust role or owner ID fields from an HTTP request body.
- `insertApproval(record)` must durably insert a unique record.
- `consumeApprovalOnce(input)` must atomically match approval ID, owner ID, action, payload digest, expiry, and `consumed_at IS NULL`; exactly one concurrent caller may return true.

The service creates fresh approvals with a 10-second to 15-minute lifetime, re-authenticates the owner when consuming, rechecks policy, and binds approval to the exact canonical payload. A successful consume returns an authorization decision only; it does not execute anything.

No database adapter, HTTP route, session integration, or executor is included. Tests use an in-memory adapter solely to verify the contract. Production must use a durable transactional database with a tested atomic conditional update. Do not connect a JSON file or in-memory store in production.
