import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validatePluginIntent } from './plugin-intents.mjs';

export const REGISTRY_LIMITS = Object.freeze({
  maxBytes: 32_000,
  maxPlugins: 64,
  maxCapabilities: 32,
  maxCards: 16,
  maxSuggestions: 16,
  maxParameters: 8,
  maxId: 64,
  maxShortText: 120,
  maxLongText: 2_000,
});

export const ALLOWED_CAPABILITIES = Object.freeze(new Set([
  'snapshot:summary',
  'virtual-files:list',
  'processes:read',
  'intent:process-control',
]));

const CARD_FIELDS = new Set(['mode', 'status', 'fileCount', 'storageUsed', 'processCount', 'runningProcessCount', 'uptimeSeconds']);
const FIELD_CAPABILITY = Object.freeze({
  mode: 'snapshot:summary',
  status: 'snapshot:summary',
  fileCount: 'snapshot:summary',
  storageUsed: 'snapshot:summary',
  processCount: 'snapshot:summary',
  runningProcessCount: 'snapshot:summary',
  uptimeSeconds: 'snapshot:summary',
});
const ID_PATTERN = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/;
const VERSION_PATTERN = /^\d+\.\d+\.\d+$/;
const CONTROL_PATTERN = /[\u0000-\u001f\u007f-\u009f]/u;
const PLACEHOLDER_PATTERN = /\{\{([^{}]+)\}\}/g;
const PLUGIN_KEYS = new Set(['id', 'name', 'version', 'apiVersion', 'description', 'publisher', 'capabilities', 'cards', 'suggestions']);
const CARD_KEYS = new Set(['id', 'title', 'body', 'fields']);
const SUGGESTION_KEYS = new Set(['id', 'label', 'intent', 'requiresConfirmation']);
const INTENT_KEYS = new Set(['type', 'parameters']);
const PARAMETER_KEYS = new Set(['processId']);

const isRecord = (value) => value !== null && typeof value === 'object' && !Array.isArray(value) && [Object.prototype, null].includes(Object.getPrototypeOf(value));
const exactKeys = (value, allowed, label) => {
  for (const key of Object.keys(value)) if (!allowed.has(key)) throw new Error(`${label} contains unsupported field: ${key}.`);
};
const text = (value, label, max) => {
  if (typeof value !== 'string' || value.length < 1 || value.length > max || CONTROL_PATTERN.test(value)) throw new Error(`${label} must be bounded text without control characters.`);
  return value;
};
const id = (value, label) => {
  const result = text(value, label, REGISTRY_LIMITS.maxId);
  if (!ID_PATTERN.test(result)) throw new Error(`${label} must use lowercase kebab-case.`);
  return result;
};
const boundedArray = (value, label, max) => {
  if (!Array.isArray(value) || value.length > max) throw new Error(`${label} must be an array of at most ${max} items.`);
  return value;
};
const unique = (values, label) => {
  if (new Set(values).size !== values.length) throw new Error(`${label} contains duplicate IDs.`);
};
const clone = (value) => JSON.parse(JSON.stringify(value));

function validateCard(value, capabilities, pluginId) {
  if (!isRecord(value)) throw new Error(`Plugin ${pluginId} contains an invalid card.`);
  exactKeys(value, CARD_KEYS, `Plugin ${pluginId} card`);
  const cardId = id(value.id, `Plugin ${pluginId} card id`);
  const title = text(value.title, `Plugin ${pluginId} card title`, REGISTRY_LIMITS.maxShortText);
  const body = text(value.body, `Plugin ${pluginId} card body`, REGISTRY_LIMITS.maxLongText);
  if (/[<>]/u.test(body) || /(?:https?:\/\/|javascript:)/iu.test(body)) throw new Error(`Plugin ${pluginId} card body contains unsupported markup or URL text.`);
  const placeholders = [...body.matchAll(PLACEHOLDER_PATTERN)].map((match) => match[1]);
  if (body.replace(PLACEHOLDER_PATTERN, '').includes('{{') || body.replace(PLACEHOLDER_PATTERN, '').includes('}}')) throw new Error(`Plugin ${pluginId} card body contains an invalid placeholder.`);
  for (const field of placeholders) {
    if (!CARD_FIELDS.has(field) || !capabilities.includes(FIELD_CAPABILITY[field])) throw new Error(`Plugin ${pluginId} card uses an unavailable field: ${field}.`);
  }
  const fields = boundedArray(value.fields, `Plugin ${pluginId} card fields`, 16).map((field) => {
    if (typeof field !== 'string' || !CARD_FIELDS.has(field) || !capabilities.includes(FIELD_CAPABILITY[field])) throw new Error(`Plugin ${pluginId} card declares an unavailable field.`);
    return field;
  });
  unique(fields, `Plugin ${pluginId} card fields`);
  return { id: cardId, title, body, fields };
}

