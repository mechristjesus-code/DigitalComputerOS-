const INTENT_TYPES = new Set(['process.start', 'process.stop', 'process.restart']);
const STARTABLE_PROCESSES = new Set(['notes', 'studio', 'monitor']);
const CONTROLLABLE_PROCESSES = new Set(['assistant', 'notes', 'studio', 'monitor']);
const CORE_PROCESSES = new Set(['kernel', 'storage', 'network']);

const isRecord = (value) => value !== null && typeof value === 'object' && !Array.isArray(value) && [Object.prototype, null].includes(Object.getPrototypeOf(value));

export function validatePluginIntent(intent, { capabilities = [], requireCapability = true } = {}) {
  if (!isRecord(intent)) throw new Error('Plugin intent must be an object.');
  const keys = Object.keys(intent);
  if (keys.length !== 2 || !keys.includes('type') || !keys.includes('parameters')) throw new Error('Plugin intent has unsupported fields.');
  if (!INTENT_TYPES.has(intent.type)) throw new Error('Plugin intent type is not allowlisted.');
  if (requireCapability && !capabilities.includes('intent:process-control')) throw new Error('Plugin lacks intent:process-control capability.');
  if (!isRecord(intent.parameters) || Object.keys(intent.parameters).length !== 1 || typeof intent.parameters.processId !== 'string') throw new Error('Plugin process intent requires only processId.');
  const processId = intent.parameters.processId;
  if (!/^[a-z0-9-]{1,32}$/.test(processId)) throw new Error('Plugin process ID is invalid.');
  if (CORE_PROCESSES.has(processId)) throw new Error('Core processes cannot be controlled by plugins.');
  if (intent.type === 'process.start' && !STARTABLE_PROCESSES.has(processId)) throw new Error('That process is not in the approved start catalog.');
  if (intent.type !== 'process.start' && !CONTROLLABLE_PROCESSES.has(processId)) throw new Error('That process is not in the approved control catalog.');
  return { type: intent.type, parameters: { processId } };
}

export function validateConfirmedPluginRequest(payload, plugin) {
  if (!isRecord(payload) || payload.confirmed !== true) throw new Error('Plugin actions require explicit confirmation.');
  if (typeof payload.suggestionId !== 'string' || !plugin) throw new Error('Plugin suggestion was not found.');
  const suggestion = plugin.suggestions.find((item) => item.id === payload.suggestionId);
  if (!suggestion) throw new Error('Plugin suggestion was not found.');
  const intent = validatePluginIntent(payload.intent, { capabilities: plugin.capabilities, requireCapability: true });
  if (JSON.stringify(intent) !== JSON.stringify(suggestion.intent)) throw new Error('Plugin intent does not match the registered suggestion.');
  return intent;
}

export const PLUGIN_INTENT_TYPES = Object.freeze([...INTENT_TYPES]);
