const DEFAULT_CACHE_TTL_MS = 5_000;
const MAX_CACHE_TTL_MS = 30_000;

function safeSnapshot(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return {
      status: 'unreachable',
      authenticated: false,
      checkedAt: null,
      version: null,
      latencyMs: null,
      capabilities: [],
      reasonCode: 'invalid_probe'
    };
  }
  return {
    status: typeof value.status === 'string' ? value.status : 'unreachable',
    authenticated: value.authenticated === true,
    checkedAt: typeof value.checkedAt === 'string' ? value.checkedAt : null,
    version: typeof value.version === 'string' ? value.version.slice(0, 48) : null,
    latencyMs: Number.isFinite(value.latencyMs) ? Math.max(0, Math.min(120_000, Math.floor(value.latencyMs))) : null,
    capabilities: Array.isArray(value.capabilities)
      ? [...new Set(value.capabilities.filter((item) => item === 'read_context' || item === 'read_task_status'))]
      : [],
    reasonCode: typeof value.reasonCode === 'string' ? value.reasonCode.slice(0, 48) : 'invalid_probe'
  };
}

/**
 * Small in-memory health monitor around an injected, bounded probe runner.
 * It provides short-lived caching and single-flight behavior only; it does
 * not connect to OpenClaw, persist health, or manage credentials.
 */
export class GatewayHealthMonitor {
  #runProbe;
  #clock;
  #ttlMs;
  #cached = null;
  #inFlight = null;

  constructor({ runProbe, ttlMs = DEFAULT_CACHE_TTL_MS, clock = Date.now } = {}) {
    if (typeof runProbe !== 'function') throw new TypeError('runProbe must be a function');
    if (typeof clock !== 'function') throw new TypeError('clock must be a function');
    this.#runProbe = runProbe;
    this.#clock = clock;
    const requested = Number.isFinite(ttlMs) ? Math.floor(ttlMs) : DEFAULT_CACHE_TTL_MS;
    this.#ttlMs = Math.max(0, Math.min(MAX_CACHE_TTL_MS, requested));
  }

  async getHealth(options = {}) {
    if (options.enabled !== true) {
      this.#cached = null;
      return safeSnapshot({
        status: 'disabled',
        authenticated: false,
        reasonCode: 'integration_disabled'
      });
    }

    const now = this.#clock();
    if (this.#cached && now >= this.#cached.expiresAt) this.#cached = null;
    if (this.#cached) return structuredClone(this.#cached.value);
    if (this.#inFlight) return structuredClone(await this.#inFlight);

    this.#inFlight = (async () => {
      let result;
      try {
        result = safeSnapshot(await this.#runProbe({ ...options, enabled: true }));
      } catch {
        result = safeSnapshot({
          status: 'unreachable',
          authenticated: false,
          reasonCode: 'gateway_unreachable'
        });
      }
      if (this.#ttlMs > 0 && options.enabled === true) {
        this.#cached = { value: result, expiresAt: this.#clock() + this.#ttlMs };
      }
      return result;
    })();

    try {
      return structuredClone(await this.#inFlight);
    } finally {
      this.#inFlight = null;
    }
  }

  invalidate() {
    this.#cached = null;
  }

  getCacheState() {
    if (!this.#cached) return { cached: false };
    if (this.#clock() >= this.#cached.expiresAt) {
      this.#cached = null;
      return { cached: false };
    }
    return { cached: true, expiresInMs: Math.max(0, this.#cached.expiresAt - this.#clock()) };
  }
}
