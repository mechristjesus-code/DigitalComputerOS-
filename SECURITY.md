# Security policy

## Reporting a vulnerability

Please do not open a public issue for a vulnerability. Use GitHub's private vulnerability reporting feature for this repository if it is available, or contact the repository owner through the GitHub profile at [@mechristjesus-code](https://github.com/mechristjesus-code).

Include a minimal reproduction, affected commit or version, impact, and a suggested mitigation. Redact device tokens, session tokens, workspace backups, logs containing private content, and personal data.

## Scope and safety model

Digital Computer OS is a local-first simulator. The server should not execute arbitrary host commands, expose unrestricted Android files, accept browser-side API keys, or treat simulated telemetry as physical hardware. Reports involving authentication, virtual-path confinement, request limits, backup validation, plugin isolation, or accidental secret exposure are especially useful.

Do not commit `data/access-token`, `data/system.json`, runtime logs, PID files, or local backups. GitHub Actions artifacts are disposable test fixtures only and must never contain a live device state.
