const MIN_NODE_MAJOR = 20;
const LOOPBACK_HOSTS = new Set(['127.0.0.1', '::1', 'localhost']);

export function getRuntimeDiagnostics({ host = process.env.HOST || '127.0.0.1', port = Number(process.env.PORT || 3000), nodeVersion = process.versions.node, platform = process.platform } = {}) {
  const nodeMajor = Number(String(nodeVersion).split('.')[0]);
  const nodeSupported = Number.isInteger(nodeMajor) && nodeMajor >= MIN_NODE_MAJOR;
  const validPort = Number.isInteger(port) && port >= 1 && port <= 65535;
  const loopbackOnly = LOOPBACK_HOSTS.has(host);
  const warnings = [];
  const recommendations = [];
  if (!nodeSupported) {
    warnings.push(`Node.js ${nodeVersion} is unsupported; Node.js ${MIN_NODE_MAJOR}+ is required.`);
    recommendations.push(`Install Node.js ${MIN_NODE_MAJOR} or newer before starting the simulator.`);
  }
  if (!validPort) {
    warnings.push(`Port ${String(port)} is invalid; choose an integer from 1 through 65535.`);
    recommendations.push('Set PORT to a valid unprivileged local port, such as 3000.');
  }
  if (!loopbackOnly) {
    warnings.push(`Host ${host} is not loopback-only; the dashboard may be reachable by other devices.`);
    recommendations.push('Prefer HOST=127.0.0.1. If remote access is intentional, add TLS, firewall rules, and a reviewed deployment boundary.');
  }
  return {
    nodeVersion,
    nodeMajor,
    nodeSupported,
    platform,
    host,
    port,
    validPort,
    loopbackOnly,
    safeBinding: nodeSupported && validPort && loopbackOnly,
    warnings,
    recommendations,
  };
}

export function startupDiagnostics(options) {
  const diagnostics = getRuntimeDiagnostics(options);
  for (const warning of diagnostics.warnings) console.warn(`Digital Computer OS diagnostic: ${warning}`);
  return diagnostics;
}
