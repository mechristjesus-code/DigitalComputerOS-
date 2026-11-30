/**
 * Read-only verifier for approval-ledger backup metadata.
 * This module never opens files, reads database pages, writes, restores, or connects to a network.
 */

const SHA256 = /^[a-f0-9]{64}$/i;
const ISO_UTC = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/;
const MAX_BACKUP_BYTES = 1_000_000_000_000;

function validTimestamp(value) {
  return typeof value === 'string' && ISO_UTC.test(value) &&
    Number.isFinite(Date.parse(value)) &&
    new Date(value).toISOString() === value;
}

function failure(reasonCode) {
  return { ok: false, reasonCode, restoreAuthorized: false };
}

/**
 * Compare a trusted manifest with metadata supplied by a separately audited,
 * read-only inspection adapter. No file path or database handle is accepted.
 */
export function verifyApprovalBackup({ manifest, observed, expected, now = Date.now(), maxAgeMs = 30 * 24 * 60 * 60 * 1000 } = {}) {
  if (!manifest || !observed || !expected ||
      typeof manifest !== 'object' || typeof observed !== 'object' || typeof expected !== 'object') {
    return failure('invalid_input');
  }

  const required = ['formatVersion', 'databaseId', 'schemaId', 'createdAt', 'sizeBytes', 'sha256'];
  for (const key of required) {
    if (!(key in manifest) || !(key in observed) || !(key in expected)) {
      return failure('missing_metadata');
    }
  }

  if (!Number.isSafeInteger(manifest.formatVersion) || manifest.formatVersion < 1 ||
      !Number.isSafeInteger(observed.formatVersion) || observed.formatVersion < 1 ||
      manifest.formatVersion !== observed.formatVersion ||
      manifest.formatVersion !== expected.formatVersion) {
    return failure('format_version_mismatch');
  }

  if (typeof manifest.databaseId !== 'string' || manifest.databaseId.length < 1 || manifest.databaseId.length > 128 ||
      typeof manifest.schemaId !== 'string' || manifest.schemaId.length < 1 || manifest.schemaId.length > 128 ||
      manifest.databaseId !== observed.databaseId || manifest.schemaId !== observed.schemaId ||
      manifest.databaseId !== expected.databaseId || manifest.schemaId !== expected.schemaId) {
    return failure('database_or_schema_mismatch');
  }

  if (!Number.isSafeInteger(manifest.sizeBytes) || manifest.sizeBytes < 1 || manifest.sizeBytes > MAX_BACKUP_BYTES ||
      !Number.isSafeInteger(observed.sizeBytes) || observed.sizeBytes < 1 ||
      manifest.sizeBytes !== observed.sizeBytes) {
    return failure('size_mismatch');
  }

  if (typeof manifest.sha256 !== 'string' || !SHA256.test(manifest.sha256) ||
      typeof observed.sha256 !== 'string' || !SHA256.test(observed.sha256) ||
      manifest.sha256.toLowerCase() !== observed.sha256.toLowerCase()) {
    return failure('checksum_mismatch');
  }

  if (!validTimestamp(manifest.createdAt) || !validTimestamp(observed.createdAt) ||
      manifest.createdAt !== observed.createdAt) {
    return failure('timestamp_mismatch');
  }

  if (!Number.isFinite(now) || !Number.isSafeInteger(maxAgeMs) || maxAgeMs < 1) {
    return failure('invalid_verification_clock');
  }
  const created = Date.parse(manifest.createdAt);
  if (created > now) return failure('backup_timestamp_in_future');
  if (now - created > maxAgeMs) return failure('backup_too_old');

  return {
    ok: true,
    reasonCode: 'backup_metadata_verified',
    restoreAuthorized: false,
    verifiedFields: required
  };
}
