# AI Companion + XUI Architecture

## First implementation slice

This branch adds a standalone responsive avatar companion page at `/companion.html`. It reuses the existing authenticated `POST /api/assistant` endpoint. The existing server-side provider configuration remains authoritative; the browser never receives provider API keys.

### Experience

- Humanoid-style animated SVG avatar and companion presence
- Side-by-side conversation and tools panel
- Text chat
- Optional browser speech input where SpeechRecognition is supported
- Optional spoken replies through SpeechSynthesis
- Responsive phone and desktop layouts
- Reuses the main app's sessionStorage device session

## Architecture roadmap

1. **Companion UI:** avatar, text chat, optional speech input/output (this branch).
2. **Context gateway:** server-side, allowlisted read-only context such as system summary, architecture and service health. Do not send file contents by default.
3. **Agent planner:** convert user goals into a visible plan with typed, bounded proposed actions. No free-form shell execution.
4. **Approval broker:** display exact action, target, impact and rollback plan; require a fresh owner confirmation for each consequential action.
5. **Tool adapters:** narrow modules for virtual workspace operations, snapshots, diagnostics and GitHub workflows. Enforce per-tool schemas and permissions.
6. **Automation scheduler:** opt-in scheduled checks with logs, pause/stop controls and bounded retries.
7. **XUI workspace:** dockable panels for avatar, agent activity, project tree, terminal simulator, approvals and audit trail.

## Security boundaries

- Provider credentials stay in server environment variables.
- Existing device-session authentication is required.
- No browser-side provider keys.
- No arbitrary shell, eval, remote code, or unrestricted filesystem tools.
- Voice recognition and synthesis are browser capabilities and vary by Android browser.
- Speech input is opt-in and should be treated as user-provided text.
- Do not claim autonomous work unless a specific connected tool actually performed it.
- Existing assistant endpoint is informational; it does not grant action capabilities.

## Termux

From the repository root:

```bash
git fetch origin
git switch --track origin/feat/ai-companion-xui
node --check public/companion.js
npm test
npm start
```

Open `http://127.0.0.1:3000/companion.html`. Unlock the main app first so its session token exists in the same browser session. Configure the existing server-side assistant provider settings to enable responses.
