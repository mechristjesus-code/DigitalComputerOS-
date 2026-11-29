// Read-only architecture metadata. Available means implemented in the simulator, not physical hardware.
export const ARCHITECTURE_SCHEMA_VERSION = 1;
export const ARCHITECTURE_RELEASE = '0.9.0';
const LAYERS = [
  { id: 'computer', name: 'Computer', description: 'Simulated computer resource and process model.', components: [
    { id: 'cpu', name: 'CPU model', status: 'available', implementation: 'Simulated CPU utilization from approved simulator processes; not physical device telemetry.' },
    { id: 'memory', name: 'Memory model', status: 'available', implementation: 'Simulated memory accounting; does not report Android or host RAM usage.' },
    { id: 'resource-model', name: 'Resource accounting', status: 'available', implementation: 'Read-only simulated CPU, memory, virtual storage, and per-process allocation projection; not host telemetry.' },
    { id: 'processes', name: 'Process manager', status: 'available', implementation: 'Allowlisted simulator process catalog with start, stop, and restart controls.' },
    { id: 'scheduler', name: 'Core scheduler', status: 'available', implementation: 'Serialized in-process state queue; not an operating-system scheduler.' }
  ] },
  { id: 'operating-system', name: 'Operating System', description: 'Application-level OS concepts bounded to the local simulator.', components: [
    { id: 'kernel', name: 'Simulator kernel', status: 'available', implementation: 'Core-owned validation and state operations; no privileged Android kernel access.' },
    { id: 'users', name: 'User accounts', status: 'planned', implementation: 'Multi-user account management is not implemented; current unlock uses one local device token.' },
    { id: 'permissions', name: 'Permissions', status: 'available', implementation: 'Authenticated API sessions and allowlisted actions; no general-purpose role or Android permission manager.' },
    { id: 'system', name: 'System services', status: 'available', implementation: 'Local Node.js HTTP service and simulator status endpoints.' },
    { id: 'service-registry', name: 'Service registry', status: 'available', implementation: 'Validated read-only service catalog with dependency graph and authenticated API; not a host daemon manager.' }
  ] },
  { id: 'virtual-machine', name: 'Virtual Machine', description: 'Virtualized concepts represented inside the application.', components: [
    { id: 'vm-engine', name: 'VM engine', status: 'available', implementation: 'Application-level simulated computer state; not a hypervisor or guest OS runtime.' },
    { id: 'virtual-disk', name: 'Virtual disk', status: 'available', implementation: 'Bounded virtual text-file workspace stored in the app data directory.' },
    { id: 'virtual-network', name: 'Virtual network', status: 'available', implementation: 'Loopback-only HTTP service and simulated network status; no virtual NIC or packet router.' }
  ] },
  { id: 'server', name: 'Server', description: 'Local application server and API surface.', components: [
    { id: 'web-server', name: 'Web server', status: 'available', implementation: 'Node.js HTTP server serving the local dashboard.' },
    { id: 'api', name: 'Authenticated API', status: 'available', implementation: 'Health, state, files, process, backup, plugin, simulator diagnostics, opt-in host diagnostics, verified snapshot history and restore, architecture, service registry, and resource model routes.' },
    { id: 'host-diagnostics', name: 'Opt-in host diagnostics', status: 'available', implementation: 'Authenticated on-demand Node host platform, architecture, runtime version, logical core count, memory, and uptime projection; excludes identifiers and process details.' },
    { id: 'database', name: 'Database service', status: 'planned', implementation: 'Current state persistence is a local JSON file; no database engine is installed.' },
    { id: 'remote-access', name: 'Remote access gateway', status: 'planned', implementation: 'Remote access is intentionally not enabled; default binding is 127.0.0.1.' }
  ] },
  { id: 'desktop', name: 'Desktop', description: 'Phone-friendly browser desktop and built-in tools.', components: [
    { id: 'interface', name: 'Desktop interface', status: 'available', implementation: 'Responsive browser dashboard served from public/.' },
    { id: 'terminal', name: 'Safe terminal', status: 'available', implementation: 'Allowlisted simulator commands only; never invokes a host shell.' },
    { id: 'apps', name: 'App catalog', status: 'available', implementation: 'Approved simulator applications and process controls.' }
  ] },
  { id: 'storage', name: 'Storage', description: 'Workspace files and portable simulator backups.', components: [
    { id: 'files', name: 'Virtual files', status: 'available', implementation: 'Text-only virtual files with path confinement, size limits, metadata, and protected baseline file.' },
    { id: 'backups', name: 'Backup and restore', status: 'available', implementation: 'Versioned JSON export, validation, preview, and explicitly confirmed restore.' },
    { id: 'snapshots', name: 'Verified virtual snapshots', status: 'available', implementation: 'Authenticated local snapshot history, SHA-256 integrity checks, bounded retention, non-mutating restore preview, and explicitly confirmed restore with a pre-restore safety point.' }
  ] },
  { id: 'ai', name: 'AI', description: 'Constrained assistant and future model/agent extension points.', components: [
    { id: 'agents', name: 'AI agents', status: 'planned', implementation: 'No autonomous tool-using agents or action loops are enabled.' },
    { id: 'models', name: 'Model runtime', status: 'planned', implementation: 'No local GGUF or embedded model runtime ships in this repository.' },
    { id: 'assistant', name: 'Read-only assistant', status: 'available', implementation: 'Optional server-configured status explainer; no tools, shell, filesystem, or state mutation capability.' }
  ] }
];
export function getSystemArchitecture() {
  const layers = LAYERS.map((layer) => ({ ...layer, components: layer.components.map((component) => ({ ...component })) }));
  const components = layers.flatMap((layer) => layer.components);
  return { schemaVersion: ARCHITECTURE_SCHEMA_VERSION, release: ARCHITECTURE_RELEASE, mode: 'simulated', generatedBy: 'Digital Computer OS', summary: { layerCount: layers.length, componentCount: components.length, availableCount: components.filter((item) => item.status === 'available').length, plannedCount: components.filter((item) => item.status === 'planned').length }, layers };
}
