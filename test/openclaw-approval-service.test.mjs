import test from 'node:test';
import assert from 'node:assert/strict';
import { createOwnerApproval, consumeOwnerApproval } from '../integrations/openclaw/approval-service.mjs';
const NOW = Date.parse('2026-11-30T12:00:00.000Z');
const policy = { schemaVersion:1, ownerControlled:true, defaultPermission:'deny', permissions:{read_minimized_simulated_context:'allow',modify_project_files:'approval_required',execute_shell:'deny'}, selfEscalation:false, agentMayApproveOwnActions:false, policyChangesRequireOwner:true };
const payload = {fileId:'draft-17',operation:'revise',revision:2};
const actor = {session:'server-validated-session'};
const authorizeOwner = async (value) => value === actor ? {role:'owner',ownerId:'owner-1'} : null;
function makeStore() {
 const records = new Map();
 return { records,
  async insertApproval(record) { if(records.has(record.approvalId)) return false; records.set(record.approvalId,{...record}); return true; },
  async consumeApprovalOnce(input) {
   const r=records.get(input.approvalId);
   if(!r || r.ownerId!==input.ownerId || r.action!==input.action || r.payloadDigest!==input.payloadDigest || r.consumedAt!==null || Date.parse(r.expiresAt)<=Date.parse(input.consumedAt)) return false;
   r.consumedAt=input.consumedAt; return true;
  }
 };
}
test('creates approval only after trusted owner authorization',async()=>{const store=makeStore();const r=await createOwnerApproval({actor,authorizeOwner,store,action:'modify_project_files',policy,payload,now:NOW});assert.equal(r.ok,true);assert.equal(r.approvalConsumed,false);assert.equal(r.executionAuthorized,false);assert.equal(store.records.size,1);});
test('rejects non-owner actors and missing store',async()=>{const store=makeStore();assert.equal((await createOwnerApproval({actor:{},authorizeOwner,store,action:'modify_project_files',policy,payload,now:NOW})).ok,false);assert.equal((await createOwnerApproval({actor,authorizeOwner,action:'modify_project_files',policy,payload,now:NOW})).reasonCode,'approval_store_unavailable');});
test('rejects denied actions and unsafe approval lifetime',async()=>{const store=makeStore();assert.equal((await createOwnerApproval({actor,authorizeOwner,store,action:'execute_shell',policy,payload,now:NOW})).reasonCode,'action_not_approval_eligible');assert.equal((await createOwnerApproval({actor,authorizeOwner,store,action:'modify_project_files',policy,payload,ttlMs:1,now:NOW})).reasonCode,'invalid_approval_lifetime');});
test('consumes exact approval once without authorizing or executing the action',async()=>{const store=makeStore();const c=await createOwnerApproval({actor,authorizeOwner,store,action:'modify_project_files',policy,payload,now:NOW});const args={actor,authorizeOwner,store,approvalId:c.approvalId,action:'modify_project_files',policy,payload,now:NOW+1000};const r=await consumeOwnerApproval(args);assert.equal(r.ok,true);assert.equal(r.approvalConsumed,true);assert.equal(r.executionAuthorized,false);assert.equal('payloadDigest' in r,false);assert.equal('ownerId' in r,false);assert.equal((await consumeOwnerApproval(args)).reasonCode,'approval_missing_expired_mismatched_or_consumed');});
test('rejects changed payload, wrong owner and expired approval',async()=>{for(const scenario of [{payload:{...payload,revision:3}},{actor:{}},{now:NOW+60_001}]){const store=makeStore();const c=await createOwnerApproval({actor,authorizeOwner,store,action:'modify_project_files',policy,payload,now:NOW});const r=await consumeOwnerApproval({actor,authorizeOwner,store,approvalId:c.approvalId,action:'modify_project_files',policy,payload,now:NOW+1000,...scenario});assert.equal(r.ok,false);assert.equal(r.approvalConsumed,false);assert.equal(r.executionAuthorized,false);}});
test('concurrent consumption succeeds at most once with an atomic store',async()=>{const store=makeStore();const c=await createOwnerApproval({actor,authorizeOwner,store,action:'modify_project_files',policy,payload,now:NOW});const args={actor,authorizeOwner,store,approvalId:c.approvalId,action:'modify_project_files',policy,payload,now:NOW+1000};const results=await Promise.all([consumeOwnerApproval(args),consumeOwnerApproval(args)]);assert.equal(results.filter(x=>x.ok).length,1);assert.equal(results.filter(x=>x.executionAuthorized).length,0);});
