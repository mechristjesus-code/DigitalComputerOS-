import { randomUUID } from 'node:crypto';
import { digestApprovalPayload, evaluateOpenClawPolicy } from './policy-gate.mjs';
const MAX_TTL_MS = 15 * 60 * 1000;
const MIN_TTL_MS = 10 * 1000;
const fail = (reasonCode) => ({ ok: false, reasonCode, approvalConsumed: false, executionAuthorized: false });
const validStore = (store) => store && typeof store.insertApproval === 'function' && typeof store.consumeApprovalOnce === 'function';

export async function createOwnerApproval({ actor, authorizeOwner, store, action, policy, payload = {}, ttlMs = 60_000, now = Date.now() } = {}) {
  if (!validStore(store)) return fail('approval_store_unavailable');
  if (typeof authorizeOwner !== 'function' || !actor) return fail('owner_authentication_required');
  if (!Number.isFinite(now) || !Number.isInteger(ttlMs) || ttlMs < MIN_TTL_MS || ttlMs > MAX_TTL_MS) return fail('invalid_approval_lifetime');
  let owner;
  try { owner = await authorizeOwner(actor); } catch { return fail('owner_authorization_failed'); }
  if (!owner || owner.role !== 'owner' || typeof owner.ownerId !== 'string' || owner.ownerId.length > 128) return fail('owner_authorization_failed');
  const decision = evaluateOpenClawPolicy({ action, policy, payload, now });
  if (decision.decision !== 'approval_required') return fail('action_not_approval_eligible');
  let payloadDigest;
  try { payloadDigest = digestApprovalPayload(payload); } catch { return fail('invalid_approval_payload'); }
  const record = Object.freeze({
    approvalId: randomUUID(), ownerId: owner.ownerId, action, payloadDigest,
    createdAt: new Date(now).toISOString(), expiresAt: new Date(now + ttlMs).toISOString(), consumedAt: null
  });
  try {
    if (await store.insertApproval(record) !== true) return fail('approval_store_rejected');
    return { ok: true, approvalId: record.approvalId, expiresAt: record.expiresAt, approvalConsumed: false, executionAuthorized: false };
  } catch { return fail('approval_store_error'); }
}

/**
 * Atomically consumes a matching single-use approval record.
 * Consumption is bookkeeping only: this function NEVER authorizes or executes
 * the protected action. A separate, future executor must enforce its own
 * server-side authorization boundary and must not infer permission from this
 * result. The result deliberately contains no payload digest or owner data.
 */
export async function consumeOwnerApproval({ actor, authorizeOwner, store, approvalId, action, policy, payload = {}, now = Date.now() } = {}) {
  if (!validStore(store)) return fail('approval_store_unavailable');
  if (typeof authorizeOwner !== 'function' || !actor) return fail('owner_authentication_required');
  if (typeof approvalId !== 'string' || !/^[0-9a-f-]{36}$/i.test(approvalId)) return fail('invalid_approval_id');
  if (!Number.isFinite(now)) return fail('invalid_clock');
  let owner;
  try { owner = await authorizeOwner(actor); } catch { return fail('owner_authorization_failed'); }
  if (!owner || owner.role !== 'owner' || typeof owner.ownerId !== 'string') return fail('owner_authorization_failed');
  const decision = evaluateOpenClawPolicy({ action, policy, payload, now });
  if (decision.decision !== 'approval_required') return fail('action_not_approval_eligible');
  let payloadDigest;
  try { payloadDigest = digestApprovalPayload(payload); } catch { return fail('invalid_approval_payload'); }
  try {
    const consumed = await store.consumeApprovalOnce({ approvalId, ownerId: owner.ownerId, action, payloadDigest, consumedAt: new Date(now).toISOString() });
    if (consumed !== true) return fail('approval_missing_expired_mismatched_or_consumed');
    return { ok: true, reasonCode: 'single_use_owner_approval_consumed', approvalConsumed: true, executionAuthorized: false };
  } catch { return fail('approval_store_error'); }
}