function validateSuggestion(value, pluginId, capabilities) {
  if (!isRecord(value)) throw new Error(`Plugin ${pluginId} contains an invalid suggestion.`);
  exactKeys(value, SUGGESTION_KEYS, `Plugin ${pluginId} suggestion`);
  const suggestionId = id(value.id, `Plugin ${pluginId} suggestion id`);
  const label = text(value.label, `Plugin ${pluginId} suggestion label`, REGISTRY_LIMITS.maxShortText);
  if (value.requiresConfirmation !== true) throw new Error(`Plugin ${pluginId} suggestions must require confirmation.`);
  if (!isRecord(value.intent)) throw new Error(`Plugin ${pluginId} suggestion intent must be an object.`);
  exactKeys(value.intent, INTENT_KEYS, `Plugin ${pluginId} suggestion intent`);
  const intent = validatePluginIntent(value.intent, { capabilities, requireCapability: true });
  return { id: suggestionId, label, intent, requiresConfirmation: true };
}

export function validatePluginManifest(value) {
  if (!isRecord(value)) throw new Error('Plugin manifest must be an object.');
  exactKeys(value, PLUGIN_KEYS, 'Plugin manifest');
  const pluginId = id(value.id, 'Plugin id');
  if (value.apiVersion !== 1) throw new Error(`Plugin ${pluginId} requires API version 1.`);
  const version = text(value.version, `Plugin ${pluginId} version`, 32);
  if (!VERSION_PATTERN.test(version)) throw new Error(`Plugin ${pluginId} version must be numeric semver.`);
  const capabilities = boundedArray(value.capabilities, `Plugin ${pluginId} capabilities`, REGISTRY_LIMITS.maxCapabilities).map((capability) => {
    if (typeof capability !== 'string' || !ALLOWED_CAPABILITIES.has(capability)) throw new Error(`Plugin ${pluginId} declares an unsupported capability.`);
    return capability;
  });
  unique(capabilities, `Plugin ${pluginId} capabilities`);
  const cards = boundedArray(value.cards, `Plugin ${pluginId} cards`, REGISTRY_LIMITS.maxCards).map((card) => validateCard(card, capabilities, pluginId));
  unique(cards.map((card) => card.id), `Plugin ${pluginId} cards`);
  const suggestions = boundedArray(value.suggestions, `Plugin ${pluginId} suggestions`, REGISTRY_LIMITS.maxSuggestions).map((suggestion) => validateSuggestion(suggestion, pluginId, capabilities));
  unique(suggestions.map((suggestion) => suggestion.id), `Plugin ${pluginId} suggestions`);
  if (suggestions.length && !capabilities.includes('intent:process-control')) throw new Error(`Plugin ${pluginId} suggestions require intent:process-control.`);
  return {
    id: pluginId,
    name: text(value.name, `Plugin ${pluginId} name`, REGISTRY_LIMITS.maxShortText),
    version,
    apiVersion: 1,
    description: text(value.description, `Plugin ${pluginId} description`, REGISTRY_LIMITS.maxLongText),
    publisher: text(value.publisher, `Plugin ${pluginId} publisher`, REGISTRY_LIMITS.maxShortText),
    capabilities,
    cards,
    suggestions,
  };
}

export function validateRegistry(value) {
  if (!isRecord(value)) throw new Error('Plugin registry must be an object.');
  exactKeys(value, new Set(['schemaVersion', 'apiVersion', 'plugins']), 'Plugin registry');
  if (value.schemaVersion !== 1 || value.apiVersion !== 1) throw new Error('Plugin registry requires schema and API version 1.');
  const plugins = boundedArray(value.plugins, 'Plugin registry plugins', REGISTRY_LIMITS.maxPlugins).map(validatePluginManifest);
  unique(plugins.map((plugin) => plugin.id), 'Plugin registry plugins');
  return Object.freeze({ schemaVersion: 1, apiVersion: 1, plugins: clone(plugins) });
}

export async function loadPluginRegistry(file = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'plugins', 'registry.json')) {
  const raw = await readFile(file);
  if (raw.byteLength > REGISTRY_LIMITS.maxBytes) throw new Error('Plugin registry exceeds the 32 KB limit.');
  let parsed;
  try { parsed = JSON.parse(raw.toString('utf8')); } catch { throw new Error('Plugin registry is not valid JSON.'); }
  return validateRegistry(parsed);
}

function projectionValues(snapshot) {
  const system = snapshot?.system || {};
  const processes = Array.isArray(snapshot?.processes) ? snapshot.processes : [];
  return {
    mode: system.mode,
    status: system.status,
    fileCount: system.fileCount,
    storageUsed: system.storageUsed,
    processCount: processes.length,
    runningProcessCount: processes.filter((process) => process.status === 'running').length,
    uptimeSeconds: system.uptimeSeconds,
  };
}

export function projectPluginRegistry(registry, snapshot) {
  const values = projectionValues(snapshot);
  return {
    schemaVersion: registry.schemaVersion,
    apiVersion: registry.apiVersion,
    plugins: registry.plugins.map((plugin) => ({
      ...clone(plugin),
      cards: plugin.cards.map((card) => ({
        id: card.id,
        title: card.title,
        body: card.body.replace(PLACEHOLDER_PATTERN, (_, field) => String(values[field])),
        fields: card.fields.map((field) => ({ name: field, value: values[field] })),
      })),
    })),
  };
}

export function findPlugin(registry, pluginId) {
  return registry.plugins.find((plugin) => plugin.id === pluginId) || null;
}
