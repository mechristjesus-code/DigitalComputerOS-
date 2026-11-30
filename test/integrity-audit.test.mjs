import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, rm } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { runIntegrityAudit } from '../lib/integrity-audit.mjs';

test('integrity audit is read-only and reports missing state as warning', async()=>{
 const root=await mkdtemp(path.join(os.tmpdir(),'dcos-audit-'));
 try {
  for(const f of ['server.mjs','package.json','lib/computer-core.mjs','lib/snapshot-store.mjs','public/index.html']){
   await mkdir(path.dirname(path.join(root,f)),{recursive:true}); await writeFile(path.join(root,f),'fixture');
  }
  const report=await runIntegrityAudit({root,dataDir:path.join(root,'data'),now:new Date('2026-01-01T00:00:00.000Z')});
  assert.equal(report.mode,'read-only'); assert.equal(report.status,'WARN'); assert.equal(report.totals.fail,0);
 } finally { await rm(root,{recursive:true,force:true}); }
});
test('audit detects malformed state without modifying it',async()=>{
 const root=await mkdtemp(path.join(os.tmpdir(),'dcos-audit-'));
 try {
  for(const f of ['server.mjs','package.json','lib/computer-core.mjs','lib/snapshot-store.mjs','public/index.html']){await mkdir(path.dirname(path.join(root,f)),{recursive:true});await writeFile(path.join(root,f),'fixture');}
  const d=path.join(root,'data');await mkdir(d);const state=path.join(d,'system.json');await writeFile(state,'{"bad":true}');
  const before=await readFile(state,'utf8');const report=await runIntegrityAudit({root,dataDir:d});
  assert.equal(report.status,'FAIL');assert.equal((await readFile(state,'utf8')),before);
 } finally {await rm(root,{recursive:true,force:true});}
});
