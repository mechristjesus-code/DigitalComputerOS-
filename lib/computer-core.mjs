import { readFile, writeFile, rename, mkdir } from 'node:fs/promises';
import path from 'node:path';

const DATA_DIR = path.resolve('data');
const STATE_FILE = path.join(DATA_DIR, 'system.json');
const MAX_FILES = 100;
const MAX_FILE_BYTES = 32_000;
const BASE_PROCESSES = [
  { id: 'kernel', name: 'Core Scheduler', kind: 'system', status: 'running', cpu: 2.4, memory: 18 },
  { id: 'storage', name: 'Virtual Storage', kind: 'system', status: 'running', cpu: 1.1, memory: 24 },
  { id: 'network', name: 'Loopback Network', kind: 'system', status: 'running', cpu: 0.6, memory: 12 },
  { id: 'assistant', name: 'AI Assistant', kind: 'optional', status: 'stopped', cpu: 0, memory: 0 },
];
const APPS = [
  { id: 'notes', name: 'Notes Workspace', cpu: 1.3, memory: 28 },
  { id: 'studio', name: 'Project Studio', cpu: 3.8, memory: 86 },
  { id: 'monitor', name: 'Resource Monitor', cpu: 0.9, memory: 16 },
];

const clone = (value) => JSON.parse(JSON.stringify(value));
function defaultState() {
  return { schemaVersion: 1, createdAt: new Date().toISOString(), bootAt: new Date().toISOString(), files: {
    '/readme.txt': 'This is a virtual workspace. It is not your host filesystem.\n',
    '/projects/welcome.md': '# Your digital workspace\n\nTry `help` in the safe simulator terminal.\n',
  }, processes: clone(BASE_PROCESSES), activity: [{ time: new Date().toISOString(), text: 'Simulator initialized', type: 'system' }] };
}
async function save(state) {
  await mkdir(DATA_DIR, { recursive: true });
  const tmp = `${STATE_FILE}.tmp`;
  await writeFile(tmp, JSON.stringify(state, null, 2), { mode: 0o600 });
  await rename(tmp, STATE_FILE);
}
async function load() {
  try {
    const parsed = JSON.parse(await readFile(STATE_FILE, 'utf8'));
    if (parsed.schemaVersion !== 1 || !Array.isArray(parsed.processes) || !parsed.files || typeof parsed.files !== 'object') throw new Error('Invalid state');
    return parsed;
  } catch (error) {
    if (error.code !== 'ENOENT') console.warn('State could not be loaded; starting a fresh simulator state.');
    const state = defaultState(); await save(state); return state;
  }
}
function record(state, text, type = 'info') {
  state.activity.unshift({ time: new Date().toISOString(), text, type });
  state.activity = state.activity.slice(0, 30);
}
function safeVirtualPath(input) {
  if (typeof input !== 'string' || input.length > 180 || !input.startsWith('/') || input.includes('\\') || input.includes('\0')) throw new Error('Use an absolute virtual path such as /projects/notes.txt.');
  const normalized = path.posix.normalize(input);
  if (normalized !== input || normalized.split('/').some((part) => part === '.' || part === '..')) throw new Error('Path traversal is not allowed.');
  return normalized;
}
export async function getSnapshot() {
  const state = await load();
  const running = state.processes.filter((p) => p.status === 'running');
  const cpu = Math.min(98, Math.round((running.reduce((sum, p) => sum + p.cpu, 0) + 8 + Math.random() * 4) * 10) / 10);
  const memory = Math.min(92, Math.round(running.reduce((sum, p) => sum + p.memory, 0) + 96 + Math.random() * 14));
  const uptimeSeconds = Math.max(0, Math.floor((Date.now() - Date.parse(state.bootAt)) / 1000));
  return { system: { name: 'DC / OS', mode: 'SIMULATED', status: 'operational', cpu, memory, uptimeSeconds, host: 'Simulator process', storageUsed: Object.values(state.files).reduce((n, v) => n + Buffer.byteLength(v), 0), fileCount: Object.keys(state.files).length }, processes: state.processes, activity: state.activity, services: [{ id: 'web', name: 'Dashboard API', status: 'online', detail: 'Local application process' }, { id: 'files', name: 'Virtual workspace', status: 'online', detail: `${Object.keys(state.files).length} virtual files` }, { id: 'network', name: 'Network adapter', status: 'simulated', detail: 'Loopback-only simulator' }] };
}
export async function controlProcess(id, action) {
  const state = await load();
  if (id === 'kernel' || id === 'storage' || id === 'network') throw new Error('Core system processes cannot be stopped from the simulator.');
  let process = state.processes.find((p) => p.id === id);
  if (action === 'launch') {
    const app = APPS.find((item) => item.id === id);
    if (!app) throw new Error('That application is not in the approved app catalog.');
    process = state.processes.find((p) => p.id === id);
    if (!process) { process = { ...app, kind: 'app', status: 'running' }; state.processes.push(process); }
    else process.status = 'running';
  } else {
    if (!process) throw new Error('Process not found.');
    if (action === 'stop') process.status = 'stopped';
    else if (action === 'restart') process.status = 'running';
    else throw new Error('Supported actions: launch, stop, restart.');
  }
  record(state, `${process.name} ${process.status}`, 'process'); await save(state); return getSnapshot();
}
export async function runSafeCommand(input) {
  if (typeof input !== 'string' || input.length > 160) throw new Error('Command is too long.');
  const [command, ...args] = input.trim().split(/\s+/);
  const state = await load();
  let output;
  if (!command || command === 'help') output = 'Approved commands:\n  help                 Show this help\n  status               Show simulated system status\n  process list         List simulated processes\n  process start ID     Start a catalog app or optional service\n  process stop ID      Stop a non-core process\n  files list           List virtual workspace files\n  clear                Clear this console';
  else if (command === 'clear') output = '';
  else if (command === 'status') { const snap = await getSnapshot(); output = `DC / OS ${snap.system.status}\nMode: ${snap.system.mode}\nSimulated CPU: ${snap.system.cpu}%\nSimulated memory: ${snap.system.memory}%`; }
  else if (command === 'process' && args[0] === 'list') output = state.processes.map((p) => `${p.status.padEnd(8)} ${p.id} — ${p.name}`).join('\n');
  else if (command === 'process' && args[0] === 'start' && args[1]) { await controlProcess(args[1], 'launch'); output = `Started approved process: ${args[1]}`; }
  else if (command === 'process' && args[0] === 'stop' && args[1]) { await controlProcess(args[1], 'stop'); output = `Stopped simulator process: ${args[1]}`; }
  else if (command === 'files' && args[0] === 'list') output = Object.keys(state.files).sort().join('\n') || 'Virtual workspace is empty.';
  else throw new Error('Unknown command. Type `help` for the safe simulator command list. No host shell is available.');
  return { output };
}
export async function listFiles() { const state = await load(); return Object.keys(state.files).sort().map((name) => ({ path: name, size: Buffer.byteLength(state.files[name]) })); }
export async function readVirtualFile(input) { const file = safeVirtualPath(input); const state = await load(); if (!(file in state.files)) throw new Error('Virtual file not found.'); return { path: file, content: state.files[file] }; }
export async function writeVirtualFile(input, content) {
  const file = safeVirtualPath(input);
  if (typeof content !== 'string' || Buffer.byteLength(content) > MAX_FILE_BYTES) throw new Error('Virtual files must be text and no larger than 32 KB.');
  const state = await load();
  if (!(file in state.files) && Object.keys(state.files).length >= MAX_FILES) throw new Error('Virtual workspace file limit reached.');
  state.files[file] = content; record(state, `Saved virtual file ${file}`, 'file'); await save(state); return { path: file, size: Buffer.byteLength(content) };
}
export async function deleteVirtualFile(input) {
  const file = safeVirtualPath(input); const state = await load();
  if (file === '/readme.txt') throw new Error('The workspace readme is protected.');
  if (!(file in state.files)) throw new Error('Virtual file not found.');
  delete state.files[file]; record(state, `Deleted virtual file ${file}`, 'file'); await save(state); return { deleted: file };
}
export async function exportBackup() { const state = await load(); return { product: 'Digital Computer OS', schemaVersion: 1, exportedAt: new Date().toISOString(), state }; }
export async function importBackup(data) {
  if (!data || data.product !== 'Digital Computer OS' || data.schemaVersion !== 1 || !data.state || !data.state.files || !Array.isArray(data.state.processes)) throw new Error('Backup format not recognized.');
  const files = data.state.files;
  if (Object.keys(files).length > MAX_FILES) throw new Error('Backup exceeds the virtual file limit.');
  for (const [name, content] of Object.entries(files)) { safeVirtualPath(name); if (typeof content !== 'string' || Buffer.byteLength(content) > MAX_FILE_BYTES) throw new Error('Backup contains an invalid virtual file.'); }
  const safeProcesses = clone(BASE_PROCESSES);
  for (const p of data.state.processes) {
    if (!p || typeof p.id !== 'string' || typeof p.name !== 'string' || !['running', 'stopped'].includes(p.status)) throw new Error('Backup contains an invalid process record.');
    if (safeProcesses.some((known) => known.id === p.id) || APPS.some((known) => known.id === p.id)) safeProcesses.push({ id: p.id, name: p.name, kind: APPS.some((a) => a.id === p.id) ? 'app' : 'optional', status: p.status, cpu: 0, memory: 0 });
  }
  const state = { schemaVersion: 1, createdAt: new Date().toISOString(), bootAt: new Date().toISOString(), files: clone(files), processes: safeProcesses, activity: [{ time: new Date().toISOString(), text: 'Backup restored', type: 'system' }] };
  await save(state); return { restored: true, fileCount: Object.keys(files).length };
}
