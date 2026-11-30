const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);
const MAX_CONTEXT_BYTES = 16_000;

function boundedText(value, max = 120) {
  if (typeof value !== 'string') return '';
  return value.replace(/[\\u0000-\\u001f\\u007f]/g, ' ').replace(/\\s+/g, ' ').trim().slice(0, max);
}

function boundedNumber(value, max = 2_147_483_647) {
  return Number.isFinite(value) ? Math.max(0, Math.min(max, value)) : 0;
}

/**
 * Validate an OpenClaw WebSocket endpoint without contacting it.
 * Plain ws:// is permitted only for loopback development; remote endpoints
 * must use wss://. Credentials, query strings, and fragments are forbidden.
 */
export function validateGatewayEndpoint(value) {
  if (typeof value !== 'string' || value.length > 2048) {
    throw new TypeError('Gateway endpoint must be a URL string no longer than 2048 characters.');
  }
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new TypeError('Gateway endpoint must be a valid absolute URL.');
  }
  if (!['ws:', 'wss:'].includes(url.protocol)) {
    throw new TypeError('Gateway endpoint must use ws:// or wss://.');
  }
  if (url.username || url.password || url.search || url.hash) {
    throw new TypeError('Gateway endpoint must not contain credentials, query strings, or fragments.');
  }
  if (url.protocol === 'ws:' && !LOOPBACK_HOSTS.has(url.hostname.toLowerCase())) {
    throw new TypeError('Non-loopback Gateway endpoints must use wss://.');
  }
  if (!url.hostname) throw new TypeError('Gateway endpoint host is required.');
  return url.toString();
}

/**
 * Project only an explicitly read-only, simulated Context Gateway response.
 * This is a minimization helper, not an authentication or authorization layer.
 */
export function projectReadOnlyContext(source) {
  if (!source || typeof source !== 'object' || Array.isArray(source)) {
    throw new TypeError('Context must be an object.');
  }
  if (source.mode !== 'simulated' || source.boundaries?.readOnly !== true) {
    throw new TypeError('Only explicitly read-only simulated context is accepted.');
  }

  const system = source.system && typeof source.system === 'object' ? source.system : {};
  const architecture = source.architecture && typeof source.architecture === 'object' ? source.architecture : {};
  const summary = architecture.summary && typeof architecture.summary === 'object' ? architecture.summary : {};
  const serviceSource = source.services && typeof source.services === 'object' ? source.services : {};
  const serviceSummary = serviceSource.summary && typeof serviceSource.summary === 'object' ? serviceSource.summary : {};

  const result = {
    schemaVersion: 1,
    mode: 'simulated',
    system: {
      name: boundedText(system.name, 48),
      status: ['operational', 'degraded', 'offline', 'unknown'].includes(system.status) ? system.status : 'unknown',
      cpuPercent: boundedNumber(system.cpuPercent, 100),
      memoryPercent: boundedNumber(system.memoryPercent, 100),
      uptimeSeconds: boundedNumber(system.uptimeSeconds),
      virtualFileCount: boundedNumber(system.virtualFileCount, 100),
      virtualStorageUsedBytes: boundedNumber(system.virtualStorageUsedBytes, 3_200_000)
    },
    architecture: {
      release: boundedText(architecture.release, 32),
      summary: {
        layerCount: boundedNumber(summary.layerCount, 7),
        componentCount: boundedNumber(summary.componentCount, 64),
        availableCount: boundedNumber(summary.availableCount, 64),
        plannedCount: boundedNumber(summary.plannedCount, 64)
      }
    },
    services: {
      summary: {
        serviceCount: boundedNumber(serviceSummary.serviceCount, 16),
        onlineCount: boundedNumber(serviceSummary.onlineCount, 16),
        simulatedCount: boundedNumber(serviceSummary.simulatedCount, 16),
        dependencyCount: boundedNumber(serviceSummary.dependencyCount, 64)
      },
      services: (Array.isArray(serviceSource.services) ? serviceSource.services : []).slice(0, 16).map((item) => ({
        id: boundedText(item?.id, 32),
        name: boundedText(item?.name, 64),
        status: ['online', 'simulated', 'offline', 'degraded'].includes(item?.status) ? item.status : 'unknown'
      }))
    },
    boundaries: {
      readOnly: true,
      fileContentsIncluded: false,
      credentialsIncluded: false,
      hostDiagnosticsIncluded: false,
      shellAccess: false,
      stateMutationAllowed: false
    }
  };

  if (Buffer.byteLength(JSON.stringify(result), 'utf8') > MAX_CONTEXT_BYTES) {
    throw new RangeError('Projected context exceeds the configured size limit.');
  }
  return result;
}
