import { createHash } from 'node:crypto';

const MAX_FILES = 100;
const MAX_FILE_BYTES = 32_000;
const MAX_TOTAL_BYTES = 2 * 1024 * 1024;
const record = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const sha256 = (value) => createHash('sha256').update(value, 'utf8').digest('hex');

function validVirtualPath(value) {
  return typeof value === 'string'
    && value.length <= 180
    && value.startsWith('/')
    && value !== '/'
    && !value.endsWith('/')
    && !value.includes('\\')
    && !/[\u0000-\u001f\u007f]/.test(value)
    && value.split('/').every((part) => part !== '.' && part !== '..');
}

export function buildRecoveryStagingManifest(backup, preview, { generatedAt = new Date() } = {}) {
  if (!record(backup) || backup.product !== 'Digital Computer OS'
    || ![1, 2].includes(backup.schemaVersion)
    || !record(backup.state) || !record(backup.state.files)) {
    throw new Error('Backup format is invalid or unsupported.');
  }
  if (!record(preview) || preview.mode !== 'preview-only' || preview.restoreAllowed !== false
    || !record(preview.changes) || !Array.isArray(preview.changes.newFiles)
    || !Array.isArray(preview.changes.replacements)
    || !Array.isArray(preview.changes.unchanged)) {
    throw new Error('A valid non-mutating restore preview is required.');
  }
  if (!(generatedAt instanceof Date) || !Number.isFinite(generatedAt.getTime())) {
    throw new Error('Manifest timestamp is invalid.');
  }

  const files = backup.state.files;
  const names = Object.keys(files);
  if (names.length > MAX_FILES) throw new Error('Backup exceeds the virtual file count limit.');

  const classifications = new Map();
  for (const [kind, list] of [
    ['new', preview.changes.newFiles],
    ['replace', preview.changes.replacements],
    ['unchanged', preview.changes.unchanged],
  ]) {
    for (const name of list) {
      if (typeof name !== 'string' || classifications.has(name)) {
        throw new Error('Restore preview contains invalid or duplicate file classifications.');
      }
      classifications.set(name, kind);
    }
  }

  let totalBytes = 0;
  const entries = names.map((virtualPath) => {
    const content = files[virtualPath];
    if (!validVirtualPath(virtualPath) || typeof content !== 'string') {
      throw new Error('Backup contains an invalid virtual path or non-text file.');
    }
    const bytes = Buffer.byteLength(content, 'utf8');
    if (bytes > MAX_FILE_BYTES) throw new Error('Backup contains an oversized virtual file.');
    totalBytes += bytes;
    if (totalBytes > MAX_TOTAL_BYTES) throw new Error('Backup exceeds the total staging size limit.');
    const action = classifications.get(virtualPath);
    if (!action) throw new Error('Restore preview does not classify every backup file.');
    return { virtualPath, action, bytes, sha256: sha256(content) };
  });

  if (classifications.size !== names.length) {
    throw new Error('Restore preview classifications do not match the backup file list.');
  }

  return {
    manifestVersion: 1,
    generatedAt: generatedAt.toISOString(),
    mode: 'staging-plan-only',
    source: {
      product: backup.product,
      schemaVersion: backup.schemaVersion,
      fileCount: entries.length,
      totalBytes,
    },
    recovery: {
      staged: false,
      approved: false,
      approvalRequired: true,
      restoreAllowed: false,
    },
    entries,
    safeguards: [
      'No files were written to disk.',
      'No live simulator state was read or changed.',
      'No files were restored or deleted.',
      'Each entry includes a SHA-256 digest for later verification.',
      'Owner approval and a separate staging implementation are required before recovery.',
    ],
  };
}
