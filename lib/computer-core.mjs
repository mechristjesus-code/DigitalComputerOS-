import { readFile, writeFile, rename, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { getServiceSnapshot } from './service-registry.mjs';

const DATA_DIR = path.resolve(process.env.DCOS_DATA_DIR || 'data');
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
const FILE_TYPES = {
  '.txt': 'text/plain', '.md': 'text/markdown', '.json': 'application/json',
  '.js': 'text/javascript', '.mjs': 'text/javascript', '.html': 'text/html',
  '.css': 'text/css', '.csv': 'text/csv', '.xml': 'application/xml',
};
export const CAPABILITIES = Object.freeze([
  'virtual-files',
  'safe-terminal',
  'process-simulator',
  'backup-export',
  'read-only-assistant',
  'backup-restore-preview',
  'runtime-diagnostics',
  'data-only-plugin-registry',
  'modular-system-architecture',
  'service-registry',
  'verified-snapshots',
]);
const BACKUP_SCHEMA_VERSION = 2;

const clone = (value) => JSON.parse(JSON.stringify(value));
const isRecord = (value) => value !== null && typeof value === 'object' && !Array.isArray(value) && [Object.prototype, null].includes(Object.getPrototypeOf(value));
const fileType = (name) => FILE_TYPES[path.posix.extname(name).toLowerCase()] || 'text/plain';

// Every read and mutation uses the same queue. Helpers inside it never call an
// exported operation, so nested process/terminal actions cannot deadlock.
let stateQueue = Promise.resolve();
function serialize(operation) {
  const result = stateQueue.then(operation);
  stateQueue = result.then(() => undefined, () => undefined);
  return result;
}
function withState(operation, { persistDefault = true } = {}) {
  return serialize(async () => operation(await load({ persistDefault })));
}
function validMetadata(value) {
  if (!isRecord(value) || !Object.hasOwn(value, 'modifiedAt') || !Object.hasOwn(value, 'type')) return false;
  if (typeof value.type !== 'string' || value.type.length > 120 || !/^[a-z0-9][a-z0-9!#$&^_.+-]*\/[a-z0-9][a-z0-9!#$&^_.+-]*$/i.test(value.type)) return false;
  if (value.modifiedAt === null) return true;
  if (typeof value.modifiedAt !== 'string') return false;
  const date = new Date(value.modifiedAt);
  return Number.isFinite(date.getTime()) && date.toISOString() === value.modifiedAt;
}
function metadataForFiles(files, metadata) {
  return Object.fromEntries(Object.keys(files).map((name) => {
    const value = isRecord(metadata) && Object.hasOwn(metadata, name) ? metadata[name] : undefined;
    return [name, validMetadata(value)
      ? { modifiedAt: value.modifiedAt, type: value.type }
      : { modifiedAt: null, type: fileType(name) }];
  }));
}
function defaultState() {
  const now = new Date().toISOString();
  const files = {
    '/readme.txt': 'This is a virtual workspace. It is not your host filesystem.\n',
    '/projects/welcome.md': '# Your digital workspace\n\nTry `help` in the safe simulator terminal.\n',
  };
  return {
    schemaVersion: 1, createdAt: now, bootAt: now, files,
    fileMetadata: Object.fromEntries(Object.keys(files).map((name) => [name, { modifiedAt: now, type: fileType(name) }])),
    processes: clone(BASE_PROCESSES), activity: [{ time: now, text: 'Simulator initialized', type: 'system' }],
  };
}
async function save(state) {
  await mkdir(DATA_DIR, { recursive: true });
  const tmp = `${STATE_FILE}.tmp`;
  await writeFile(tmp, JSON.stringify(state, null, 2), { mode: 0o600 });
  await rename(tmp, STATE_FILE);
}
async function load({ persistDefault = true } = {}) {
  try {
    const parsed = JSON.parse(await readFile(STATE_FILE, 'utf8'));
    if (parsed.schemaVersion !== 1 || !Array.isArray(parsed.processes) || !isRecord(parsed.files)) throw new Error('Invalid state');
    // Legacy schema-1 files have no known modification time. Do not invent one
    // from the boot/creation time, or rewrite the on-disk state just to read it.
    parsed.fileMetadata = metadataForFiles(parsed.files, parsed.fileMetadata);
    return parsed;
  } catch (error) {
    if (error.code !== 'ENOENT') console.warn('State could not be loaded; starting a fresh simulator state.');
    const state = defaultState();
    if (persistDefault) await save(state);
    return state;
  }
}
function record(state, text, type = 'info') {
  state.activity.unshift({ time: new Date().toISOString(), text, type });
  state.activity = state.activity.slice(0, 30);
}
function safeVirtualPath(input) {
  if (typeof input !== 'string' || input.length > 180 || !input.startsWith('/') || input === '/' || input.endsWith('/') || input.includes('\\') || /\p{Cc}/u.test(input)) throw new Error('Use an absolute virtual file path such as /projects/notes.txt (not a directory).');
  const normalized = path.posix.normalize(input);
  if (normalized !== input || input.split('/').some((part) => part === '.' || part === '..')) throw new Error('Path traversal is not allowed.');
  return normalized;
}
function snapshotFromState(state) {
  const running = state.processes.filter((p) => p.status === 'running');
  const cpu = Math.min(98, Math.round((running.reduce((sum, p) => sum + p.cpu, 0) + 8 + Math.random() * 4) * 10) / 10);
  const memory = Math.min(92, Math.round(running.reduce((sum, p) => sum + p.memory, 0) + 96 + Math.random() * 14));
  const uptimeSeconds = Math.max(0, Math.floor((Date.now() - Date.parse(state.bootAt)) / 1000));
  return { system: { name: 'DC / OS', mode: 'SIMULATED', status: 'operational', cpu, memory, uptimeSeconds, host: 'Simulator process', storageUsed: Object.values(state.files).reduce((n, v) => n + Buffer.byteLength(v), 0), fileCount: Object.keys(state.files).length }, capabilities: [...CAPABILITIES], processes: state.processes, activity: state.activity, services: getServiceSnapshot(Object.keys(state.files).length).services };
}
export async function getSnapshot({ persistDefault = true } = {}) {
  return withState(snapshotFromState, { persistDefault });
}
export async function getCapabilities() {
  return { capabilities: [...CAPABILITIES], mode: 'simulated' };
}
function applyProcessControl(state, id, action) {
  if (id === 'kernel' || id === 'storage' || id === 'network') throw new Error('Core system processes cannot be stopped from the simulator.');
  let process = state.processes.find((p) => p.id === id);
  if (action === 'launch') {
    const app = APPS.find((item) => item.id === id);
    if (!app) throw new Error('That application is not in the approved app catalog.');
    if (!process) { process = { ...app, kind: 'app', status: 'running' }; state.processes.push(process); }
    else process.status = 'running';
  } else {
    if (!process) throw new Error('Process not found.');
    if (action === 'stop') process.status = 'stopped';
    else if (action === 'restart') process.status = 'running';
    else throw new Error('Supported actions: launch, stop, restart.');
  }
  record(state, `${process.name} ${process.status}`, 'process');
}
export async function controlProcess(id, action) {
  return withState(async (state) => {
    applyProcessControl(state, id, action);
    await save(state);
    return snapshotFromState(state);
  });
}
export async function runSafeCommand(input) {
  return withState(async (state) => {
    if (typeof input !== 'string' || input.length > 160) throw new Error('Command is too long.');
    const [command, ...args] = input.trim().split(/\s+/);
    let output;
    if (!command || command === 'help') output = 'Approved commands:\n  help                 Show this help\n  status               Show simulated system status\n  process list         List simulated processes\n  process start ID     Start a catalog app or optional service\n  process stop ID      Stop a non-core process\n  files list           List virtual workspace files\n  clear                Clear this console';
    else if (command === 'clear') output = '';
    else if (command === 'status') { const snap = snapshotFromState(state); output = `DC / OS ${snap.system.status}\nMode: ${snap.system.mode}\nSimulated CPU: ${snap.system.cpu}%\nSimulated memory: ${snap.system.memory}%`; }
    else if (command === 'process' && args[0] === 'list') output = state.processes.map((p) => `${p.status.padEnd(8)} ${p.id} — ${p.name}`).join('\n');
    else if (command === 'process' && args[0] === 'start' && args[1]) { applyProcessControl(state, args[1], 'launch'); await save(state); output = `Started approved process: ${args[1]}`; }
    else if (command === 'process' && args[0] === 'stop' && args[1]) { applyProcessControl(state, args[1], 'stop'); await save(state); output = `Stopped simulator process: ${args[1]}`; }
    else if (command === 'files' && args[0] === 'list') output = Object.keys(state.files).sort().join('\n') || 'Virtual workspace is empty.';
    else throw new Error('Unknown command. Type `help` for the safe simulator command list. No host shell is available.');
    return { output };
  });
}
function fileDetails(state, file) {
  return { path: file, size: Buffer.byteLength(state.files[file]), ...state.fileMetadata[file] };
}
export async function listFiles() {
  return withState((state) => Object.keys(state.files).sort().map((name) => fileDetails(state, name)));
}
export async function readVirtualFile(input) {
  return withState((state) => {
    const file = safeVirtualPath(input);
    if (!Object.hasOwn(state.files, file)) throw new Error('Virtual file not found.');
    return { ...fileDetails(state, file), content: state.files[file] };
  });
}
export async function writeVirtualFile(input, content) {
  return withState(async (state) => {
    const file = safeVirtualPath(input);
    if (typeof content !== 'string' || Buffer.byteLength(content) > MAX_FILE_BYTES) throw new Error('Virtual files must be text and no larger than 32 KB.');
    if (!Object.hasOwn(state.files, file) && Object.keys(state.files).length >= MAX_FILES) throw new Error('Virtual workspace file limit reached.');
    state.files[file] = content;
    state.fileMetadata[file] = { modifiedAt: new Date().toISOString(), type: fileType(file) };
    record(state, `Saved virtual file ${file}`, 'file');
    await save(state);
    return fileDetails(state, file);
  });
}
export async function renameVirtualFile(from, to) {
  return withState(async (state) => {
    const source = safeVirtualPath(from);
    const destination = safeVirtualPath(to);
    if (source === '/readme.txt' || destination === '/readme.txt') throw new Error('The workspace readme is protected.');
    if (!Object.hasOwn(state.files, source)) throw new Error('Virtual file not found.');
    if (Object.hasOwn(state.files, destination)) throw new Error('Destination virtual file already exists.');
    state.files[destination] = state.files[source];
    state.fileMetadata[destination] = state.fileMetadata[source];
    delete state.files[source];
    delete state.fileMetadata[source];
    record(state, `Renamed virtual file ${source} to ${destination}`, 'file');
    await save(state);
    return fileDetails(state, destination);
  });
}
export async function deleteVirtualFile(input) {
  return withState(async (state) => {
    const file = safeVirtualPath(input);
    if (file === '/readme.txt') throw new Error('The workspace readme is protected.');
    if (!Object.hasOwn(state.files, file)) throw new Error('Virtual file not found.');
    delete state.files[file];
    delete state.fileMetadata[file];
    record(state, `Deleted virtual file ${file}`, 'file');
    await save(state);
    return { deleted: file };
  });
}
function normalizeBackup(data) {
  if (!isRecord(data) || data.product !== 'Digital Computer OS' || ![1, BACKUP_SCHEMA_VERSION].includes(data.schemaVersion) || !isRecord(data.state) || !isRecord(data.state.files) || !Array.isArray(data.state.processes)) throw new Error('Backup format not recognized. Expected Digital Computer OS backup schema 1 or 2.');
  const sourceSchemaVersion = data.schemaVersion;
  const files = data.state.files;
  if (Object.keys(files).length > MAX_FILES) throw new Error('Backup exceeds the virtual file limit.');
  for (const [name, content] of Object.entries(files)) { safeVirtualPath(name); if (typeof content !== 'string' || Buffer.byteLength(content) > MAX_FILE_BYTES) throw new Error('Backup contains an invalid virtual file.'); }
  if (Object.hasOwn(data.state, 'fileMetadata')) {
    if (!isRecord(data.state.fileMetadata)) throw new Error('Backup contains invalid file metadata.');
    for (const [name, metadata] of Object.entries(data.state.fileMetadata)) {
      safeVirtualPath(name);
      if (!Object.hasOwn(files, name) || !validMetadata(metadata)) throw new Error('Backup contains invalid file metadata.');
    }
  }
  const safeProcesses = clone(BASE_PROCESSES);
  for (const p of data.state.processes) {
    if (!p || typeof p.id !== 'string' || typeof p.name !== 'string' || !['running', 'stopped'].includes(p.status)) throw new Error('Backup contains an invalid process record.');
    if (!safeProcesses.some((known) => known.id === p.id) && APPS.some((known) => known.id === p.id)) safeProcesses.push({ id: p.id, name: p.name, kind: 'app', status: p.status, cpu: 0, memory: 0 });
  }
  const warnings = sourceSchemaVersion === 1 ? ['Legacy schema 1 backup migrated; unknown file timestamps remain null.'] : [];
  return {
    state: { schemaVersion: 1, createdAt: new Date().toISOString(), bootAt: new Date().toISOString(), files: clone(files), fileMetadata: metadataForFiles(files, data.state.fileMetadata), processes: safeProcesses, activity: [{ time: new Date().toISOString(), text: 'Backup restored', type: 'system' }] },
    sourceSchemaVersion,
    migration: sourceSchemaVersion === 1 ? 'schema-1-to-schema-2' : 'none',
    warnings,
  };
}
function backupSummary(normalized) {
  const { state } = normalized;
  return { valid: true, sourceSchemaVersion: normalized.sourceSchemaVersion, targetSchemaVersion: BACKUP_SCHEMA_VERSION, migration: normalized.migration, fileCount: Object.keys(state.files).length, processCount: state.processes.length, bytes: Object.values(state.files).reduce((total, content) => total + Buffer.byteLength(content), 0), warnings: normalized.warnings };
}
export async function exportBackup() {
  return withState((state) => ({ product: 'Digital Computer OS', schemaVersion: BACKUP_SCHEMA_VERSION, exportedAt: new Date().toISOString(), state }));
}
export async function previewBackup(data) {
  return serialize(() => backupSummary(normalizeBackup(data)));
}
export async function importBackup(data) {
  return serialize(async () => {
    const normalized = normalizeBackup(data);
    await save(normalized.state);
    return { restored: true, fileCount: Object.keys(normalized.state.files).length, migration: normalized.migration, warnings: normalized.warnings };
  });
}
export async function importBackupWithCheckpoint(data, createCheckpoint) {
  if (typeof createCheckpoint !== 'function') throw new Error('A pre-restore checkpoint callback is required.');
  return serialize(async () => {
    const normalized = normalizeBackup(data);
    const current = await load();
    const currentBackup = {
      product: 'Digital Computer OS',
      schemaVersion: BACKUP_SCHEMA_VERSION,
      exportedAt: new Date().toISOString(),
      state: clone(current),
    };
    await createCheckpoint(currentBackup);
    await save(normalized.state);
    return { restored: true, fileCount: Object.keys(normalized.state.files).length, migration: normalized.migration, warnings: normalized.warnings };
  });
}
