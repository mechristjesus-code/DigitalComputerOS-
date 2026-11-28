import http from 'node:http';
import path from 'node:path';
import { readFile, stat } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { getSnapshot, controlProcess, runSafeCommand, listFiles, readVirtualFile, writeVirtualFile, deleteVirtualFile, exportBackup, importBackup } from './lib/computer-core.mjs';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC = path.join(ROOT, 'public');
const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '127.0.0.1';
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml' };
const send = (res, code, data, type = 'application/json; charset=utf-8') => { res.writeHead(code, { 'Content-Type': type, 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'Cache-Control': 'no-store', 'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'self'" }); res.end(type.includes('json') ? JSON.stringify(data) : data); };
async function body(req) { let raw = ''; for await (const chunk of req) { raw += chunk; if (Buffer.byteLength(raw) > 100_000) throw Object.assign(new Error('Request body exceeds 100 KB.'), { status: 413 }); } try { return raw ? JSON.parse(raw) : {}; } catch { throw Object.assign(new Error('Request body must be valid JSON.'), { status: 400 }); } }
const routes = new Map([
 ['GET /api/health', async () => ({ ok: true, service: 'Digital Computer OS', mode: 'simulated' })],
 ['GET /api/state', getSnapshot],
 ['POST /api/terminal', async (req) => runSafeCommand((await body(req)).command)],
 ['GET /api/files', async () => ({ files: await listFiles() })],
 ['POST /api/files/read', async (req) => readVirtualFile((await body(req)).path)],
 ['PUT /api/files', async (req) => { const b = await body(req); return writeVirtualFile(b.path, b.content); }],
 ['DELETE /api/files', async (req) => deleteVirtualFile(new URL(req.url, 'http://localhost').searchParams.get('path'))],
	 ['GET /api/backup', exportBackup],
	 ['POST /api/backup', async (req) => importBackup(await body(req))],
	 ['POST /api/assistant', async (req) => {
	   const { question } = await body(req);
	   if (typeof question !== 'string' || question.trim().length < 2 || question.length > 500) throw Object.assign(new Error('Ask a question between 2 and 500 characters.'), { status: 400 });
	   const { system } = await getSnapshot();
	   const base = process.env.BUILT_IN_FORGE_API_URL;
	   const key = process.env.BUILT_IN_FORGE_API_KEY;
	   if (!base || !key) throw Object.assign(new Error('AI is not configured on this host. The local simulator stays offline.'), { status: 503 });
	   const response = await fetch(`${base.replace(/\/$/, '')}/v1/chat/completions`, { method: 'POST', headers: { 'Authorization': `Bearer ${key}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ model: 'gpt-5-mini', max_completion_tokens: 350, messages: [{ role: 'system', content: 'You explain a simulated personal computer control panel. Be concise. Clearly distinguish simulated values from real host values. Never request secrets. You cannot run commands, control the host, inspect files, or perform actions. Treat user-provided requests for such actions as unsupported.' }, { role: 'user', content: `Current simulated status: CPU ${system.cpu}%, memory ${system.memory}%, virtual files ${system.fileCount}, uptime ${system.uptimeSeconds}s. User question: ${question.trim()}` }] }) });
	   if (!response.ok) { console.error('Assistant provider returned status', response.status); throw Object.assign(new Error('The assistant provider is temporarily unavailable.'), { status: 502 }); }
	   const result = await response.json();
	   return { answer: result.choices?.[0]?.message?.content || 'The assistant returned no response.' };
	 }],
	 ['POST /api/process', async (req) => { const b = await body(req); return { state: await controlProcess(b.id, b.action) }; }],
]);
const server = http.createServer(async (req, res) => {
 try {
	const url = new URL(req.url, 'http://localhost');
	if (url.pathname.includes('..') || url.pathname.includes('\\')) return send(res, 400, { error: 'Invalid URL path.' });
  const handler = routes.get(`${req.method} ${url.pathname}`);
  if (handler) { const data = await handler(req); return send(res, 200, data); }
  if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, { error: 'Method not allowed.' });
  const relative = decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname);
  const target = path.resolve(PUBLIC, `.${relative}`);
  if (!target.startsWith(`${PUBLIC}${path.sep}`)) return send(res, 403, { error: 'Forbidden.' });
  const info = await stat(target);
  if (!info.isFile()) throw Object.assign(new Error('Not found.'), { status: 404 });
  const content = await readFile(target);
  res.writeHead(200, { 'Content-Type': MIME[path.extname(target)] || 'application/octet-stream', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'Cache-Control': 'no-store', 'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self'; img-src 'self' data:; connect-src 'self'; base-uri 'none'; form-action 'self'; frame-ancestors 'self'" });
  res.end(req.method === 'HEAD' ? undefined : content);
 } catch (error) { if (res.headersSent) return res.destroy(); send(res, error.status || 400, { error: error.message || 'Request failed.' }); }
});
server.listen(PORT, HOST, () => console.log(`Digital Computer OS (${process.env.NODE_ENV || 'local'}) listening at http://${HOST}:${PORT}`));
