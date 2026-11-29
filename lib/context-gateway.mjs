export const CONTEXT_GATEWAY_SCHEMA_VERSION = 1;
export const CONTEXT_GATEWAY_MAX_BYTES = 16_000;

const PROCESS_CATALOG = Object.freeze({
  kernel: { name: 'Core Scheduler', kind: 'system' },
  storage: { name: 'Virtual Storage', kind: 'system' },
  network: { name: 'Loopback Network', kind: 'system' },
  assistant: { name: 'AI Assistant', kind: 'optional' },
  notes: { name: 'Notes Workspace', kind: 'app' },
  studio: { name: 'Project Studio', kind: 'app' },
  monitor: { name: 'Resource Monitor', kind: 'app' },
});
const PROCESS_STATUSES = new Set(['running', 'stopped']);
const SERVICE_STATUSES = new Set(['online', 'simulated', 'offline', 'degraded']);
const COMPONENT_STATUSES = new Set(['available', 'planned']);

function boundedText(value, maximum) {
  if (typeof value !== 'string') return '';
  return value.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, maximum);
}

function boundedNumber(value, maximum) {
  return Number.isFinite(value) ? Math.max(0, Math.min(maximum, value)) : 0;
}

function boundedCount(value, maximum) {
  return Math.floor(boundedNumber(value, maximum));
}

function projectArchitecture(architecture) {
  const layers = Array.isArray(architecture?.layers) ? architecture.layers.slice(0, 7) : [];
  return {
    release: boundedText(architecture?.release, 32),
    summary: {
      layerCount: boundedCount(architecture?.summary?.layerCount, 7),
      componentCount: boundedCount(architecture?.summary?.componentCount, 64),
      availableCount: boundedCount(architecture?.summary?.availableCount, 64),
      plannedCount: boundedCount(architecture?.summary?.plannedCount, 64),
    },
    layers: layers.map((layer) => ({
      id: boundedText(layer?.id, 32),
      name: boundedText(layer?.name, 64),
      description: boundedText(layer?.description, 180),
      components: (Array.isArray(layer?.components) ? layer.components.slice(0, 8) : []).map((component) => ({
        id: boundedText(component?.id, 32),
        name: boundedText(component?.name, 64),
        status: COMPONENT_STATUSES.has(component?.status) ? component.status : 'planned',
        implementation: boundedText(component?.implementation, 180),
      })),
    })),
  };
}

function projectServices(services) {
  const list = Array.isArray(services?.services) ? services.services.slice(0, 16) : [];
  return {
    summary: {
      serviceCount: boundedCount(services?.summary?.serviceCount, 16),
      onlineCount: boundedCount(services?.summary?.onlineCount, 16),
      simulatedCount: boundedCount(services?.summary?.simulatedCount, 16),
      dependencyCount: boundedCount(services?.summary?.dependencyCount, 64),
    },
    services: list.map((service) => ({
      id: boundedText(service?.id, 32),
      name: boundedText(service?.name, 64),
      status: SERVICE_STATUSES.has(service?.status) ? service.status : 'simulated',
      dependencies: (Array.isArray(service?.dependencies) ? service.dependencies : [])
        .filter((dependency) => typeof dependency === 'string' && /^[a-z][a-z0-9-]{0,31}$/.test(dependency))
        .slice(0, 8),
    })),
  };
}

/**
 * Project only explicitly approved simulated metadata. In particular this function
 * never reads snapshot.files, snapshot.activity, host diagnostics, credentials, or
 * arbitrary process names/details into assistant context.
 */
export function buildAssistantContext({ snapshot, architecture, services }) {
  const sourceSystem = snapshot?.system || {};
  const processes = Array.isArray(snapshot?.processes) ? snapshot.processes : [];
  const context = {
    schemaVersion: CONTEXT_GATEWAY_SCHEMA_VERSION,
    mode: 'simulated',
    system: {
      name: 'DC / OS',
      status: ['operational', 'degraded', 'offline'].includes(sourceSystem.status) ? sourceSystem.status : 'unknown',
      cpuPercent: boundedNumber(sourceSystem.cpu, 100),
      memoryPercent: boundedNumber(sourceSystem.memory, 100),
      uptimeSeconds: boundedCount(sourceSystem.uptimeSeconds, 2_147_483_647),
      virtualFileCount: boundedCount(sourceSystem.fileCount, 100),
      virtualStorageUsedBytes: boundedCount(sourceSystem.storageUsed, 3_200_000),
    },
    processes: processes.slice(0, 16).flatMap((process) => {
      const definition = PROCESS_CATALOG[process?.id];
      if (!definition) return [];
      return [{
        id: process.id,
        name: definition.name,
        kind: definition.kind,
        status: PROCESS_STATUSES.has(process.status) ? process.status : 'stopped',
      }];
    }),
    architecture: projectArchitecture(architecture),
    services: projectServices(services),
    boundaries: {
      readOnly: true,
      fileContentsIncluded: false,
      secretsIncluded: false,
      hostDiagnosticsIncluded: false,
      hostShellAccess: false,
      stateMutationAllowed: false,
    },
  };

  if (Buffer.byteLength(JSON.stringify(context), 'utf8') > CONTEXT_GATEWAY_MAX_BYTES) {
    throw new Error('Assistant context projection exceeded its configured size limit.');
  }
  return context;
}
