const DEVICE_ID_PATTERN = /^[A-Za-z0-9_-]{8,96}$/;

function publicDevice(device) { const { ownerId, ...safe } = device || {}; return safe; }

function failure(status, reasonCode) {
  return { status, body: { ok: false, reasonCode, authenticated: false, executionAuthorized: false } };
}

/**
 * HTTP boundary for owner device management.
 *
 * resolveOwner MUST derive identity from the already-authenticated server
 * session. Request bodies are never accepted as an identity or role source.
 * This module does not authenticate requests itself.
 */
export function createDeviceManagementHandlers({ registry, resolveOwner } = {}) {
  if (!registry || typeof registry.list !== 'function' ||
      typeof registry.enroll !== 'function' || typeof registry.revoke !== 'function') {
    throw new TypeError('A device trust registry is required.');
  }
  if (typeof resolveOwner !== 'function') {
    throw new TypeError('A server-side authenticated owner resolver is required.');
  }

  async function ownerFor(request) {
    try {
      const owner = await resolveOwner(request);
      if (!owner || owner.role !== 'owner' ||
          typeof owner.ownerId !== 'string' || owner.ownerId.length < 1 ||
          owner.ownerId.length > 128) return null;
      return Object.freeze({ role: 'owner', ownerId: owner.ownerId });
    } catch {
      return null;
    }
  }

  return Object.freeze({
    async list(request) {
      const owner = await ownerFor(request);
      if (!owner) return failure(403, 'owner_authorization_required');
      const result = registry.list({ owner });
      if (!result.ok) return failure(503, result.reasonCode || 'device_list_unavailable');
      return { status: 200, body: { ok: true, devices: result.devices.map(publicDevice),
        authenticated: false, executionAuthorized: false } };
    },

    async enroll(request, payload) {
      const owner = await ownerFor(request);
      if (!owner) return failure(403, 'owner_authorization_required');
      if (!payload || typeof payload !== 'object' || Array.isArray(payload) ||
          !DEVICE_ID_PATTERN.test(payload.deviceId || '') || payload.approved !== true) {
        return failure(400, 'explicit_device_approval_required');
      }
      const result = registry.enroll({ owner, deviceId: payload.deviceId, approved: true });
      if (!result.ok) return failure(409, result.reasonCode || 'device_enrollment_rejected');
      return { status: 201, body: { ok: true, device: publicDevice(result.device),
        authenticated: false, executionAuthorized: false } };
    },

    async revoke(request, payload) {
      const owner = await ownerFor(request);
      if (!owner) return failure(403, 'owner_authorization_required');
      if (!payload || typeof payload !== 'object' || Array.isArray(payload) ||
          !DEVICE_ID_PATTERN.test(payload.deviceId || '') || payload.confirmRevoke !== true) {
        return failure(400, 'explicit_revocation_confirmation_required');
      }
      const result = registry.revoke({ owner, deviceId: payload.deviceId });
      if (!result.ok) return failure(409, result.reasonCode || 'device_revocation_rejected');
      return { status: 200, body: { ok: true, device: result.device,
        authenticated: false, executionAuthorized: false } };
    }
  });
}
