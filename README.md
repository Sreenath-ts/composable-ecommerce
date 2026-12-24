# Composable Commerce

A micro-frontend e-commerce store with live stock, an admin dashboard and edge analytics. It is a learning and showcase project. Razorpay runs in test mode only.

## What is inside

| Part | Technology | Folder |
| --- | --- | --- |
| Storefront shell | React 18, TypeScript, Webpack Module Federation | `apps/shell` |
| Remotes | Cart, catalog, checkout, admin (each deploys on its own) | `apps/*` |
| API gateway | Express, JWT check, rate limits | `services/gateway` |
| Services | Auth, catalog, cart, inventory, order, analytics, realtime | `services/*` |
| Data | MongoDB (Mongoose), Redis Streams and Pub/Sub | `infra/docker-compose.yml` |
| Live updates | Socket.IO behind Nginx | `services/realtime-service` |
| Edge | Nginx serves the shell and remotes, terminates HTTPS | `infra/nginx` |

The design is described in [learning/ARCHITECTURE.md](learning/ARCHITECTURE.md) (kept out of git).

## Run it locally

Requirements: Node.js 22 or newer, Docker Desktop.

```powershell
npm install
docker compose -f infra/docker-compose.yml up -d   # MongoDB and Redis
copy .env.example .env                              # then fill in local values
npm run dev
```

Tests and checks:

```powershell
npm run typecheck
npm run lint
npm test
```

To run the full production-style stack on your machine, use `infra/docker-compose.local-prod.yml`.

## Configuration

Every setting is an environment variable, read once through the typed config module in `packages/config`. [`.env.example`](.env.example) lists the names with placeholder values. Never commit a real `.env`.

## Deployment

Pushes to `main` build one image per service, tagged with the commit SHA, and push them to GitHub Container Registry. The `production` environment then runs the deploy script on a single AWS EC2 server, behind Nginx with a Let's Encrypt certificate.

- [Deployment runbook](docs/deployment-runbook.md): AWS, GitHub, MongoDB Atlas and DuckDNS setup, and the first deploy.
- [Operations](docs/operations.md): certificate renewal, recovery after a failed release, costs and cleanup.

## Security notes

- Only `RAZORPAY_KEY_ID` reaches the browser. Secrets stay in server env files and GitHub environment secrets.
- The production deploy uses a short-lived SSH rule that the workflow opens and closes for each run.
- Payment webhooks are checked with Razorpay's signature before any state changes.
