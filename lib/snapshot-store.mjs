import { mkdir, readFile, readdir, rename, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

export const SNAPSHOT_SCHEMA_VERSION = 1;
export const MAX_SNAPSHOTS = 20;
export const MAX_SNAPSHOT_BYTES = 100_000;
const ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function validateDirectory(directory) {
  if (typeof directory !== 'string' || !path.isAbsolute(directory)) {
    throw new Error('Snapshot directory must be an absolute application-owned path.');
  }
  return directory;
}
function validateId(id) {
  if (typeof id !== 'string' || !ID_PATTERN.test(id)) throw new Error('Snapshot ID is invalid.');
  return id;
}
function validateLabel(label) {
  if (typeof label !== 'string' || label.trim().length < 1 || label.trim().length > 60) {
    throw new Error('Snapshot label must contain 1 to 60 characters.');
  }
  return label.trim();
}
function snapshotPath(directory, id) {
  return path.join(validateDirectory(directory), `${validateId(id)}.json`);
}
function encodeSnapshot(snapshot) {
  const encoded = JSON.stringify(snapshot);
  const bytes = Buffer.byteLength(encoded);
  if (bytes > MAX_SNAPSHOT_BYTES) throw new Error(`Snapshot exceeds the ${MAX_SNAPSHOT_BYTES}-byte limit.`);
  return { encoded, bytes };
}

export async function createSnapshot({ label, backup }, directory) {
  const safeLabel = validateLabel(label);
  if (!backup || typeof backup !== 'object' || Array.isArray(backup) || backup.product !== 'Digital Computer OS') {
    throw new Error('A valid Digital Computer OS backup is required.');
  }
  const id = randomUUID();
  const createdAt = new Date().toISOString();
  const record = { schemaVersion: SNAPSHOT_SCHEMA_VERSION, id, label: safeLabel, createdAt, backup };
  const { encoded, bytes } = encodeSnapshot(record);
  const root = validateDirectory(directory);
  await mkdir(root, { recursive: true, mode: 0o700 });
  const existing = await readdir(root);
  if (existing.filter((name) => /^[0-9a-f-]{36}\.json$/i.test(name)).length >= MAX_SNAPSHOTS) {
    throw new Error(`Snapshot limit reached (${MAX_SNAPSHOTS}). Delete an older snapshot before creating another.`);
  }
  const target = snapshotPath(root, id);
  const temporary = path.join(root, `.${id}.tmp`);
  try {
    await writeFile(temporary, encoded, { encoding: 'utf8', mode: 0o600, flag: 'wx' });
    await rename(temporary, target);
  } catch (error) {
    await unlink(temporary).catch(() => {});
    throw error;
  }
  return { id, label: safeLabel, createdAt, bytes };
}

export async function listSnapshots(directory) {
  const root = validateDirectory(directory);
  await mkdir(root, { recursive: true, mode: 0o700 });
  const names = await readdir(root);
  const records = [];
  for (const name of names) {
    if (!/^[0-9a-f-]{36}\.json$/i.test(name)) continue;
    const raw = await readFile(path.join(root, name), 'utf8');
    let record;
    try { record = JSON.parse(raw); } catch { throw new Error(`Snapshot file is corrupt: ${name}`); }
    if (record?.schemaVersion !== SNAPSHOT_SCHEMA_VERSION || record.id !== name.slice(0, -5)
      || typeof record.label !== 'string' || typeof record.createdAt !== 'string'
      || !record.backup || record.backup.product !== 'Digital Computer OS') {
      throw new Error(`Snapshot file has an unsupported format: ${name}`);
    }
    records.push({ id: record.id, label: record.label, createdAt: record.createdAt, bytes: Buffer.byteLength(raw) });
  }
  return records.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function readSnapshot(id, directory) {
  const target = snapshotPath(directory, id);
  const raw = await readFile(target, 'utf8');
  if (Buffer.byteLength(raw) > MAX_SNAPSHOT_BYTES) throw new Error('Snapshot exceeds the supported size limit.');
  let record;
  try { record = JSON.parse(raw); } catch { throw new Error('Snapshot file is corrupt.'); }
  if (record?.schemaVersion !== SNAPSHOT_SCHEMA_VERSION || record.id !== id
    || !record.backup || record.backup.product !== 'Digital Computer OS') {
    throw new Error('Snapshot format is invalid or unsupported.');
  }
  return record;
}

export async function deleteSnapshot(id, directory) {
  await unlink(snapshotPath(directory, id));
  return { deleted: true, id };
}
