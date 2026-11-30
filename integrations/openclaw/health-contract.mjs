const ALLOWED_CAPABILITIES = new Set(['read_context', 'read_task_status']);
const MAX_VERSION_LENGTH = 48;
const MAX_LATENCY_MS = 120_000;

function safeVersion(value) {
  if (typeof value !== 'string') return null;
  const normalized = value.replace(/[\x00-\x1f\x7f]/g, '').trim();
  return normalized && normalized.length <= MAX_VERSION_LENGTH ? normalized : null;
}

function safeTimestamp(value) {
  if (typeof value !== 'string' || value.length > 32) return null;
  const date = new Date(value);
  return Number.isFinite(date.getTime()) && date.toISOString() === value
    ? date.getTime()
    : null;
}

function boundedLatency(value) {
  return Number.isFinite(value)
    ? Math.max(0, Math.min(MAX_LATENCY_MS, Math.floor(value)))
    : null;
}

function result(status, reasonCode, fields = {}) {
  return {
    status,
    authenticated: fields.authenticated === true,
    checkedAt: fields.checkedAt ?? null,
    version: fields.version ?? null,
    latencyMs: fields.latencyMs ?? null,
    capabilities: fields.capabilities ?? [],
    reasonCode
  };
}

/**
 * Normalize a DCOS-owned Gateway probe result for UI/status consumption.
 *
 * This function performs no network I/O and does not authenticate a Gateway.
 * Its input must come from a future server-side adapter that has already
 * performed TLS, pairing/token verification, and bounded health probing.
 * Raw errors, URLs, tokens, headers, and response bodies are never returned.
 */
export function normalizeGatewayHealth(probe, options = {}) {
  const now = Number.isFinite(options.now) ? options.now : Date.now();
  const requestedAge = Number.isFinite(options.maxAgeMs) ? options.maxAgeMs : 30_000;
  const maxAgeMs = Math.max(1_000, Math.min(300_000, requestedAge));

  if (!probe || typeof probe !== 'object' || Array.isArray(probe)) {
    return result('unreachable', 'invalid_probe');
  }
  if (probe.enabled !== true) return result('disabled', 'integration_disabled');
  if (probe.endpointConfigured !== true) return result('unconfigured', 'endpoint_missing');

  if (probe.errorCode === 'UNAUTHORIZED' || probe.status === 'unauthorized' || probe.authenticated === false) {
    return result('unauthorized', 'authentication_required');
  }
  if (probe.status === 'incompatible' || probe.errorCode === 'INCOMPATIBLE') {
    return result('incompatible', 'version_incompatible');
  }
  if (probe.status === 'unreachable' || probe.errorCode === 'TIMEOUT' || probe.errorCode === 'NETWORK_ERROR') {
    return result('unreachable', 'gateway_unreachable');
  }
  if (probe.authenticated !== true) {
    return result('unauthorized', 'authentication_unverified');
  }
  if (probe.status !== 'ok' && probe.status !== 'degraded') {
    return result('unreachable', 'invalid_probe_status');
  }

  const checkedAtMs = safeTimestamp(probe.checkedAt);
  if (checkedAtMs === null) return result('degraded', 'invalid_probe_timestamp', { authenticated: true });
  const ageMs = now - checkedAtMs;
  if (ageMs < 0 || ageMs > maxAgeMs) {
    return result('degraded', 'stale_probe', {
      authenticated: true,
      checkedAt: probe.checkedAt
    });
  }

  const capabilities = Array.isArray(probe.capabilities)
    ? [...new Set(probe.capabilities.filter((item) => ALLOWED_CAPABILITIES.has(item)))]
    : [];

  const fields = {
    authenticated: true,
    checkedAt: probe.checkedAt,
    version: safeVersion(probe.version),
    latencyMs: boundedLatency(probe.latencyMs),
    capabilities
  };

  if (probe.status === 'degraded') return result('degraded', 'gateway_degraded', fields);
  return result('healthy', 'ok', fields);
}
