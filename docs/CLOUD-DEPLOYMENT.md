# Cloud deployment and persistent runtime

## What this deployment provides

The cloud runtime runs the Node.js application as a long-lived web service. It serves the existing desktop and Master Control Center, exposes the authenticated simulator APIs, and stores the virtual workspace and verified snapshots on a persistent data volume. The app remains a **simulated computer**: its terminal is an allowlist of simulator commands, its CPU/RAM/process model is simulated, and it does not provide a host shell or arbitrary server filesystem access.

GitHub is the source-code and release platform; it is not the running computer. A cloud provider must run the container. Android Termux remains a separate local node and is not an always-on host.

## Render Blueprint

The repository includes `render.yaml` for a single-instance Render Docker web service:

- Docker image built from the repository's `Dockerfile`.
- `/api/health` health check.
- Generated `DCOS_ACCESS_TOKEN` secret.
- Persistent 1 GB disk mounted at `/var/data`.
- `DCOS_DATA_DIR=/var/data` so virtual workspace state and snapshots survive container replacement.
- Automatic deployment disabled; deploy manually after reviewing the branch and changes.

**Cost:** the Starter web service and persistent disk are paid Render resources. Check current pricing in Render before creating the service. This repository change does not create a Render account, deploy the service, or authorize charges.

To deploy after the desired release branch is merged into the intended deployment branch:

1. In Render, choose **New → Blueprint** and connect this GitHub repository.
2. Review the service name, Starter plan, generated secret, and persistent disk before applying.
3. Create the service only if you approve the ongoing charges.
4. Wait for the `/api/health` check to pass.
5. In the Render service environment, retrieve the generated `DCOS_ACCESS_TOKEN` privately. Open the deployed HTTPS URL and enter that token in the unlock screen. Never paste it into GitHub files, issues, logs, or chat.

The service is intentionally configured for one instance because the current state store is a local filesystem store, not a shared database. Do not scale horizontally or remove the persistent disk. Back up the workspace using the authenticated backup export and retain an independent copy.

## Self-hosted Docker Compose

Requirements: Docker Engine and the Compose plugin on a server you control. The compose file binds to `127.0.0.1:3000` on the host so it is not directly exposed to the public internet.

```sh
cp .env.example .env
node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"
```

Put the generated value into `.env` as `DCOS_ACCESS_TOKEN`. Do not use the placeholder. Then:

```sh
docker compose up -d --build
docker compose ps
docker compose logs --tail=80 digital-computer-os
curl -fsS http://127.0.0.1:3000/api/health
```

The named Docker volume `dcos-data` stores the virtual workspace and snapshot history. Back it up before changing the deployment or removing volumes. `docker compose down` preserves the named volume; `docker compose down -v` deletes it and must not be used unless you intend to erase the cloud workspace.

For public access, put the service behind a maintained HTTPS reverse proxy or cloud platform TLS termination, restrict administrative access, and keep the container port private. Do not publish port 3000 directly to the internet. The browser token is a master key to the virtual workspace and simulator APIs.

## Runtime configuration

| Variable | Purpose |
| --- | --- |
| `NODE_ENV=production` | Enables production startup checks |
| `DCOS_ACCESS_TOKEN` | Secret of at least 32 bytes; required in production unless a private token file already exists on the persistent data volume |
| `DCOS_DATA_DIR` | Absolute path for virtual state, token file, and snapshots |
| `HOST=0.0.0.0` | Bind inside the container; keep the host/container port behind HTTPS |
| `PORT` | Port supplied by the container or hosting platform |

The server now refuses production startup if no provisioned token exists and does not silently create a predictable first-run cloud credential. Local Termux mode still creates a private random token under `data/access-token` when one is missing.

## Health and persistence verification

The public `GET /api/health` endpoint is intentionally unauthenticated for platform health checks and returns service/version/capability metadata only. All workspace and simulator API routes remain session-authenticated. Login is rate-limited per running instance.

The automated test `test/cloud-runtime.test.mjs` starts the server in production mode, confirms startup is refused without a secret, confirms protected API requests return 401, writes a virtual file, restarts the server against the same data directory, and verifies the file remains available after a fresh login.

Run the full validation gate:

```sh
npm ci
npm run check:all
```

Cloud persistence depends on the provider retaining and reattaching the configured disk. A persistent disk is not a substitute for independent backups.
