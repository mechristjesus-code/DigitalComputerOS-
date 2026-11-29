import os from 'node:os';

export const HOST_DIAGNOSTICS_SCHEMA_VERSION = 1;

// This function is called only by the authenticated, explicitly requested API route.
// It intentionally excludes hostname, username, environment variables, paths,
// network addresses, device identifiers, and per-process details.
export function getHostDiagnostics({
  platform = os.platform(),
  arch = os.arch(),
  nodeVersion = process.version,
  cpus = (() => { const detected = os.cpus(); return detected.length ? detected : Array.from({ length: os.availableParallelism?.() || 1 }, () => ({})); })(),
  totalMemoryBytes = os.totalmem(),
  freeMemoryBytes = os.freemem(),
  uptimeSeconds = os.uptime(),
} = {}) {
  if (typeof platform !== 'string' || platform.length < 1 || platform.length > 32
    || typeof arch !== 'string' || arch.length < 1 || arch.length > 32
    || typeof nodeVersion !== 'string' || nodeVersion.length < 1 || nodeVersion.length > 32
    || !Array.isArray(cpus) || cpus.length < 1 || cpus.length > 512
    || !Number.isSafeInteger(totalMemoryBytes) || totalMemoryBytes < 1
    || !Number.isSafeInteger(freeMemoryBytes) || freeMemoryBytes < 0
    || freeMemoryBytes > totalMemoryBytes
    || !Number.isFinite(uptimeSeconds) || uptimeSeconds < 0) {
    throw new Error('Host diagnostics input is invalid.');
  }

  const logicalCores = cpus.length;
  const usedMemoryBytes = totalMemoryBytes - freeMemoryBytes;
  const nodeMajor = Number(nodeVersion.replace(/^v/, '').split('.')[0]);
  return {
    schemaVersion: HOST_DIAGNOSTICS_SCHEMA_VERSION,
    mode: 'host',
    notice: 'These are live host/runtime measurements returned only when this authenticated endpoint is requested. No identifiers, paths, environment variables, network addresses, or process details are included.',
    runtime: {
      platform,
      architecture: arch,
      nodeVersion,
      nodeMajor,
      nodeSupported: Number.isInteger(nodeMajor) && nodeMajor >= 20,
    },
    cpu: {
      logicalCores,
    },
    memory: {
      totalBytes: totalMemoryBytes,
      freeBytes: freeMemoryBytes,
      usedBytes: usedMemoryBytes,
      utilizationPercent: Math.round(usedMemoryBytes / totalMemoryBytes * 1000) / 10,
    },
    uptimeSeconds: Math.floor(uptimeSeconds),
  };
}
