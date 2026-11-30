import test from 'node:test';
import assert from 'node:assert/strict';
import { digestApprovalPayload, evaluateOpenClawPolicy } from '../integrations/openclaw/policy-gate.mjs';

const NOW = Date.parse('2026-11-30T12:00:00.000Z');
const policy = {
  schemaVersion: 1,
  ownerControlled: true,
  defaultPermission: 'deny',
  permissions: {
    read_minimized_simulated_context: 'allow',
    read_file_contents: 'deny',
    execute_shell: 'deny',
    modify_project_files: 'approval_required',
    github_push: 'approval_required'
  },
  selfEscalation: false,
  agentMayApproveOwnActions: false,
  policyChangesRequireOwner: true
};
const payload = { path: 'docs/plan.md', operation: 'update', content: 'draft' };
const approval = (overrides = {}) => ({
  approvalId: 'approval_123456',
  approverRole: 'owner',
  ownerApproved: true,
  selfApproved: false,
  action: 'modify_project_files',
  payloadDigest: digestApprovalPayload(payload),
  expiresAt: new Date(NOW + 60_000).toISOString(),
  ...overrides
});

test('allows only the explicitly minimized simulated-context read', () => {
  const result = evaluateOpenClawPolicy({ action: 'read_minimized_simulated_context', policy, now: NOW });
  assert.equal(result.decision, 'allow_read_only');
  assert.equal(result.executionAllowed, true);
});

test('denies unknown, unlisted, and explicitly denied actions by default', () => {
  assert.equal(evaluateOpenClawPolicy({ action: 'run_arbitrary_code', policy, now: NOW }).reasonCode, 'unknown_action');
  assert.equal(evaluateOpenClawPolicy({ action: 'read_environment', policy, now: NOW }).decision, 'deny');
  assert.equal(evaluateOpenClawPolicy({ action: 'read_file_contents', policy, now: NOW }).decision, 'deny');
  assert.equal(evaluateOpenClawPolicy({ action: 'execute_shell', policy, now: NOW }).decision, 'deny');
});

test('approval-required actions never execute directly', () => {
  const result = evaluateOpenClawPolicy({ action: 'modify_project_files', policy, payload, now: NOW });
  assert.equal(result.decision, 'approval_required');
  assert.equal(result.executionAllowed, false);
});

test('valid owner approval is verified but remains pending atomic consumption', () => {
  const result = evaluateOpenClawPolicy({
    action: 'modify_project_files', policy, payload, approval: approval(), now: NOW
  });
  assert.equal(result.decision, 'approval_verified_pending_consumption');
  assert.equal(result.approvalValid, true);
  assert.equal(result.executionAllowed, false);
});

test('approval cannot be reused for a different payload or action', () => {
  assert.equal(evaluateOpenClawPolicy({
    action: 'modify_project_files', policy,
    payload: { ...payload, content: 'changed' }, approval: approval(), now: NOW
  }).approvalValid, false);
  assert.equal(evaluateOpenClawPolicy({
    action: 'github_push', policy, payload, approval: approval(), now: NOW
  }).approvalValid, false);
});

test('expired, self-approved, and non-owner approvals fail closed', () => {
  for (const invalid of [
    approval({ expiresAt: new Date(NOW).toISOString() }),
    approval({ selfApproved: true }),
    approval({ approverRole: 'agent' }),
    approval({ ownerApproved: false })
  ]) {
    const result = evaluateOpenClawPolicy({
      action: 'modify_project_files', policy, payload, approval: invalid, now: NOW
    });
    assert.equal(result.approvalValid, false);
    assert.equal(result.executionAllowed, false);
  }
});

test('malformed policy and unsafe allow rules fail closed', () => {
  assert.equal(evaluateOpenClawPolicy({ action: 'modify_project_files', policy: {}, now: NOW }).reasonCode, 'invalid_policy');
  const unsafe = { ...policy, permissions: { ...policy.permissions, execute_shell: 'allow' } };
  assert.equal(evaluateOpenClawPolicy({ action: 'execute_shell', policy: unsafe, now: NOW }).reasonCode, 'unsafe_allow_rule');
});

test('payload digest is stable across key order and rejects non-JSON data', () => {
  assert.equal(digestApprovalPayload({ a: 1, b: { c: 2 } }), digestApprovalPayload({ b: { c: 2 }, a: 1 }));
  assert.throws(() => digestApprovalPayload({ value: undefined }));
});
