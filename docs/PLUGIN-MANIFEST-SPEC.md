# Digital Computer OS data-only plugin manifest specification

**Status:** v0.4 draft

This specification defines the JSON format for reviewed, data-only plugins. A manifest is configuration and presentation data. It is never executable code and must not contain a module path, callback, command, URL, secret, or host resource.

## Registry envelope

The runtime registry is a single JSON document:

```json
{
  "schemaVersion": 1,
  "apiVersion": 1,
  "plugins": []
}
```

The root must be an object with exactly these fields:

| Field | Type | Rules |
|---|---|---|
| `schemaVersion` | integer | Must be `1`. |
| `apiVersion` | integer | Must be `1`. |
| `plugins` | array | 0–64 unique manifest records. |

Unknown root fields are rejected. The complete UTF-8 document must be no larger than 32 KB.

## Manifest object

A manifest has exactly these fields:

```json
{
  "id": "disk-inspector",
  "name": "Virtual Disk Inspector",
  "version": "1.0.0",
  "apiVersion": 1,
  "description": "Shows bounded metadata about the virtual workspace.",
  "publisher": "Digital Computer OS contributors",
  "capabilities": ["snapshot:summary", "virtual-files:list"],
  "cards": [
    {
      "id": "summary",
      "title": "Virtual disk",
      "body": "The workspace contains {{fileCount}} virtual files.",
      "fields": ["fileCount", "storageUsed"]
    }
  ],
  "suggestions": []
}
```

| Field | Type | Rules |
|---|---|---|
| `id` | string | Lowercase kebab-case, 1–64 characters, unique. |
| `name` | string | 1–120 characters, display text only. |
| `version` | string | Strict three-part numeric semver such as `1.0.0`; prerelease/build labels are not supported in v0.4. |
| `apiVersion` | integer | Must be `1`. |
| `description` | string | 1–2,000 characters; no control characters. |
| `publisher` | string | 1–120 characters; informational only. |
| `capabilities` | array of strings | 0–32 values from the kernel allowlist. |
| `cards` | array | 0–16 display cards. |
| `suggestions` | array | 0–16 declarative intent suggestions. |

All strings are UTF-8 text. Reject control characters, including newlines in IDs and labels. Normalize neither IDs nor intent values silently; malformed input must fail validation.

## Card object

A card has exactly these fields:

```json
{
  "id": "summary",
  "title": "Virtual disk",
  "body": "The workspace contains {{fileCount}} virtual files.",
  "fields": ["fileCount", "storageUsed"]
}
```

Rules:

- `id`: lowercase kebab-case, unique within the plugin, 1–64 characters.
- `title`: display text, 1–120 characters.
- `body`: display text, 1–2,000 characters. It may contain only approved placeholder names in double braces.
- `fields`: 0–16 names selected from the projection fields granted by the declared capabilities.
- HTML, Markdown links, CSS, event-handler text, URLs, and arbitrary template expressions are not supported.
- The browser must render `title`, `body`, and field values through text nodes or `textContent`, never `innerHTML`.

The v0.4 placeholder allowlist is:

- `mode`
- `status`
- `fileCount`
- `storageUsed`
- `processCount`
- `runningProcessCount`
- `uptimeSeconds`

Unknown placeholders are rejected rather than rendered blank.

## Suggestion object

A suggestion is a typed proposal, not an action:

```json
{
  "id": "start-notes",
  "label": "Open Notes",
  "intent": {
    "type": "process.start",
    "parameters": {
      "processId": "notes"
    }
  },
  "requiresConfirmation": true
}
```

Required fields:

| Field | Type | Rules |
|---|---|---|
| `id` | string | Lowercase kebab-case, unique within the plugin. |
| `label` | string | 1–120 characters. |
| `intent` | object | Must match a kernel-owned typed intent schema. |
| `requiresConfirmation` | boolean | Must be `true` for every v0.4 suggestion. |

The only v0.4 intent schemas are:

```json
{
  "type": "process.start",
  "parameters": { "processId": "notes" }
}
```

```json
{
  "type": "process.stop",
  "parameters": { "processId": "notes" }
}
```

```json
{
  "type": "process.restart",
  "parameters": { "processId": "notes" }
}
```

Intent objects must contain exactly `type` and `parameters`. Parameters must contain exactly `processId`, whose value is a lowercase approved catalog ID. The kernel still checks whether the target is a core process, whether the plugin is enabled, and whether the current capability policy permits the intent. A manifest never grants permission by itself.

## Capability allowlist

The v0.4 vocabulary is:

| Capability | Exposed data or authority |
|---|---|
| `snapshot:summary` | Simulated mode/status, counts, and bounded numeric summary fields. |
| `virtual-files:list` | Virtual paths, file types, byte sizes, and metadata presence; no content. |
| `processes:read` | Approved process IDs, names, kinds, and status. |
| `intent:process-control` | Eligibility to display process-control suggestions; confirmation and kernel validation remain mandatory. |

The following are forbidden and must not be added as aliases: `filesystem`, `host-fs`, `shell`, `terminal`, `network`, `http`, `fetch`, `environment`, `secret`, `token`, `process-exec`, `backup-restore`, and `assistant-tool`.

## Valid minimal manifest

```json
{
  "id": "workspace-summary",
  "name": "Workspace Summary",
  "version": "1.0.0",
  "apiVersion": 1,
  "description": "Displays a small read-only summary of the simulated workspace.",
  "publisher": "Digital Computer OS contributors",
  "capabilities": ["snapshot:summary"],
  "cards": [
    {
      "id": "system",
      "title": "Simulator status",
      "body": "Mode: {{mode}}; status: {{status}}.",
      "fields": ["mode", "status"]
    }
  ],
  "suggestions": []
}
```

## Invalid examples

Do not accept records such as these:

```json
{ "id": "bad", "module": "./plugin.mjs" }
```

```json
{ "id": "bad", "capabilities": ["shell"] }
```

```json
{ "id": "bad", "cards": [{ "body": "<img src=x onerror=alert(1)>" }] }
```

```json
{ "id": "bad", "suggestions": [{ "intent": { "type": "custom.command", "parameters": { "command": "rm -rf /" } } }] }
```

Unknown fields, missing required fields, unsupported intent types, unsupported placeholders, executable-looking content, and malformed values must fail validation.

## Review checklist for developers

Before proposing a manifest:

- Use only the exact schema fields and allowlisted values.
- Keep the plugin read-only unless a reviewed kernel intent is required.
- Include no virtual-file contents, access tokens, environment variables, host paths, request data, or provider credentials.
- Keep cards useful without HTML, links, images, scripts, or custom components.
- Make every suggestion safe to show as a confirmation prompt containing the exact intent and parameters.
- Add malformed-input, unknown-field, oversized-output, denied-capability, and denied-intent tests before requesting registry inclusion.
- Submit the manifest as a normal reviewed repository change; there is no runtime marketplace installation in v0.4.
