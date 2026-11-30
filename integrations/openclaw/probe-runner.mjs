import { validateGatewayEndpoint } from './adapter-contract.mjs';
import { normalizeGatewayHealth } from './health-contract.mjs';

const MIN_TIMEOUT_MS = 100;
const MAX_TIMEOUT_MS = 10_000;

function normalizedFailure(errorCode, now) {
  return normalizeGatewayHealth({
    enabled: true,
    endpointConfigured: true,
    status: 'unreachable',
    errorCode
  }, { now });
}

function boundedProbeResult(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  return {
    status: value.status,
    authenticated: value.authenticated,
    checkedAt: value.checkedAt,
    version: typeof value.version === 'string' ? value.version.slice(0, 128) : null,
    latencyMs: value.latencyMs,
    capabilities: Array.isArray(value.capabilities) ? value.capabilities.slice(0, 32) : []
  };
}

/**
 * Run an injected server-side Gateway probe with strict time and output bounds.
 *
 * This helper deliberately contains no network client and receives no secret.
 * The injected probe is responsible for using a supported OpenClaw protocol,
 * retrieving credentials from protected server-side storage, verifying TLS and
 * Gateway identity, and setting authenticated=true only after real verification.
 */
export async function runBoundedGatewayProbe({
  enabled = false,
  endpoint = '',
  timeoutMs = 3_000,
  probe,
  now = Date.now()
} = {}) {
  if (enabled !== true) {
    return normalizeGatewayHealth({ enabled: false }, { now });
  }
  if (typeof endpoint !== 'string' || endpoint.length === 0) {
    return normalizeGatewayHealth({ enabled: true, endpointConfigured: false }, { now });
  }

  let safeEndpoint;
  try {
    safeEndpoint = validateGatewayEndpoint(endpoint);
  } catch {
    return normalizedFailure('NETWORK_ERROR', now);
  }
  if (typeof probe !== 'function') return normalizedFailure('NETWORK_ERROR', now);

  const requestedTimeout = Number.isFinite(timeoutMs) ? timeoutMs : 3_000;
  const boundedTimeout = Math.max(MIN_TIMEOUT_MS, Math.min(MAX_TIMEOUT_MS, Math.floor(requestedTimeout)));
  const controller = new AbortController();
  const startedAt = now;
  let timeout;
  try {
    const timeoutPromise = new Promise((resolve) => {
      timeout = setTimeout(() => {
        controller.abort();
        resolve({ timedOut: true });
      }, boundedTimeout);
    });
    const probePromise = Promise.resolve().then(() => probe({
      endpoint: safeEndpoint,
      signal: controller.signal
    })).then((value) => ({ value }));
    const outcome = await Promise.race([probePromise, timeoutPromise]);
    if (outcome.timedOut) return normalizedFailure('TIMEOUT', now);
    const bounded = boundedProbeResult(outcome.value);
    if (!bounded) return normalizedFailure('NETWORK_ERROR', now);
    if (!Number.isFinite(bounded.latencyMs)) bounded.latencyMs = Math.max(0, Date.now() - startedAt);
    return normalizeGatewayHealth({
      enabled: true,
      endpointConfigured: true,
      ...bounded
    }, { now: Date.now() });
  } catch {
    return normalizedFailure(controller.signal.aborted ? 'TIMEOUT' : 'NETWORK_ERROR', Date.now());
  } finally {
    if (timeout) clearTimeout(timeout);
  }
}
