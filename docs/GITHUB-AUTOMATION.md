# GitHub and bot automation

This repository now includes a conservative GitHub developer-workflow baseline:

- `.devcontainer/devcontainer.json` creates a Node.js 22 Codespace, forwards the local dashboard port, hides runtime files, and installs Copilot extensions.
- `.github/copilot-instructions.md` gives Copilot and code-review agents the architecture, validation commands, and simulator safety boundaries.
- `.github/workflows/copilot-setup-steps.yml` validates the same setup Copilot cloud agent can use.
- `.github/workflows/ci.yml` remains the required test and fixture workflow.
- `.github/workflows/security.yml` runs CodeQL for JavaScript and dependency review on pull requests.
- `.github/dependabot.yml` checks npm, Docker, and GitHub Actions dependencies on a bounded weekly/monthly schedule.
- Issue forms, a pull-request template, `CODEOWNERS`, and `SECURITY.md` make intake safer and more consistent.
- `.github/workflows/labeler.yml` applies path labels only; it cannot merge pull requests or access runtime state.
- `.github/workflows/release.yml` validates a version tag and creates generated release notes. It publishes no simulator data.

## Deliberately not enabled

There is no automatic merge bot, no workflow that reads `data/`, no workflow that pushes device state, no self-hosted Copilot runner, no arbitrary shell endpoint, and no plugin execution. Dependabot and Copilot changes still require human review. Branch protection should be enabled in repository settings after confirming the desired required checks and reviewer policy; it is intentionally not changed by a code commit.

## Operator checklist

1. In repository settings, enable Dependabot security updates if desired; secret scanning and push protection are already enabled.
2. Add required status checks for `Simulator CI and fixture backup` and `Security analysis / CodeQL` after the first run creates those checks.
3. Review the public repository's Actions permissions and keep the default `GITHUB_TOKEN` read-only unless a named job needs a narrower write permission.
4. Create releases by pushing a reviewed `v0.4.0`-style tag. The release workflow validates tests first and creates notes only after validation succeeds.
