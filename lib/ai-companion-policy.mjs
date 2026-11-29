const CAPABILITIES = Object.freeze([
  { id: 'read-system-status', label: 'Read simulator status', mode: 'allowlisted-read', approval: false },
  { id: 'read-virtual-files', label: 'Read virtual workspace files', mode: 'allowlisted-read', approval: true },
  { id: 'prepare-file-change', label: 'Prepare a proposed file change', mode: 'proposal-only', approval: true },
  { id: 'run-simulated-workflow', label: 'Run an approved simulated workflow', mode: 'confirmed-simulator-action', approval: true },
  { id: 'external-network-action', label: 'Perform an external network action', mode: 'disabled', approval: true },
  { id: 'host-shell', label: 'Execute host shell commands', mode: 'disabled', approval: true },
]);

export function getAICompanionPolicy() {
  return {
    schemaVersion: 1,
    assistant: { id: 'adam', displayName: 'ADAM', role: 'AI companion', presence: 'avatar-and-workspace' },
    companionModules: [
      { id: 'luna', role: 'conversation-context-and-user-approved-memory' },
      { id: 'nexus', role: 'agent-coordination-and-message-routing' },
      { id: 'xui', role: 'extended-interactive-workspace' },
      { id: 'voice', role: 'speech-input-and-speech-output-adapter' },
    ],
    execution: { defaultMode: 'propose-first', autonomousHostExecution: false, externalActionsEnabled: false },
    capabilities: CAPABILITIES.map((item) => ({ ...item })),
    approvalRules: [
      'Never treat model output as authorization.',
      'Require an authenticated session for protected simulator data.',
      'Require explicit owner confirmation for every state-changing action.',
      'Keep external network and host-shell capabilities disabled.',
      'Record proposed action, approval decision, and result in an audit event.',
    ],
  };
}

export function findAICompanionCapability(id) {
  const item = CAPABILITIES.find((capability) => capability.id === id);
  return item ? { ...item } : null;
}

export function validateAICompanionIntent(intent) {
  if (!intent || typeof intent !== 'object' || Array.isArray(intent)) {
    return { valid: false, allowed: false, reason: 'Intent must be an object.' };
  }
  const capability = findAICompanionCapability(intent.capability);
  if (!capability) return { valid: false, allowed: false, reason: 'Unknown capability.' };
  if (capability.mode === 'disabled') {
    return { valid: true, allowed: false, requiresApproval: true, reason: 'Capability is disabled by policy.' };
  }
  if (capability.approval && intent.confirmed !== true) {
    return { valid: true, allowed: false, requiresApproval: true, reason: 'Explicit owner confirmation is required.' };
  }
  return {
    valid: true,
    allowed: capability.mode !== 'proposal-only',
    requiresApproval: capability.approval,
    mode: capability.mode,
    reason: capability.mode === 'proposal-only' ? 'Proposal may be prepared but not executed.' : 'Intent passed policy validation; the target operation must still enforce its own authorization.',
  };
}
