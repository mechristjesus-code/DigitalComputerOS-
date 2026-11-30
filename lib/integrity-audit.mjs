import { readdir, lstat, readFile } from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';

const REQUIRED = ['server.mjs','package.json','lib/computer-core.mjs','lib/snapshot-store.mjs','public/index.html'];
const SNAPSHOT_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const sha = (s) => createHash('sha256').update(s).digest('hex');

export async function runIntegrityAudit({ root = process.cwd(), dataDir = path.resolve(root,'data'), now = new Date() } = {}) {
  const checks = [];
  const add = (id, status, detail) => checks.push({ id, status, detail });
  for (const file of REQUIRED) {
    try {
      const info = await lstat(path.join(root,file));
      add('required:'+file, info.isFile() && !info.isSymbolicLink() ? 'PASS' : 'FAIL',
        info.isFile() && !info.isSymbolicLink() ? 'Required file exists as a regular file.' : 'Expected a regular file; symlinks are not accepted.');
    } catch (e) { add('required:'+file, e.code === 'ENOENT' ? 'FAIL' : 'WARN', e.code === 'ENOENT' ? 'Required file is missing.' : 'Unable to inspect file.'); }
  }
  try {
    const statePath = path.join(dataDir,'system.json');
    const info = await lstat(statePath);
    if (!info.isFile() || info.isSymbolicLink()) add('state-file','FAIL','State entry is not a regular file.');
    else {
      try {
        const state=JSON.parse(await readFile(statePath,'utf8'));
        const ok=state?.schemaVersion===1 && Array.isArray(state.processes) && state.files && typeof state.files==='object' && !Array.isArray(state.files);
        add('state-file',ok?'PASS':'FAIL',ok?'State JSON and core fields are valid.':'State JSON is valid but required schema fields are missing or invalid.');
      } catch { add('state-file','FAIL','State file is not valid JSON.'); }
    }
  } catch(e) { add('state-file',e.code==='ENOENT'?'WARN':'FAIL',e.code==='ENOENT'?'State file has not yet been created.':'Unable to inspect state file.'); }
  const snapDir=path.join(dataDir,'snapshots');
  try {
    const names=await readdir(snapDir); let valid=0, invalid=0;
    for(const name of names) {
      if(!name.endsWith('.json')) continue;
      const id=name.slice(0,-5); if(!SNAPSHOT_ID.test(id)){invalid++;continue;}
      try {
        const info=await lstat(path.join(snapDir,name));
        if(!info.isFile()||info.isSymbolicLink()||info.size>5*1024*1024+100000){invalid++;continue;}
        const envelope=JSON.parse(await readFile(path.join(snapDir,name),'utf8'));
        const backup=envelope?.backup;
        const structure=envelope?.storeSchemaVersion===1&&envelope.id===id&&typeof envelope.createdAt==='string'&&typeof envelope.sha256==='string'&&backup?.product==='Digital Computer OS'&&[1,2].includes(backup.schemaVersion)&&backup.state?.files&&typeof backup.state.files==='object'&&!Array.isArray(backup.state.files);
        if(!structure){invalid++;continue;}
        if(sha(JSON.stringify(backup))!==envelope.sha256){invalid++;continue;}
        valid++;
      }catch{invalid++;}
    }
    add('snapshots',invalid?'WARN':'PASS',`Read-only scan found ${valid} verified and ${invalid} invalid snapshot entries.`);
  } catch(e) { add('snapshots',e.code==='ENOENT'?'PASS':'WARN',e.code==='ENOENT'?'Snapshot directory does not exist; no snapshots to audit.':'Snapshot directory could not be inspected.'); }
  const totals={pass:checks.filter(c=>c.status==='PASS').length,warn:checks.filter(c=>c.status==='WARN').length,fail:checks.filter(c=>c.status==='FAIL').length};
  return { auditVersion:1, generatedAt:now.toISOString(), mode:'read-only', totals, status:totals.fail?'FAIL':totals.warn?'WARN':'PASS', checks };
}
