/**
 * DCOS-owned bridge envelope contract.
 *
 * This is NOT a claim about OpenClaw's native wire protocol. It is a local
 * adapter boundary that a separately reviewed transport may map to a
 * verified OpenClaw protocol in a future change.
 */
export const BRIDGE_PROTOCOL = 'dcos.openclaw.bridge';
export const BRIDGE_PROTOCOL_VERSION = '1.0';
export const MAX_HANDSHAKE_BYTES = 8 * 1024;
export const ALLOWED_READ_CAPABILITIES = Object.freeze([
  'read_context',
  'read_task_status'
]);

const REQUEST_ID = /^[a-zA-Z0-9_-]{8,80}$/;
const VERSION = /^\d+\.\d+$/;

function byteLength(value) {
  return new TextEncoder().encode(value).byteLength;
}

function reject(reasonCode) {
  return { valid: false, reasonCode };
}

/** Validate endpoint configuration without performing DNS or network I/O. */
export function validateGatewayEndpoint(value) {
  if (typeof value !== 'string' || value.length === 0 || value.length > 2_048) {
    return reject('invalid_endpoint');
  }
  let url;
  try {
    url = new URL(value);
  } catch {
    return reject('invalid_endpoint');
  }
  if (url.username || url.password || url.search || url.hash) {
    return reject('endpoint_contains_forbidden_parts');
  }
  const local = url.hostname === 'localhost' || url.hostname === '127.0.0.1' || url.hostname === '[::1]';
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && local)) {
    return reject('endpoint_scheme_not_allowed');
  }
  if (url.protocol === 'https:' && !url.hostname) return reject('invalid_endpoint');
  return { valid: true, normalizedEndpoint: url.origin + url.pathname.replace(/\/$/, '') };
}

/** Parse and validate a bounded JSON handshake envelope. */
export function validateHandshakeMessage(input, { maxBytes = MAX_HANDSHAKE_BYTES } = {}) {
  if (!Number.isSafeInteger(maxBytes) || maxBytes < 256 || maxBytes > MAX_HANDSHAKE_BYTES) {
    return reject('invalid_size_limit');
  }
  let raw;
  if (typeof input === 'string') raw = input;
  else {
    try { raw = JSON.stringify(input); } catch { return reject('invalid_json'); }
  }
  if (typeof raw !== 'string' || byteLength(raw) > maxBytes) return reject('message_too_large');

  let message;
  try { message = JSON.parse(raw); } catch { return reject('invalid_json'); }
  if (!message || typeof message !== 'object' || Array.isArray(message)) return reject('invalid_envelope');
  if (message.protocol !== BRIDGE_PROTOCOL) return reject('protocol_mismatch');
  if (message.type !== 'hello') return reject('unexpected_message_type');
  if (typeof message.requestId !== 'string' || !REQUEST_ID.test(message.requestId)) {
    return reject('invalid_request_id');
  }
  if (!Array.isArray(message.versions) || message.versions.length < 1 || message.versions.length > 8 ||
      message.versions.some(v => typeof v !== 'string' || !VERSION.test(v))) {
    return reject('invalid_versions');
  }
  if (!Array.isArray(message.capabilities) || message.capabilities.length > 16 ||
      message.capabilities.some(c => typeof c !== 'string' || c.length > 64)) {
    return reject('invalid_capabilities');
  }
  return {
    valid: true,
    message: {
      protocol: BRIDGE_PROTOCOL,
      type: 'hello',
      requestId: message.requestId,
      versions: [...new Set(message.versions)],
      capabilities: [...new Set(message.capabilities)]
    }
  };
}

/**
 * Negotiate only the intersection of supported protocol versions and the
 * two read-only capabilities. No execution or write capability is accepted.
 */
export function negotiateReadOnlyHandshake(input, {
  supportedVersions = [BRIDGE_PROTOCOL_VERSION],
  allowedCapabilities = ALLOWED_READ_CAPABILITIES,
  maxBytes = MAX_HANDSHAKE_BYTES
} = {}) {
  const checked = validateHandshakeMessage(input, { maxBytes });
  if (!checked.valid) return checked;
  if (!Array.isArray(supportedVersions) || !Array.isArray(allowedCapabilities)) {
    return reject('invalid_local_policy');
  }
  const version = checked.message.versions.find(v => supportedVersions.includes(v));
  if (!version) return reject('no_compatible_version');
  const capabilities = checked.message.capabilities.filter(
    capability => ALLOWED_READ_CAPABILITIES.includes(capability) && allowedCapabilities.includes(capability)
  );
  return {
    valid: true,
    protocol: BRIDGE_PROTOCOL,
    version,
    requestId: checked.message.requestId,
    capabilities,
    authenticated: false,
    executionEnabled: false,
    writesEnabled: false
  };
}
