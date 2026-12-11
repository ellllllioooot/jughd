# جغد (Jughd) — نظارت وضعیت بدن

Webcam posture monitoring: the browser watches neck/shoulder/slouch/side-lean geometry
against a per-user baseline and warns on sustained deviation. All image
processing stays on the device — only numeric landmark data reaches the
server (see `docs/architecture.md`).

Persian-first (RTL) UI, freemium quota (12 monitored hours/month free), and
cited wellness content.

## Stack

- **web/** — React 19 + Vite, MediaPipe PoseLandmarker in a Web Worker
- **api/** — Express + Prisma 6 + PostgreSQL 16, scrypt cookie sessions
- Docker Compose (dev + prod profiles) with Caddy TLS (webcam needs a secure context)

## Setup (dev)

```sh
docker compose --profile dev up          # db + api (watch) + web (Vite dev)
docker compose exec api-dev npx prisma migrate deploy   # first run only
```

Or without Docker: Node 22 + PostgreSQL 16, then `npm install` in `api/` and
`web/`, copy `.env.example` → `api/.env`, run `npx prisma migrate dev`, and
start both with `npm run dev`.

## Tests

```sh
cd api && npm test    # unit + contract tests (supertest): auth, quota math, privacy
cd web && npm test    # geometry engine, alert state machine, content citations, copy
```

## Deploy (prod)

Production (https://jughd.vanafast.com) runs natively, without Docker: Caddy
serves `web/dist` and proxies `/api/*` to the API on `127.0.0.1:3000`.
`deploy/irnew-setup.sh` is the idempotent setup and deploy script. It never
reloads the server's nftables ruleset. The compose `prod` profile is the older
container setup and is not what runs in production.

```sh
# web-only change: build, then copy dist without the large model files
cd web && npm test && npm run build && cd ..
tar -czf - -C web/dist --exclude=./models --exclude=./mediapipe-wasm . \
  | ssh irnew 'tar -xzf - -C /opt/jughd/web/dist'

# api or full deploy: an archive whose paths start with api/ (and web/dist/ for a
# full deploy; that replaces the served web folder), then run the script
ssh irnew 'cat > /tmp/jughd-deploy.tgz' < jughd-deploy.tgz
ssh irnew 'bash -s' < deploy/irnew-setup.sh
```

The server accepts few new SSH connections a minute: reuse one connection
(`-o ControlMaster=auto -o ControlPersist=20m -o ControlPath=…`). After a
deploy, check that the live `index.html` names the new `assets/index-*.js`.

## Privacy (constitution I)

No image or video ever leaves the browser. The worker reduces camera frames to
33 pose landmarks (x/y/z + confidence numbers), and the API rejects any
landmark payload with non-numeric or binary fields (`api/tests/privacy.test.ts`
enforces this).

## Documentation

- `docs/architecture.md` — components, data flow, citations appendix
- `specs/001-posture-monitoring-mvp/` — spec, plan, contracts, quickstart
- `specs/003-posture-accuracy-breaks/plan.md` — side lean, off-task pause, personal
  sensitivity, session comparison, notifications, movement break; further development
