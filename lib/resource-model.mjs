// Read-only simulated resource accounting. These values never query Android or host hardware.
export const RESOURCE_MODEL_SCHEMA_VERSION = 1;

const CPU_VIRTUAL_CORES = 4;
const MEMORY_CAPACITY_MB = 2048;
const STORAGE_CAPACITY_BYTES = 1024 * 1024 * 1024;

const isRecord = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const finiteInRange = (value, min, max) => typeof value === 'number' && Number.isFinite(value) && value >= min && value <= max;

export function getResourceSnapshot(snapshot) {
  if (!isRecord(snapshot) || !isRecord(snapshot.system) || !Array.isArray(snapshot.processes)) {
    throw new Error('A valid simulator snapshot is required.');
  }

  const { cpu, memory, storageUsed, fileCount } = snapshot.system;
  if (!finiteInRange(cpu, 0, 100) || !finiteInRange(memory, 0, 100)) {
    throw new Error('Simulated CPU and memory percentages must be between 0 and 100.');
  }
  if (!Number.isSafeInteger(storageUsed) || storageUsed < 0) {
    throw new Error('Simulated storage usage must be a non-negative safe integer.');
  }
  if (!Number.isInteger(fileCount) || fileCount < 0 || fileCount > 100) {
    throw new Error('Virtual file count must be between 0 and 100.');
  }
  if (snapshot.processes.length > 128) {
    throw new Error('Process count exceeds the resource model limit.');
  }

  const seen = new Set();
  const processes = snapshot.processes.map((process) => {
    if (!isRecord(process) || typeof process.id !== 'string' || !/^[a-z0-9][a-z0-9_-]{0,63}$/.test(process.id)
      || typeof process.name !== 'string' || process.name.length < 1 || process.name.length > 100
      || !['running', 'stopped'].includes(process.status)
      || !finiteInRange(process.cpu, 0, 100)
      || !finiteInRange(process.memory, 0, MEMORY_CAPACITY_MB)) {
      throw new Error('Process resource record is invalid.');
    }
    if (seen.has(process.id)) throw new Error('Process IDs must be unique in the resource snapshot.');
    seen.add(process.id);
    const running = process.status === 'running';
    return {
      id: process.id,
      name: process.name,
      status: process.status,
      cpuPercent: running ? process.cpu : 0,
      memoryMb: running ? process.memory : 0,
    };
  });

  const runningProcesses = processes.filter((process) => process.status === 'running');
  const processCpuPercent = runningProcesses.reduce((total, process) => total + process.cpuPercent, 0);
  const processMemoryMb = runningProcesses.reduce((total, process) => total + process.memoryMb, 0);
  const memoryUsedMb = Math.round(MEMORY_CAPACITY_MB * memory / 100);
  const storageUsedBytes = storageUsed;

  return {
    schemaVersion: RESOURCE_MODEL_SCHEMA_VERSION,
    mode: 'simulated',
    notice: 'All capacities and utilization values are simulator estimates, not Android or host hardware measurements.',
    cpu: {
      virtualCores: CPU_VIRTUAL_CORES,
      utilizationPercent: cpu,
      processAllocationPercent: Math.min(100, Math.round(processCpuPercent * 10) / 10),
      overheadPercent: Math.max(0, Math.round((cpu - processCpuPercent) * 10) / 10),
      availablePercent: Math.max(0, Math.round((100 - cpu) * 10) / 10),
    },
    memory: {
      capacityMb: MEMORY_CAPACITY_MB,
      usedMb: memoryUsedMb,
      processAllocationMb: Math.round(processMemoryMb),
      overheadMb: Math.max(0, memoryUsedMb - Math.round(processMemoryMb)),
      availableMb: MEMORY_CAPACITY_MB - memoryUsedMb,
      utilizationPercent: memory,
    },
    storage: {
      capacityBytes: STORAGE_CAPACITY_BYTES,
      usedBytes: storageUsedBytes,
      availableBytes: Math.max(0, STORAGE_CAPACITY_BYTES - storageUsedBytes),
      utilizationPercent: Math.min(100, Math.round(storageUsedBytes / STORAGE_CAPACITY_BYTES * 1000) / 10),
      virtualFileCount: fileCount,
    },
    processes: {
      total: processes.length,
      running: runningProcesses.length,
      stopped: processes.length - runningProcesses.length,
      items: processes,
    },
  };
}
