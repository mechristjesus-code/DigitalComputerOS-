import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

const DEFAULT_TTL_MS = 2 * 60 * 1000;
const MIN_TTL_MS = 15_000;
const MAX_TTL_MS = 5 * 60 * 1000;
const DEFAULT_MAX_ATTEMPTS = 5;
const MAX_CHALLENGES = 256;
const ID_PATTERN = /^[A-Za-z0-9_-]{8,96}$/;

const failure = (reasonCode) => ({
  ok: false,
  reasonCode,
  authenticated: false,
  paired: false
});

function digest(value) {
  return createHash('sha256').update(value, 'utf8').digest();
}

function validOwner(owner) {
  return owner && owner.role === 'owner' &&
    typeof owner.ownerId === 'string' &&
    owner.ownerId.length > 0 &&
    owner.ownerId.length <= 128;
}

/**
 * Creates a process-local pairing challenge. The caller must supply an owner
 * identity returned by its trusted server-side authentication layer.
 *
 * This module does not deliver the code, persist a trusted device, authenticate
 * a transport, or authorize agent actions.
 */
export function createPairingChallenge({
  owner,
  deviceId,
  store,
  now = Date.now(),
  ttlMs = DEFAULT_TTL_MS,
  maxAttempts = DEFAULT_MAX_ATTEMPTS
} = {}) {
  if (!validOwner(owner)) return failure('owner_authentication_required');
  if (typeof deviceId !== 'string' || !ID_PATTERN.test(deviceId)) return failure('invalid_device_id');
  if (!store || typeof store.insert !== 'function' || typeof store.size !== 'function') {
    return failure('pairing_store_unavailable');
  }
  if (!Number.isFinite(now) || !Number.isInteger(ttlMs) ||
      ttlMs < MIN_TTL_MS || ttlMs > MAX_TTL_MS ||
      !Number.isInteger(maxAttempts) || maxAttempts < 1 || maxAttempts > 10) {
    return failure('invalid_challenge_policy');
  }
  if (store.size() >= MAX_CHALLENGES) return failure('pairing_capacity_reached');

  const challengeId = randomBytes(18).toString('base64url');
  const code = randomBytes(24).toString('base64url');
  const record = Object.freeze({
    challengeId,
    ownerId: owner.ownerId,
    deviceId,
    codeDigest: digest(code).toString('hex'),
    createdAt: now,
    expiresAt: now + ttlMs,
    attempts: 0,
    maxAttempts
  });
  try {
    if (store.insert(record) !== true) return failure('pairing_store_rejected');
  } catch {
    return failure('pairing_store_error');
  }
  return {
    ok: true,
    challengeId,
    code,
    expiresAt: new Date(record.expiresAt).toISOString(),
    maxAttempts,
    authenticated: false,
    paired: false
  };
}

/**
 * Verifies one challenge once. The store must atomically update attempts and
 * delete/consume the challenge. Success is only proof that the submitted code
 * matches this challenge; it is not a transport login or durable pairing.
 */
export function verifyPairingChallenge({
  owner,
  deviceId,
  challengeId,
  code,
  store,
  now = Date.now()
} = {}) {
  if (!validOwner(owner)) return failure('owner_authentication_required');
  if (typeof deviceId !== 'string' || !ID_PATTERN.test(deviceId) ||
      typeof challengeId !== 'string' || !ID_PATTERN.test(challengeId)) {
    return failure('invalid_challenge_reference');
  }
  if (typeof code !== 'string' || code.length < 20 || code.length > 128) {
    return failure('invalid_pairing_code');
  }
  if (!Number.isFinite(now)) return failure('invalid_clock');
  if (!store || typeof store.verifyAndConsume !== 'function') {
    return failure('pairing_store_unavailable');
  }
  let result;
  try {
    result = store.verifyAndConsume({
      challengeId,
      ownerId: owner.ownerId,
      deviceId,
      codeDigest: digest(code).toString('hex'),
      now
    });
  } catch {
    return failure('pairing_store_error');
  }
  if (!result || result.ok !== true) return failure(result?.reasonCode || 'pairing_rejected');
  return {
    ok: true,
    reasonCode: 'pairing_challenge_verified',
    challengeId,
    deviceId,
    verifiedAt: new Date(now).toISOString(),
    authenticated: false,
    paired: false,
    executionAuthorized: false
  };
}

/** In-memory reference store; production deployments must inject an atomic durable store. */
export function createInMemoryPairingStore({ clock = Date.now } = {}) {
  if (typeof clock !== 'function') throw new TypeError('clock must be a function');
  const records = new Map();
  return Object.freeze({
    size() { return records.size; },
    insert(record) {
      if (records.has(record.challengeId)) return false;
      records.set(record.challengeId, { ...record });
      return true;
    },
    verifyAndConsume(input) {
      const record = records.get(input.challengeId);
      if (!record) return { ok: false, reasonCode: 'challenge_missing_or_consumed' };
      if (record.expiresAt <= input.now) {
        records.delete(input.challengeId);
        return { ok: false, reasonCode: 'challenge_expired' };
      }
      if (record.ownerId !== input.ownerId || record.deviceId !== input.deviceId) {
        return { ok: false, reasonCode: 'challenge_binding_mismatch' };
      }
      if (record.attempts >= record.maxAttempts) {
        records.delete(input.challengeId);
        return { ok: false, reasonCode: 'challenge_attempts_exhausted' };
      }
      const expected = Buffer.from(record.codeDigest, 'hex');
      const actual = Buffer.from(input.codeDigest, 'hex');
      const matches = expected.length === actual.length && timingSafeEqual(expected, actual);
      if (!matches) {
        record.attempts += 1;
        if (record.attempts >= record.maxAttempts) {
          records.delete(input.challengeId);
          return { ok: false, reasonCode: 'challenge_attempts_exhausted' };
        }
        return { ok: false, reasonCode: 'pairing_code_mismatch' };
      }
      records.delete(input.challengeId);
      return { ok: true };
    },
    pruneExpired(now = clock()) {
      let removed = 0;
      for (const [id, record] of records) {
        if (record.expiresAt <= now) {
          records.delete(id);
          removed += 1;
        }
      }
      return removed;
    }
  });
}
