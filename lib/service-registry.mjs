// Descriptive service registry for the local simulator.
// This catalog reports application services; it does not start host daemons.
export const SERVICE_REGISTRY_SCHEMA_VERSION = 1;

const DEFINITIONS = Object.freeze([
  Object.freeze({
    id: 'web',
    name: 'Dashboard API',
    status: 'online',
    detail: 'Local Node.js application process',
    dependencies: Object.freeze(['files']),
  }),
  Object.freeze({
    id: 'files',
    name: 'Virtual workspace',
    status: 'online',
    detail: 'App-owned virtual file storage',
    dependencies: Object.freeze([]),
  }),
  Object.freeze({
    id: 'network',
    name: 'Network adapter',
    status: 'simulated',
    detail: 'Loopback-only simulator; no virtual NIC or packet router',
    dependencies: Object.freeze([]),
  }),
]);

const clone = (value) => JSON.parse(JSON.stringify(value));

export function validateServiceDefinitions(definitions = DEFINITIONS) {
  if (!Array.isArray(definitions) || definitions.length < 1 || definitions.length > 32) {
    throw new Error('Service registry must contain between 1 and 32 definitions.');
  }

  const ids = new Set();
  for (const service of definitions) {
    if (!service || typeof service !== 'object' || Array.isArray(service)) {
      throw new Error('Service definition must be an object.');
    }
    if (typeof service.id !== 'string' || !/^[a-z][a-z0-9-]{0,31}$/.test(service.id)) {
      throw new Error('Service ID is invalid.');
    }
    if (ids.has(service.id)) throw new Error(`Duplicate service ID: ${service.id}`);
    ids.add(service.id);
    if (typeof service.name !== 'string' || !service.name.trim() || service.name.length > 80) {
      throw new Error(`Service ${service.id} has an invalid name.`);
    }
    if (!['online', 'simulated', 'offline', 'degraded'].includes(service.status)) {
      throw new Error(`Service ${service.id} has an invalid status.`);
    }
    if (typeof service.detail !== 'string' || service.detail.length > 240) {
      throw new Error(`Service ${service.id} has invalid detail text.`);
    }
    if (!Array.isArray(service.dependencies) || service.dependencies.length > 32 ||
        service.dependencies.some((dependency) => typeof dependency !== 'string')) {
      throw new Error(`Service ${service.id} has invalid dependencies.`);
    }
  }

  for (const service of definitions) {
    for (const dependency of service.dependencies) {
      if (!ids.has(dependency)) throw new Error(`Service ${service.id} depends on unknown service ${dependency}.`);
      if (dependency === service.id) throw new Error(`Service ${service.id} cannot depend on itself.`);
    }
  }

  const byId = new Map(definitions.map((service) => [service.id, service]));
  const visiting = new Set();
  const visited = new Set();
  function visit(id) {
    if (visiting.has(id)) throw new Error('Service dependency cycle detected.');
    if (visited.has(id)) return;
    visiting.add(id);
    for (const dependency of byId.get(id).dependencies) visit(dependency);
    visiting.delete(id);
    visited.add(id);
  }
  for (const id of ids) visit(id);
  return true;
}

export function getServiceSnapshot(fileCount = 0) {
  if (!Number.isSafeInteger(fileCount) || fileCount < 0 || fileCount > 100) {
    throw new RangeError('Virtual file count must be an integer from 0 to 100.');
  }
  validateServiceDefinitions();
  const services = DEFINITIONS.map((service) => ({
    id: service.id,
    name: service.name,
    status: service.status,
    detail: service.id === 'files' ? `${fileCount} virtual files` : service.detail,
    dependencies: [...service.dependencies],
  }));
  return {
    schemaVersion: SERVICE_REGISTRY_SCHEMA_VERSION,
    mode: 'simulated',
    summary: {
      serviceCount: services.length,
      onlineCount: services.filter((service) => service.status === 'online').length,
      simulatedCount: services.filter((service) => service.status === 'simulated').length,
      dependencyCount: services.reduce((total, service) => total + service.dependencies.length, 0),
    },
    services,
  };
}

export function getServiceDefinitions() {
  validateServiceDefinitions();
  return clone(DEFINITIONS);
}
