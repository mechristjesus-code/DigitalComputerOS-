# GitHub and bot automation

This repository has a conservative GitHub developer-workflow baseline:

- .devcontainer/devcontainer.json creates a Node.js 22 Codespace, forwards the local dashboard port, hides runtime files, and installs Copilot extensions.
- .github/copilot-instructions.md gives Copilot and code-review agents the architecture, validation commands, and simulator safety boundaries.
- .github/workflows/copilot-setup-steps.yml validates the same setup Copilot cloud agent can use.
- .github/workflows/ci.yml runs regression and integration tests on Node.js 22, 24, and 26, creates a disposable fixture backup, audits dependencies, and publishes an SPDX SBOM artifact.
- .github/workflows/security.yml runs CodeQL for JavaScript and dependency review on pull requests.
- .github/dependabot.yml checks npm, Docker, and GitHub Actions dependencies on a bounded weekly/monthly schedule.
- Issue forms, contact links, a pull-request template, CODEOWNERS, and SECURITY.md make intake safer and more consistent.
- .github/workflows/labeler.yml applies path labels only; it cannot merge pull requests or access runtime state.
- .github/workflows/release.yml validates the version tag, packages tracked source, generates a SHA-256 checksum, and creates generated release notes with downloadable assets.
- docs/GITHUB-PLATFORM-MAP.md records observed platform settings, integration coverage, and owner-only activation steps.

## Security boundaries

There is no automatic merge bot, no workflow that reads data/, no workflow that pushes device state, no self-hosted Copilot runner, no arbitrary shell endpoint, and no plugin execution. Dependabot and Copilot changes still require human review. Branch protection and required checks should be configured in repository settings after confirming the exact check names; they are intentionally not changed by a code commit.

## Owner activation checklist

See GitHub platform integration map for settings that require the repository owner, including Discussions, Dependabot security updates, secret scanning, push protection, branch rules, Pages, Projects, Codespaces, and Copilot entitlement checks. Pages is deliberately not configured for the local-first server app because it depends on a Node server and authenticated API.
