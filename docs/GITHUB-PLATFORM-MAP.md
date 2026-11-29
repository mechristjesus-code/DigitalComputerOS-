# GitHub platform integration map

This document separates repository files and workflows from GitHub account/repository settings. A workflow file can configure automation, but it cannot enable every GitHub product or grant a subscription.

## Repository features observed

Checked against repository metadata and the file tree on 2026-11-29.

| GitHub capability | Observed state | What this repository provides |
|---|---|---|
| GitHub Actions | Workflows present and running | CI matrix, integration tests, CodeQL, dependency review, release packaging, Copilot setup |
| Dependabot version updates | Configuration present | Weekly npm and Actions checks; monthly Docker checks |
| Dependabot security updates | Not verified | Must be checked in repository Settings |
| CodeQL | Workflow present; check passed on v0.5 merge | Scheduled and push/PR JavaScript analysis |
| Secret scanning / push protection | Not verified | Must be checked in repository Settings and may depend on plan |
| Issues | Enabled | Bug and feature forms plus contact links |
| Pull requests | Enabled | PR template, CODEOWNERS, path labeler, review guidance |
| Projects | Repository feature enabled | No project board automation is configured by this code change |
| Wiki | Repository feature enabled | Available as a GitHub feature; no wiki content is maintained here |
| Discussions | Disabled in repository metadata | Requires repository owner to enable in Settings; categories then need configuring |
| GitHub Pages | Disabled in repository metadata | Not enabled: this is a server-backed local-first app, not a static Pages deployment |
| Releases | Release workflow present | Validated version tags produce a source archive, SHA-256 checksum, generated notes, and release asset |
| Codespaces / Dev Containers | Dev container present | Node 22 editor environment and local port forwarding; availability depends on account quota/plan |
| Copilot coding agent | Instructions and setup workflow present | Agent guidance and environment preparation; actual Copilot access depends on account entitlement |
| GitHub Packages | Not configured | No package registry is required for the current zero-runtime-dependency app |
| GitHub App / webhooks | Not configured | No external app installation or webhook secrets are assumed |

## Automation added in this integration pass

- CI runs on Node.js 22, 24, and 26.
- CI installs from the lockfile, runs syntax checks, regression/integration tests, and a disposable fixture backup.
- A supply-chain job runs npm audit and uploads an SPDX SBOM artifact.
- Release tags must match package.json exactly (for example, package version 0.6.0 requires tag v0.6.0).
- A validated release includes a Git archive of tracked source and a SHA-256 checksum file. Git archive does not include ignored phone data, access tokens, or local backups.
- Issue contact links point reporters to the repository security policy and project documentation; private vulnerability reporting availability is controlled separately in repository settings.

All third-party Actions remain pinned to full commit SHAs. Workflow permissions are read-only by default; only the release publishing job receives contents: write. No workflow reads data/, prints credentials, uploads live device state, or automatically merges Dependabot/Copilot pull requests.

## Owner activation checklist

These items require the repository owner in GitHub's web interface; adding YAML files cannot turn them on:

1. Discussions: Settings → General → Features → enable Discussions. Then create categories such as Announcements, Q&A, Ideas, and General.
2. Pages: Keep disabled unless a separate static documentation site is deliberately designed. Do not publish the local-first dashboard or its API as Pages.
3. Dependabot security updates: Settings → Security → Code security and analysis → enable Dependabot alerts/security updates if available.
4. Secret scanning and push protection: Enable if available on the repository's plan. Never treat scanning as a substitute for keeping credentials out of commits.
5. Branch protection / rulesets: Protect main, require pull requests, require the CI matrix and CodeQL checks after their names appear, and block force pushes/deletion. Review the policy before enabling because an incorrect required-check name can block all merges.
6. Auto-merge: Leave off until required checks and review policy are established. This project intentionally keeps human approval for changes.
7. Projects: Create a project board only if the owner wants a separate planning board; the repository's Projects feature is currently enabled.
8. Codespaces / Copilot: Confirm account plan/quota and enable only the services the owner actually uses.

## What "all GitHub tools" means here

GitHub has many plan-dependent products and integrations. It is not safe or technically meaningful to turn on every product automatically. This repository integrates the features relevant to source control, code review, tests, security, dependency updates, release delivery, issue intake, and cloud development. Pages, Discussions, security toggles, branch rules, billing/entitlements, external GitHub Apps, webhooks, and organization policies remain separate owner-controlled settings.
