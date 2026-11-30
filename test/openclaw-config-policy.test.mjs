import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const readJson = async (path) => JSON.parse(
  await readFile(new URL(path, import.meta.url), 'utf8')
);

test('OpenClaw integration remains disabled by default', async () => {
  const config = await readJson('../integrations/openclaw/config.example.json');
  assert.equal(config.enabled, false);
  assert.equal(config.connectOnStartup, false);
  assert.equal(config.gateway.healthCheckEnabled, false);
  assert.equal(config.providers.enabled, false);
  assert.equal(config.agents.enabled, false);
  assert.equal(config.memory.enabled, false);
  assert.equal(config.memory.importExistingData, false);
});

test('Gateway example is loopback-only and contains no embedded credentials', async () => {
  const config = await readJson('../integrations/openclaw/config.example.json');
  const endpoint = new URL(config.gateway.endpoint);
  assert.equal(endpoint.protocol, 'ws:');
  assert.ok(['localhost', '127.0.0.1', '[::1]'].includes(endpoint.hostname));
  assert.equal(endpoint.username, '');
  assert.equal(endpoint.password, '');
  assert.equal(endpoint.search, '');
  assert.equal(endpoint.hash, '');
  assert.equal(config.gateway.expectedHostMode, 'loopback');
});

test('provider credentials are restricted to server environment configuration', async () => {
  const config = await readJson('../integrations/openclaw/config.example.json');
  assert.equal(config.providers.credentialSource, 'server-environment-only');
  assert.deepEqual(config.providers.allowlist, []);
  assert.doesNotMatch(JSON.stringify(config), /(?:sk-[A-Za-z0-9]{12,}|Bearer\s+[A-Za-z0-9._-]{12,})/i);
});

test('agent policy defaults to deny and blocks direct host access', async () => {
  const policy = await readJson('../integrations/openclaw/policy.json');
  assert.equal(policy.defaultPermission, 'deny');
  assert.equal(policy.ownerControlled, true);
  assert.equal(policy.selfEscalation, false);
  assert.equal(policy.agentMayApproveOwnActions, false);
  for (const capability of [
    'read_file_contents',
    'read_host_diagnostics',
    'read_environment',
    'read_credentials',
    'execute_shell'
  ]) {
    assert.equal(policy.permissions[capability], 'deny', capability);
  }
});

test('every consequential permission requires explicit approval', async () => {
  const policy = await readJson('../integrations/openclaw/policy.json');
  for (const capability of [
    'modify_project_files',
    'delete_project_files',
    'install_packages',
    'git_commit',
    'github_push',
    'publish_external_content',
    'send_messages_or_email',
    'external_network_actions'
  ]) {
    assert.equal(policy.permissions[capability], 'approval_required', capability);
  }
  assert.deepEqual(policy.approvalRequirements, {
    freshPerAction: true,
    singleUse: true,
    bindToExactPayload: true,
    expiryRequired: true,
    recheckAtExecution: true
  });
});
