import test from 'node:test';
import assert from 'node:assert/strict';
import { getAICompanionPolicy, findAICompanionCapability, validateAICompanionIntent } from '../lib/ai-companion-policy.mjs';

test('publishes humanoid and XUI architecture with proposal-first execution', () => {
  const policy = getAICompanionPolicy();
  assert.equal(policy.assistant.id, 'adam');
  assert.equal(policy.assistant.presence, 'avatar-and-workspace');
  assert.equal(policy.execution.defaultMode, 'propose-first');
  assert.equal(policy.execution.autonomousHostExecution, false);
  assert.equal(policy.execution.externalActionsEnabled, false);
});

test('returns detached capability definitions', () => {
  const first = findAICompanionCapability('read-system-status');
  first.label = 'tampered';
  assert.notEqual(findAICompanionCapability('read-system-status').label, 'tampered');
});

test('requires confirmation for protected workspace reads and simulator actions', () => {
  assert.equal(validateAICompanionIntent({ capability: 'read-virtual-files' }).allowed, false);
  assert.equal(validateAICompanionIntent({ capability: 'read-virtual-files', confirmed: true }).allowed, true);
  assert.equal(validateAICompanionIntent({ capability: 'run-simulated-workflow', confirmed: true }).allowed, true);
});

test('proposal-only and disabled capabilities never authorize execution', () => {
  assert.equal(validateAICompanionIntent({ capability: 'prepare-file-change', confirmed: true }).allowed, false);
  assert.equal(validateAICompanionIntent({ capability: 'host-shell', confirmed: true }).allowed, false);
  assert.equal(validateAICompanionIntent({ capability: 'external-network-action', confirmed: true }).allowed, false);
});

test('rejects malformed and unknown intents', () => {
  assert.equal(validateAICompanionIntent(null).valid, false);
  assert.equal(validateAICompanionIntent({ capability: 'unknown' }).valid, false);
});
