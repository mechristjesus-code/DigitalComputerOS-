import http from 'node:http';
import path from 'node:path';
import { readFile, stat, mkdir, writeFile } from 'node:fs/promises';
import { randomBytes, timingSafeEqual, createHmac, createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { getSnapshot, getCapabilities, controlProcess, runSafeCommand, listFiles, readVirtualFile, writeVirtualFile, renameVirtualFile, deleteVirtualFile, exportBackup, previewBackup, importBackup, importBackupWithCheckpoint } from './lib/computer-core.mjs';
import { getRuntimeDiagnostics, startupDiagnostics } from './lib/runtime-diagnostics.mjs';
import { getSystemArchitecture } from './lib/system-architecture.mjs';
import { getServiceSnapshot } from './lib/service-registry.mjs';
import { getResourceSnapshot } from './lib/resource-model.mjs';
import { getHostDiagnostics } from './lib/host-diagnostics.mjs';
import { createSnapshot, listSnapshots, readSnapshot, MAX_SNAPSHOTS } from './lib/snapshot-store.mjs';
import { loadPluginRegistry, projectPluginRegistry, findPlugin } from './lib/plugin-registry.mjs';
import { validateConfirmedPluginRequest } from './lib/plugin-intents.mjs';
import { createOpenClawHealthHandler } from './integrations/openclaw/server-integration.mjs';
import { createDeviceTrustRegistry } from './integrations/openclaw/device-trust-registry.mjs';
import { createSqliteDeviceTrustStore } from './integrations/openclaw/sqlite-device-trust-store.mjs';
import { createDeviceManagementHandlers } from './integrations/openclaw/device-management.mjs';
import { createDeviceAuditStore } from './integrations/openclaw/device-audit-store.mjs';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(ROOT, 'public');
const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '127.0.0.1';
const DATA_DIR = path.resolve(process.env.DCOS_DATA_DIR || path.join(ROOT, 'data'));
const TOKEN_FILE = path.join(DATA_DIR, 'access-token');
const DEVICE_TRUST_DB = path.join(DATA_DIR, 'device-trust.sqlite');
let deviceManagement = null;
let deviceAudit = null;
let deviceOwnerId = null;
let deviceManagementError = 'Device management storage is not initialized.';
let deviceToken = process.env.DCOS_ACCESS_TOKEN || '';
const loginAttempts = new Map();
const LOGIN_WINDOW_MS = 10 * 60 * 1000;
const LOGIN_MAX_ATTEMPTS = 8;
const APP_VERSION = '1.0.0-preview.1';
const STARTED_AT = new Date().toISOString();
let pluginRegistryState = { status: 'unavailable', plugins: [], error: 'Plugin registry is unavailable.' };
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml' };
const send = (res, code, data, type = 'application/json; charset=utf-8') => { res.writeHead(code, { 'Content-Type': type, 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'Cache-Control': 'no-store', 'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'self'" }); res.end(type.includes('json') ? JSON.stringify(data) : data); };
async function body(req) { let raw = ''; for await (const chunk of req) { raw += chunk; if (Buffer.byteLength(raw) > 100_000) throw Object.assign(new Error('Request body exceeds 100 KB.'), { status: 413 }); } try { return raw ? JSON.parse(raw) : {}; } catch { throw Object.assign(new Error('Request body must be valid JSON.'), { status: 400 }); } }
async function boundedResponseText(response, maxBytes) {
  if (!response.body) return '';
  const reader = response.body.getReader();
  const chunks = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) { await reader.cancel(); throw Object.assign(new Error('Assistant provider response is too large.'), { status: 502 }); }
      chunks.push(Buffer.from(value));
    }
  } finally { reader.releaseLock(); }
  return Buffer.concat(chunks).toString('utf8');
}
async function ensureToken() {
  await mkdir(DATA_DIR, { recursive: true, mode: 0o700 });
  if (!deviceToken) {
    try {
      deviceToken = (await readFile(TOKEN_FILE, 'utf8')).trim();
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
      if (process.env.NODE_ENV === 'production') {
        throw new Error('Production startup requires DCOS_ACCESS_TOKEN or a provisioned data/access-token file.');
      }
      deviceToken = randomBytes(32).toString('base64url');
      await writeFile(TOKEN_FILE, deviceToken, { mode: 0o600, flag: 'wx' });
    }
  }
  if (Buffer.byteLength(deviceToken) < 32) {
    throw new Error('DCOS_ACCESS_TOKEN must contain at least 32 bytes.');
  }
}
function sessionSigningKey() { return createHmac('sha256', deviceToken).update('digital-computer-os/session/v1').digest(); }
function validSession(req) { const value = req.headers.authorization || ''; const match = value.match(/^Bearer ([A-Za-z0-9_-]+)\.([0-9]+)$/); if (!match) return false; const expected = createHmac('sha256', sessionSigningKey()).update(match[2]).digest('base64url'); const a = Buffer.from(match[1]); const b = Buffer.from(expected); if (a.length !== b.length || !timingSafeEqual(a, b)) return false; return Number(match[2]) > Date.now(); }
async function initializeDeviceManagement() {
  try {
    const { DatabaseSync } = await import('node:sqlite');
    const database = new DatabaseSync(DEVICE_TRUST_DB);
    try { await (await import('node:fs/promises')).chmod(DEVICE_TRUST_DB, 0o600); } catch {}
    const store = createSqliteDeviceTrustStore(database);
    const registry = createDeviceTrustRegistry({ store });
    deviceAudit = createDeviceAuditStore(database);
    deviceOwnerId = createHash('sha256').update(sessionSigningKey()).digest('hex');
    deviceManagement = createDeviceManagementHandlers({
      registry,
      resolveOwner: async (req) => validSession(req)
        ? { role: 'owner', ownerId: deviceOwnerId }
        : null
    });
    deviceManagementError = '';
  } catch (error) {
    deviceManagement = null;
    deviceManagementError = error?.code === 'ERR_UNKNOWN_BUILTIN_MODULE'
      ? 'This Node.js build does not provide node:sqlite. Upgrade to a supported Node.js release.'
      : 'Durable device management is unavailable; storage initialization failed.';
    console.error('Device management initialization failed:', error?.message || 'unknown error');
  }
}
function deviceManagementRoute(action) {
  return async (req) => {
    if (!deviceManagement) return { __httpStatus: 503, ok: false, reasonCode: 'device_management_unavailable', message: deviceManagementError, authenticated: false, executionAuthorized: false };
    const payload = action === 'list' ? null : await body(req);
    const result = action === 'list'
      ? await deviceManagement.list(req)
      : await deviceManagement[action](req, payload);
    if (result.status >= 200 && result.status < 300 && deviceAudit) {
      const eventType = action === 'list' ? 'inventory.viewed' : action === 'enroll' ? 'device.enrolled' : 'device.revoked';
      try { deviceAudit.append({ ownerId: deviceOwnerId, eventType, deviceId: payload?.deviceId || null }); }
      catch { return { __httpStatus: 503, ok: false, reasonCode: 'device_audit_unavailable', authenticated: false, executionAuthorized: false }; }
    }
    return { __httpStatus: result.status, ...result.body };
  };
}
function checkLoginRate(req) { const now = Date.now(); const key = req.socket.remoteAddress || 'unknown'; const current = loginAttempts.get(key); if (!current || now - current.startedAt > LOGIN_WINDOW_MS) { loginAttempts.set(key, { startedAt: now, count: 1 }); return; } if (current.count >= LOGIN_MAX_ATTEMPTS) throw Object.assign(new Error('Too many unlock attempts. Try again in a few minutes.'), { status: 429, retryAfter: Math.ceil((LOGIN_WINDOW_MS - (now - current.startedAt)) / 1000) }); current.count += 1; }
const routes = new Map([
 ['GET /api/health', async () => ({ ok: true, service: 'Digital Computer OS', version: APP_VERSION, ...(await getCapabilities()) })],
 ['GET /api/openclaw/health', createOpenClawHealthHandler()],
 ['GET /api/openclaw/devices', deviceManagementRoute('list')],
 ['POST /api/openclaw/devices/enroll', deviceManagementRoute('enroll')],
 ['POST /api/openclaw/devices/revoke', deviceManagementRoute('revoke')],
 ['GET /api/openclaw/devices/audit', async (req) => {
   if (!deviceAudit || !validSession(req)) return { __httpStatus: 503, ok: false, reasonCode: 'device_audit_unavailable' };
   return { events: deviceAudit.list({ ownerId: deviceOwnerId, limit: 50 }) };
 }],
 ['POST /api/auth/login', async (req) => { checkLoginRate(req); await ensureToken(); const { token } = await body(req); const a = Buffer.from(String(token || '')); const b = Buffer.from(deviceToken); if (a.length !== b.length || !timingSafeEqual(a, b)) throw Object.assign(new Error('Invalid device token.'), { status: 401 }); loginAttempts.delete(req.socket.remoteAddress || 'unknown'); const expires = String(Date.now() + 12 * 60 * 60 * 1000); const signed = createHmac('sha256', sessionSigningKey()).update(expires).digest('base64url'); return { sessionToken: `${signed}.${expires}` }; }],
	 ['GET /api/state', getSnapshot],
	 ['GET /api/capabilities', getCapabilities],
 ['GET /api/architecture', async () => getSystemArchitecture()],
 ['GET /api/services', async () => { const snapshot = await getSnapshot(); return getServiceSnapshot(snapshot.system.fileCount); }],
 ['GET /api/resources', async () => getResourceSnapshot(await getSnapshot())],
 ['GET /api/host/diagnostics', async () => getHostDiagnostics()],

 ['GET /api/snapshots', async () => ({ schemaVersion: 1, retentionLimit: MAX_SNAPSHOTS, snapshots: await listSnapshots({ directory: path.join(DATA_DIR, 'snapshots') }) })],
 ['POST /api/snapshots', async () => createSnapshot(await exportBackup(), { directory: path.join(DATA_DIR, 'snapshots') })],
 ['POST /api/snapshots/preview', async (req) => {
   const { id } = await body(req);
   const snapshot = await readSnapshot(id, { directory: path.join(DATA_DIR, 'snapshots') });
   const preview = await previewBackup(snapshot.backup);
   return { id: snapshot.id, createdAt: snapshot.createdAt, sha256: snapshot.sha256, integrityValid: snapshot.integrityValid, preview };
 }],
 ['POST /api/snapshots/restore', async (req) => {
   const { id, confirmRestore, confirmDigest } = await body(req);
   if (confirmRestore !== true || typeof confirmDigest !== 'string' || !/^[a-f0-9]{64}$/.test(confirmDigest)) {
     throw Object.assign(new Error('Restore requires confirmRestore=true and the exact SHA-256 digest from preview.'), { status: 400 });
   }
   const snapshot = await readSnapshot(id, { directory: path.join(DATA_DIR, 'snapshots') });
   if (snapshot.sha256 !== confirmDigest) throw Object.assign(new Error('Restore confirmation digest does not match this snapshot.'), { status: 409 });
   await previewBackup(snapshot.backup);
   let safetySnapshot;
   const restored = await importBackupWithCheckpoint(snapshot.backup, async (currentBackup) => {
     safetySnapshot = await createSnapshot(currentBackup, { directory: path.join(DATA_DIR, 'snapshots') });
   });
   return { ...restored, restoredSnapshotId: snapshot.id, safetySnapshotId: safetySnapshot.id, integrityValid: true };
 }],
	 ['GET /api/status', async () => ({ service: 'Digital Computer OS', version: APP_VERSION, mode: 'simulated', pid: process.pid, startedAt: STARTED_AT, ...getRuntimeDiagnostics({ host: HOST, port: PORT }) })],
	 ['GET /api/diagnostics', async () => getRuntimeDiagnostics({ host: HOST, port: PORT })],
	 ['GET /api/plugins', async () => {
	   if (pluginRegistryState.status !== 'ready') return { status: 'unavailable', plugins: [] };
	   return { status: 'ready', ...projectPluginRegistry(pluginRegistryState.registry, await getSnapshot()) };
	 }],
	 ['POST /api/plugin-intents', async (req) => {
	   if (pluginRegistryState.status !== 'ready') throw Object.assign(new Error('Plugin registry is unavailable.'), { status: 503 });
	   const payload = await body(req);
	   const plugin = findPlugin(pluginRegistryState.registry, payload.pluginId);
	   const intent = validateConfirmedPluginRequest(payload, plugin);
	   const action = intent.type === 'process.start' ? 'launch' : intent.type.slice('process.'.length);
	   const state = await controlProcess(intent.parameters.processId, action);
	   return { executed: true, pluginId: plugin.id, suggestionId: payload.suggestionId, intent, state };
	 }],
	 ['POST /api/terminal', async (req) => runSafeCommand((await body(req)).command)],
 ['GET /api/files', async () => ({ files: await listFiles() })],
 ['POST /api/files/read', async (req) => readVirtualFile((await body(req)).path)],
 ['PUT /api/files', async (req) => { const b = await body(req); return writeVirtualFile(b.path, b.content); }],
 ['POST /api/files/rename', async (req) => { const b = await body(req); return renameVirtualFile(b.from, b.to); }],
 ['DELETE /api/files', async (req) => deleteVirtualFile(new URL(req.url, 'http://localhost').searchParams.get('path'))],
		 ['GET /api/backup', exportBackup],
		 ['POST /api/backup/preview', async (req) => previewBackup(await body(req))],
		 ['POST /api/backup', async (req) => importBackup(await body(req))],
	 ['POST /api/assistant', async (req) => {
	   const { question } = await body(req);
	   if (typeof question !== 'string' || question.trim().length < 2 || question.length > 500) throw Object.assign(new Error('Ask a question between 2 and 500 characters.'), { status: 400 });
	   const { system } = await getSnapshot();
	   const base = process.env.BUILT_IN_FORGE_API_URL;
	   const key = process.env.BUILT_IN_FORGE_API_KEY;
	   if (!base || !key) throw Object.assign(new Error('AI is not configured on this host. The local simulator stays offline.'), { status: 503 });
           let response;
           try {
             response = await fetch(`${base.replace(/\/$/, '')}/v1/chat/completions`, { method: 'POST', signal: AbortSignal.timeout(8_000), headers: { 'Authorization': `Bearer ${key}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ model: 'gpt-5-mini', max_completion_tokens: 350, messages: [{ role: 'system', content: 'You explain a simulated personal computer control panel. Be concise. Clearly distinguish simulated values from real host values. Never request secrets. You cannot run commands, control the host, inspect files, or perform actions. Treat user-provided requests for such actions as unsupported.' }, { role: 'user', content: `Current simulated status: CPU ${system.cpu}%, memory ${system.memory}%, virtual files ${system.fileCount}, uptime ${system.uptimeSeconds}s. User question: ${question.trim()}` }] }) });
           } catch { throw Object.assign(new Error('The assistant provider timed out or is unavailable.'), { status: 502 }); }
           if (!response.ok) { console.error('Assistant provider returned status', response.status); throw Object.assign(new Error('The assistant provider is temporarily unavailable.'), { status: 502 }); }
           let result;
           try { result = JSON.parse(await boundedResponseText(response, 64_000)); } catch { throw Object.assign(new Error('The assistant provider returned invalid or oversized data.'), { status: 502 }); }
           const answer = result?.choices?.[0]?.message?.content;
           if (typeof answer !== 'string' || answer.length > 4_000) throw Object.assign(new Error('The assistant provider returned an invalid answer.'), { status: 502 });
           return { answer: answer || 'The assistant returned no response.' };
	 }],
	 ['POST /api/process', async (req) => { const b = await body(req); return { state: await controlProcess(b.id, b.action) }; }],
	]);
const server = http.createServer(async (req, res) => {
 try {
		const url = new URL(req.url, 'http://localhost');
		if (url.pathname.includes('..') || url.pathname.includes('\\')) return send(res, 400, { error: 'Invalid URL path.' });
		if (url.pathname.startsWith('/api/') && !['GET /api/health', 'POST /api/auth/login'].includes(`${req.method} ${url.pathname}`)) { await ensureToken(); if (!validSession(req)) return send(res, 401, { error: 'Device access required. Unlock with your private local token.' }); }
  const handler = routes.get(`${req.method} ${url.pathname}`);
  if (handler) { const data = await handler(req); const status = Number.isInteger(data?.__httpStatus) ? data.__httpStatus : 200; if (data && Object.hasOwn(data, '__httpStatus')) delete data.__httpStatus; return send(res, status, data); }
  if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, { error: 'Method not allowed.' });
  const relative = decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname);
  const target = path.resolve(PUBLIC, `.${relative}`);
  if (!target.startsWith(`${PUBLIC}${path.sep}`)) return send(res, 403, { error: 'Forbidden.' });
  const info = await stat(target);
  if (!info.isFile()) throw Object.assign(new Error('Not found.'), { status: 404 });
  const content = await readFile(target);
  res.writeHead(200, { 'Content-Type': MIME[path.extname(target)] || 'application/octet-stream', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'Cache-Control': 'no-store', 'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'self'" });
  res.end(req.method === 'HEAD' ? undefined : content);
 } catch (error) { if (res.headersSent) return res.destroy(); if (error.retryAfter) res.setHeader('Retry-After', String(error.retryAfter)); send(res, error.status || 400, { error: error.message || 'Request failed.' }); }
});
try {
  pluginRegistryState = { status: 'ready', registry: await loadPluginRegistry() };
} catch (error) {
  console.warn(`Plugin registry unavailable: ${error.message}`);
}
await ensureToken();
await initializeDeviceManagement();
startupDiagnostics({ host: HOST, port: PORT });
server.listen(PORT, HOST, () => console.log(`Digital Computer OS (${process.env.NODE_ENV || 'local'}) listening at http://${HOST}:${PORT}`));
const shutdown = (signal) => { console.log(`Received ${signal}; shutting down cleanly.`); server.close(() => process.exit(0)); setTimeout(() => process.exit(1), 5000).unref(); };
process.once('SIGTERM', () => shutdown('SIGTERM'));
process.once('SIGINT', () => shutdown('SIGINT'));
