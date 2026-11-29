import { createHash, randomUUID } from 'node:crypto';
import { lstat, mkdir, open, readdir, readFile, rm } from 'node:fs/promises';
import path from 'node:path';

export const SNAPSHOT_STORE_SCHEMA_VERSION = 1;
export const MAX_SNAPSHOTS = 10;
export const MAX_SNAPSHOT_BYTES = 5 * 1024 * 1024;

const ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const digest = (text) => createHash('sha256').update(text).digest('hex');
const defaultDirectory = () => path.resolve('data', 'snapshots');

function validBackup(backup) {
  return backup && typeof backup === 'object' && !Array.isArray(backup)
    && backup.product === 'Digital Computer OS'
    && [1, 2].includes(backup.schemaVersion)
    && backup.state && typeof backup.state === 'object'
    && backup.state.files && typeof backup.state.files === 'object'
    && !Array.isArray(backup.state.files);
}

function validId(id) {
  if (typeof id !== 'string' || !ID_PATTERN.test(id)) {
    throw new Error('Snapshot ID is invalid.');
  }
}

async function readEnvelope(id, directory) {
  validId(id);
  const file = path.join(directory, id + '.json');
  let envelope;
  try {
    const info = await lstat(file);
    if (!info.isFile() || info.isSymbolicLink()) throw new Error('Snapshot entry is not a regular file.');
    if (info.size > MAX_SNAPSHOT_BYTES + 100_000) throw new Error('Snapshot file exceeds the size limit.');
    envelope = JSON.parse(await readFile(file, 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') throw new Error('Snapshot was not found.');
    if (error instanceof SyntaxError) throw new Error('Snapshot data is not valid JSON.');
    throw error;
  }
  if (!envelope || envelope.storeSchemaVersion !== SNAPSHOT_STORE_SCHEMA_VERSION
    || envelope.id !== id || typeof envelope.createdAt !== 'string'
    || typeof envelope.sha256 !== 'string' || !/^[a-f0-9]{64}$/.test(envelope.sha256)
    || !validBackup(envelope.backup)) {
    throw new Error('Snapshot manifest is invalid.');
  }
  const serialized = JSON.stringify(envelope.backup);
  const actual = digest(serialized);
  if (actual !== envelope.sha256) throw new Error('Snapshot integrity check failed. Restore is blocked.');
  return { ...envelope, bytes: Buffer.byteLength(serialized), integrityValid: true };
}

export async function createSnapshot(backup, {
  directory = defaultDirectory(),
  now = new Date(),
  id = randomUUID(),
} = {}) {
  if (!validBackup(backup)) throw new Error('A valid Digital Computer OS backup is required.');
  validId(id);
  if (!(now instanceof Date) || !Number.isFinite(now.getTime())) throw new Error('Snapshot timestamp is invalid.');
  const serialized = JSON.stringify(backup);
  const bytes = Buffer.byteLength(serialized);
  if (bytes > MAX_SNAPSHOT_BYTES) throw new Error('Snapshot exceeds the 5 MiB size limit.');

  await mkdir(directory, { recursive: true, mode: 0o700 });
  const file = path.join(directory, id + '.json');
  const envelope = {
    storeSchemaVersion: SNAPSHOT_STORE_SCHEMA_VERSION,
    id,
    createdAt: now.toISOString(),
    sha256: digest(serialized),
    backup,
  };
  let created = false;
  try {
    // Exclusive creation prevents replacing an existing snapshot without relying
    // on hard links, which are unavailable on some Android/Termux filesystems.
    const handle = await open(file, 'wx', 0o600);
    created = true;
    try {
      await handle.writeFile(JSON.stringify(envelope), 'utf8');
      await handle.sync();
    } finally {
      await handle.close();
    }
  } catch (error) {
    if (created) await rm(file, { force: true }).catch(() => {});
    if (error.code === 'EEXIST') throw new Error('Snapshot ID already exists.');
    throw error;
  }

  const snapshots = await listSnapshots({ directory });
  const excess = snapshots.slice(MAX_SNAPSHOTS);
  for (const item of excess) await rm(path.join(directory, item.id + '.json'), { force: true });
  return {
    id,
    createdAt: envelope.createdAt,
    sha256: envelope.sha256,
    bytes,
    fileCount: Object.keys(backup.state.files).length,
    integrityValid: true,
  };
}

export async function listSnapshots({ directory = defaultDirectory() } = {}) {
  await mkdir(directory, { recursive: true, mode: 0o700 });
  const names = await readdir(directory);
  const items = [];
  for (const name of names) {
    if (!name.endsWith('.json')) continue;
    const id = name.slice(0, -5);
    if (!ID_PATTERN.test(id)) continue;
    try {
      const envelope = await readEnvelope(id, directory);
      items.push({
        id,
        createdAt: envelope.createdAt,
        sha256: envelope.sha256,
        bytes: envelope.bytes,
        fileCount: Object.keys(envelope.backup.state.files).length,
        integrityValid: true,
      });
    } catch {
      const info = await lstat(path.join(directory, name)).catch(() => null);
      items.push({ id, createdAt: null, sha256: null, bytes: info?.size ?? 0, fileCount: null, integrityValid: false });
    }
  }
  return items.sort((a, b) => {
    if (a.createdAt === null) return 1;
    if (b.createdAt === null) return -1;
    return b.createdAt.localeCompare(a.createdAt);
  });
}

export async function readSnapshot(id, { directory = defaultDirectory() } = {}) {
  const envelope = await readEnvelope(id, directory);
  return {
    id: envelope.id,
    createdAt: envelope.createdAt,
    sha256: envelope.sha256,
    bytes: envelope.bytes,
    fileCount: Object.keys(envelope.backup.state.files).length,
    integrityValid: true,
    backup: envelope.backup,
  };
}
