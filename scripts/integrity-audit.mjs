import { runIntegrityAudit } from '../lib/integrity-audit.mjs';
const report=await runIntegrityAudit();
console.log(JSON.stringify(report,null,2));
if(report.status==='FAIL') process.exitCode=1;
