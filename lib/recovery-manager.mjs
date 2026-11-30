import path from 'node:path';
import { runIntegrityAudit } from './integrity-audit.mjs';
import { buildRestorePreview } from './restore-preview.mjs';
import { buildRecoveryStagingManifest } from './recovery-staging.mjs';

export async function buildRecoveryManagerReport({
  backup,
  currentState,
  root = process.cwd(),
  dataDir = path.resolve(root, 'data'),
  generatedAt = new Date(),
} = {}) {
  if (!(generatedAt instanceof Date) || !Number.isFinite(generatedAt.getTime())) {
    throw new Error('Recovery manager timestamp is invalid.');
  }

  const audit = await runIntegrityAudit({ root, dataDir, now: generatedAt });
  const preview = buildRestorePreview(backup, currentState, { generatedAt });
  const staging = buildRecoveryStagingManifest(backup, preview, { generatedAt });

  return {
    managerVersion: 1,
    generatedAt: generatedAt.toISOString(),
    mode: 'read-only-recovery-review',
    status: audit.status,
    audit,
    preview,
    staging,
    authorization: {
      ownerApprovalRequired: true,
      stagingAllowed: false,
      restoreAllowed: false,
      liveStateMutationAllowed: false,
    },
    nextActions: [
      'Review audit failures and warnings.',
      'Review the restore preview classifications.',
      'Verify every SHA-256 entry in the staging manifest independently.',
      'Obtain explicit owner approval before any separate staging or restore operation.',
    ],
  };
}
