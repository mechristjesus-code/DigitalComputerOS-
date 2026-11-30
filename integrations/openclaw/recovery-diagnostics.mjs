const ALLOWED = new Set(['ledger_audit_failed','ledger_schema_invalid','ledger_integrity_failed','ledger_malformed_records','backup_metadata_invalid','backup_too_old','backup_identity_mismatch','backup_digest_mismatch','backup_timestamp_invalid','unknown_blocker']);
const MAX_EVENTS = 100;
const MAX_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;
const ISO_UTC = /^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}\\.\\d{3}Z$/;
function validTimestamp(value) {
  if (typeof value !== 'string' || !ISO_UTC.test(value)) return false;
  const time = Date.parse(value);
  return Number.isFinite(time) && new Date(time).toISOString() === value;
}
function blockersOf(assessment) {
  const supplied = Array.isArray(assessment?.reasonCodes) ? assessment.reasonCodes : [];
  const codes = supplied.filter(code => typeof code === 'string' && ALLOWED.has(code));
  return [...new Set(codes.length ? codes : ['unknown_blocker'])];
}
export function summarizeRecoveryIncidents(events, { now = new Date().toISOString(), windowMs = 7 * 24 * 60 * 60 * 1000 } = {}) {
  if (!Array.isArray(events)) throw new TypeError('events must be an array');
  if (!validTimestamp(now)) throw new TypeError('now must be a canonical UTC timestamp');
  if (!Number.isSafeInteger(windowMs) || windowMs < 1 || windowMs > MAX_WINDOW_MS) throw new RangeError('windowMs is outside the supported range');
  const nowMs = Date.parse(now);
  const normalized = events.slice(-MAX_EVENTS).filter(event => event && validTimestamp(event.at) && Date.parse(event.at) <= nowMs && nowMs - Date.parse(event.at) <= MAX_WINDOW_MS && ['blocked','ready_for_owner_review'].includes(event.assessment?.status));
  const frequencies = Object.create(null);
  let blocked = 0, ready = 0, recent = 0;
  for (const event of normalized) {
    if (nowMs - Date.parse(event.at) <= windowMs) recent++;
    if (event.assessment.status === 'ready_for_owner_review') { ready++; continue; }
    blocked++;
    for (const code of blockersOf(event.assessment)) frequencies[code] = (frequencies[code] || 0) + 1;
  }
  const repeatedBlockers = Object.entries(frequencies).filter(([,count]) => count >= 2).sort(([a],[b]) => a.localeCompare(b)).map(([code,count]) => ({code,count}));
  return Object.freeze({ok:true,eventCount:normalized.length,recentEventCount:recent,blockedCount:blocked,readyForOwnerReviewCount:ready,blockerFrequencies:Object.freeze({...frequencies}),repeatedBlockers:Object.freeze(repeatedBlockers),persistenceEnabled:false,restoreAuthorized:false,executionStarted:false});
}
export const RECOVERY_DIAGNOSTICS_LIMITS = Object.freeze({maxEvents:MAX_EVENTS,maxWindowMs:MAX_WINDOW_MS});
