# Plugins and AI modules for the simulated kernel

## Current extension boundary

The current release does not dynamically load JavaScript plugins. Treat `lib/computer-core.mjs` as the authority for validated simulator state transitions; adding an unreviewed file under `plugins/` does not activate it. The v0.4 runtime registry is JSON-only and explicitly loaded from `plugins/registry.json`. There is no real kernel, process isolation boundary or secure JavaScript sandbox in this project. A future plugin that runs in the Node process could potentially do anything the process account can do, so do not add a code loader without a separate architecture review.

## Suggested plugin contract

The following is a historical conceptual contract for a future reviewed code extension; it is not loaded by v0.4:

```js
export const manifest = {
  id: 'disk-inspector',
  name: 'Virtual Disk Inspector',
  version: '1.0.0',
  apiVersion: 1,
  capabilities: ['read:virtual-files'],
};

export function getPanel(snapshot) {
  // Return a small serializable view model. Do not return HTML.
  return {
    title: 'Virtual disk',
    files: snapshot.system.fileCount,
    mode: snapshot.system.mode,
  };
}
```

Keep plugin IDs lowercase kebab-case; pin a plugin API version; declare the minimum capabilities; do not accept ambient filesystem paths, shell commands, arbitrary URLs, secrets or raw request objects. A future loader should maintain an explicit allowlist, schema-validate manifests and inputs, execute plugin hooks with timeouts and bounded outputs, and route all state changes through a small core-owned command registry. Render strings with HTML escaping or DOM `textContent`; never inject plugin-returned HTML. Deny capabilities by default.

A state-changing plugin should return an intent, not perform the action itself:

```js
return { type: 'process.start', processId: 'notes' };
```

The kernel must validate that intent against a predefined schema and authorization policy before calling the existing process catalog. Unknown intent types are rejected. Avoid `eval`, `new Function`, shell execution, dynamic remote imports and loading plugin code from Git branches at runtime.

## AI agent module contract

An AI module should be an explainer/planner, not a kernel administrator. Suggested output schema:

```json
{
  "summary": "The simulator has two active virtual processes.",
  "proposedAction": null,
  "requiresConfirmation": false
}
```

Provide only the minimum, sanitized simulator snapshot needed for a question. Never include access tokens, environment variables, virtual file contents or request headers. Do not expose shell, filesystem, process-manager, network or secret tools to the model. If later adding a proposed action, require a strict schema, map it to the core allowlist, show the exact proposal to the user, and require explicit confirmation before execution. Validate all model output as untrusted text/data, limit request/response size, rate-limit the endpoint, and keep credentials server-side. The existing optional AI route is status-only and cannot call tools or mutate simulator state.

## Developer workflow

1. Add a reviewed module and test it without enabling a loader.
2. Add unit tests for manifest validation, malformed output, oversized output, denied capabilities and any intent schema.
3. Add an explicit registry entry only after those checks exist; do not scan and auto-import the whole directory.
4. Document data access and state-transition capabilities before release.
