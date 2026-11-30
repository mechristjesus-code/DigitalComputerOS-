import { createHash } from 'node:crypto';

const ACTIONS = new Set([
  'read_minimized_simulated_context',
  'read_virtual_file_locations',
  'read_file_contents',
  'read_host_diagnostics',
  'read_environment',
  'read_credentials',
  'modify_project_files',
  'delete_project_files',
  'execute_shell',
  'install_packages',
  'git_commit',
  'github_push',
  'publish_external_content',
  'send_messages_or_email',
  'external_network_actions'
]);
const MAX_PAYLOAD_BYTES = 16_000;

function stableValue(value, depth = 0) {
  if (depth > 16) throw new TypeError('Payload nesting limit exceeded.');
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return value;
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (Array.isArray(value)) return value.map((item) => stableValue(item, depth + 1));
  if (!value || typeof value !== 'object' || Object.getPrototypeOf(value) !== Object.prototype) {
    throw new TypeError('Payload must contain only plain JSON data.');
  }
  return Object.fromEntries(Object.keys(value).sort().map((key) => [key, stableValue(value[key], depth + 1)]));
}

export function digestApprovalPayload(payload) {
  const canonical = JSON.stringify(stableValue(payload));
  if (Buffer.byteLength(canonical, 'utf8') > MAX_PAYLOAD_BYTES) {
    throw new RangeError('Approval payload exceeds the configured size limit.');
  }
  return createHash('sha256').update(canonical, 'utf8').digest('hex');
}

function deny(reasonCode) {
  return {
    decision: 'deny',
    reasonCode,
    approvalValid: false,
    executionAllowed: false
  };
}

function verifyApproval(approval, action, payload, now) {
  if (!approval || typeof approval !== 'object' || Array.isArray(approval)) return false;
  if (approval.approverRole !== 'owner' || approval.ownerApproved !== true) return false;
  if (approval.selfApproved === true || approval.action !== action) return false;
  if (typeof approval.approvalId !== 'string' || !/^[A-Za-z0-9_-]{8,128}$/.test(approval.approvalId)) return false;
  if (typeof approval.payloadDigest !== 'string' || !/^[a-f0-9]{64}$/.test(approval.payloadDigest)) return false;
  if (typeof approval.expiresAt !== 'string' || approval.expiresAt.length > 32) return false;
  const expiresAt = Date.parse(approval.expiresAt);
  if (!Number.isFinite(expiresAt) || new Date(expiresAt).toISOString() !== approval.expiresAt || expiresAt <= now) return false;
  try {
    return approval.payloadDigest === digestApprovalPayload(payload);
  } catch {
    return false;
  }
}

/**
 * Evaluate an OpenClaw action against the static owner policy.
 *
 * This is a pure policy check, not an execution or approval-consumption service.
 * Even a matching owner approval remains pending until a future server-side
 * store atomically consumes its single-use approval record at execution time.
 */
export function evaluateOpenClawPolicy({
  action,
  policy,
  payload = {},
  approval = null,
  now = Date.now()
} = {}) {
  if (!ACTIONS.has(action)) return deny('unknown_action');
  if (!Number.isFinite(now)) return deny('invalid_clock');
  if (!policy || typeof policy !== 'object' || Array.isArray(policy) ||
      policy.schemaVersion !== 1 || policy.defaultPermission !== 'deny' ||
      policy.ownerControlled !== true || !policy.permissions ||
      typeof policy.permissions !== 'object' || Array.isArray(policy.permissions) ||
      policy.selfEscalation !== false || policy.agentMayApproveOwnActions !== false ||
      policy.policyChangesRequireOwner !== true) {
    return deny('invalid_policy');
  }

  const permission = policy.permissions[action];
  if (permission === 'deny' || permission === undefined) return deny('policy_denied');
  if (permission === 'allow') {
    if (action !== 'read_minimized_simulated_context') return deny('unsafe_allow_rule');
    return {
      decision: 'allow_read_only',
      reasonCode: 'owner_policy_allowlist',
      approvalValid: false,
      executionAllowed: true
    };
  }
  if (permission !== 'approval_required') return deny('invalid_permission');

  const approvalValid = verifyApproval(approval, action, payload, now);
  return {
    decision: approvalValid ? 'approval_verified_pending_consumption' : 'approval_required',
    reasonCode: approvalValid ? 'approval_matches_payload' : 'owner_approval_missing_or_invalid',
    approvalValid,
    executionAllowed: false
  };
}
