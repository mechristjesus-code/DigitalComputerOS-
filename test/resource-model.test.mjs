import test from 'node:test';
import assert from 'node:assert/strict';
import { getResourceSnapshot, RESOURCE_MODEL_SCHEMA_VERSION } from '../lib/resource-model.mjs';

const fixture = () => ({
  system: { cpu: 18.5, memory: 12.5, storageUsed: 4096, fileCount: 3 },
  processes: [
    { id: 'kernel', name: 'Core Scheduler', status: 'running', cpu: 2.4, memory: 18 },
    { id: 'storage', name: 'Virtual Storage', status: 'running', cpu: 1.1, memory: 24 },
    { id: 'assistant', name: 'AI Assistant', status: 'stopped', cpu: 0, memory: 0 },
  ],
});

test('resource model returns bounded, explicitly simulated CPU, memory, storage, and process data', () => {
  const result = getResourceSnapshot(fixture());
  assert.equal(result.schemaVersion, RESOURCE_MODEL_SCHEMA_VERSION);
  assert.equal(result.mode, 'simulated');
  assert.match(result.notice, /not Android or host hardware/);
  assert.deepEqual(result.cpu, {
    virtualCores: 4,
    utilizationPercent: 18.5,
    processAllocationPercent: 3.5,
    overheadPercent: 15,
    availablePercent: 81.5,
  });
  assert.equal(result.memory.capacityMb, 2048);
  assert.equal(result.memory.usedMb, 256);
  assert.equal(result.memory.processAllocationMb, 42);
  assert.equal(result.memory.availableMb, 1792);
  assert.equal(result.storage.usedBytes, 4096);
  assert.equal(result.storage.virtualFileCount, 3);
  assert.deepEqual(
    { total: result.processes.total, running: result.processes.running, stopped: result.processes.stopped },
    { total: 3, running: 2, stopped: 1 },
  );
  assert.deepEqual(result.processes.items[2], {
    id: 'assistant', name: 'AI Assistant', status: 'stopped', cpuPercent: 0, memoryMb: 0,
  });
});

test('resource model does not mutate the supplied simulator snapshot', () => {
  const input = fixture();
  const before = structuredClone(input);
  getResourceSnapshot(input);
  assert.deepEqual(input, before);
});

test('resource model rejects malformed snapshots and out-of-range values', () => {
  assert.throws(() => getResourceSnapshot(null), /snapshot is required/);
  assert.throws(() => getResourceSnapshot({ system: {}, processes: [] }), /percentages/);
  const badCpu = fixture(); badCpu.system.cpu = 101;
  assert.throws(() => getResourceSnapshot(badCpu), /percentages/);
  const badMemory = fixture(); badMemory.system.memory = -1;
  assert.throws(() => getResourceSnapshot(badMemory), /percentages/);
  const badStorage = fixture(); badStorage.system.storageUsed = -1;
  assert.throws(() => getResourceSnapshot(badStorage), /storage usage/);
  const badFiles = fixture(); badFiles.system.fileCount = 101;
  assert.throws(() => getResourceSnapshot(badFiles), /file count/);
  const badProcess = fixture(); badProcess.processes[0].cpu = 101;
  assert.throws(() => getResourceSnapshot(badProcess), /Process resource record/);
  const duplicate = fixture(); duplicate.processes[1].id = 'kernel';
  assert.throws(() => getResourceSnapshot(duplicate), /unique/);
});

test('resource model clamps free storage to zero when usage exceeds the simulated capacity', () => {
  const input = fixture();
  input.system.storageUsed = 2 * 1024 * 1024 * 1024;
  const result = getResourceSnapshot(input);
  assert.equal(result.storage.availableBytes, 0);
  assert.equal(result.storage.utilizationPercent, 100);
});
