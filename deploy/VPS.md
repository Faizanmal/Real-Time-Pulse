# Deployment: Netlify frontend + backend on the shared VM

- Frontend (Next.js): Netlify at `pulse.faizanmalik.me`.
- Backend: `compose.yaml` on the VM that already runs the `mycrm` stack. It starts
  Postgres 16, Redis 7, a one-shot migration, the API (`pulse-api`), and a daily backup.
- HTTPS: the existing `mycrm-caddy-1` owns ports 80 and 443. This stack opens no host
  ports. It joins Caddy's Docker network and Caddy proxies `pulse-api.faizanmalik.me` to it.

This stack does not touch the `mycrm` containers, volumes, or database. Compose project
names differ (`real-time-pulse` vs `mycrm`), so containers and volumes are separate.
Service names are `pulse-api`, `postgres`, `redis`. Only `pulse-api` joins the shared
network, so it cannot collide with mycrm's `backend` or `redis` DNS names.

## 1. DNS

- `pulse-api` A record -> the VM public IPv4 (same IP as the CRM).
- `pulse` CNAME -> your Netlify site (Netlify shows the exact target).

## 2. Prepare the VM (once)

Check capacity first. A second Postgres and Redis need RAM and disk:

```sh
free -h && df -h /
```

Find Caddy's network and Caddyfile:

```sh
docker inspect mycrm-caddy-1 --format '{{json .NetworkSettings.Networks}}'
docker inspect mycrm-caddy-1 --format '{{json .Mounts}}'
```

Clone the repo (this path becomes the `VPS_APP_DIR` secret):

```sh
git clone <repo-url> ~/real-time-pulse && cd ~/real-time-pulse
cp .env.example .env && chmod 600 .env
```

Edit `.env`:
- `PROXY_NETWORK` = the network name from the first command (`mycrm_mycrm_net` on this VM).
- Generate separate values with `openssl rand -hex 32` for `POSTGRES_PASSWORD`,
  `REDIS_PASSWORD`, `JWT_SECRET`, `ENCRYPTION_KEY`, `ONBOARDING_FUNNEL_HMAC_KEY`.
  Back up `ENCRYPTION_KEY`; stored integration credentials are unreadable without it.
- Keep `APP_DOMAIN=pulse.faizanmalik.me` and `API_DOMAIN=pulse-api.faizanmalik.me`.

## 3. Start the backend

```sh
docker compose up -d --build
docker compose ps
```

## 4. Route Caddy to it

Back up the CRM's Caddyfile, append the contents of `deploy/Caddyfile.snippet` to it,
then validate and reload without restarting Caddy:

```sh
cp /opt/mycrm/Caddyfile.vm /opt/mycrm/Caddyfile.vm.bak
docker exec mycrm-caddy-1 caddy validate --config /etc/caddy/Caddyfile
docker exec mycrm-caddy-1 caddy reload --config /etc/caddy/Caddyfile
```

If the reload does not see the edit (single-file bind mounts can go stale after an
editor replaces the file), restart Caddy from the mycrm project. That briefly
interrupts the CRM.

Caddy requests the certificate once the DNS record resolves to the VM.

## 5. Netlify

1. Import the repo. `netlify.toml` sets the base directory to `frontend`.
2. Set env vars (inlined at build time), then redeploy:
   - `NEXT_PUBLIC_API_URL=https://pulse-api.faizanmalik.me`
   - `NEXT_PUBLIC_WS_URL=https://pulse-api.faizanmalik.me`
   - `NEXT_PUBLIC_APP_URL=https://pulse.faizanmalik.me`
3. Add `pulse.faizanmalik.me` as the custom domain. Do not use `*.netlify.app`: session
   cookies are `SameSite=Lax`, so app and API must share `faizanmalik.me`.
4. Backend CORS, WebSocket origins, and OAuth redirects follow `FRONTEND_URL`, which
   `compose.yaml` builds from `APP_DOMAIN`. Netlify deploy previews cannot call the API
   unless you add their origins to it.

## 6. Verify

```sh
curl -fsS https://pulse-api.faizanmalik.me/api/v1/health/ready
docker compose logs --tail=100 migrate pulse-api
```

Then open `https://pulse.faizanmalik.me` and test sign-up, sign-in, and realtime updates.
OAuth callbacks:
- Google: `https://pulse-api.faizanmalik.me/api/v1/auth/google/callback`
- GitHub: `https://pulse-api.faizanmalik.me/api/v1/auth/github/callback`

## Automated deploys

A push to `main` runs `.github/workflows/ci-cd.yml`. After tests pass, `deploy-vps` SSHes
to the VM, saves the current commit to `.previous-sha`, checks out the new commit, and runs
`docker compose up -d --build`. It polls the health endpoint and redeploys the previous
commit on failure. Required: secrets `VPS_HOST`, `VPS_USER`, `VPS_SSH_KEY`, `VPS_APP_DIR`,
`SLACK_WEBHOOK` (delete the Slack step if unused) and repository variable `API_DOMAIN`.
The SSH user must be able to run `docker`. Rollback does not undo migrations, so keep each
migration compatible with the previous release.

## Backups and operations

The `backup` service dumps Postgres at startup and daily, keeping 14 days in the
`real-time-pulse_postgres_backups` volume on the same disk. Copy dumps off the VM and test
a restore before storing real customer data.

Stop only this stack with `docker compose down` from the repo directory. Never add `-v`
unless you intend to delete its data. Never run these commands in the `mycrm` directory.
