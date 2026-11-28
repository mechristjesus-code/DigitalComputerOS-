import { getRuntimeDiagnostics } from '../lib/runtime-diagnostics.mjs';

const diagnostics = getRuntimeDiagnostics();
console.log(JSON.stringify(diagnostics, null, 2));
if (!diagnostics.nodeSupported || !diagnostics.validPort) process.exitCode = 1;
