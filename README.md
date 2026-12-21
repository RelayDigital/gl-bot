# GL Bot — GeeLark automation dashboard

Next.js dashboard for GeeLark cloud-phone automation, with a local MCP setup for
Claude Code / Codex in `docs/GEELARK_MCP_SETUP.md`.

> **Security notice (updated 2026-12-21):** an earlier commit on `main`
> (`a50c51e` and history before PR #2) contains a DigitalOcean Spaces access
> key and secret in `src/lib/storage/spaces.ts`. PR #2 removed them from the
> working tree, but git history and any forks/clones still contain them.
> **Rotate that key pair now**; treat it as compromised until rotated. The
> current code reads credentials only from environment variables. Do not paste
> real credentials into issues, logs, or chat.
>
> The live deployment at `https://gl.relaydigital.agency/` is gated by
> Cloudflare Access (service token for agents/curl; unauthenticated
> `/api/health` only). `POST /api/uploads/cleanup` additionally requires
> `GLBOT_CLEANUP_TOKEN`. See [docs/AUTH.md](docs/AUTH.md).

## Status

The repo was last developed in February 2026; the GeeLark OpenAPI has moved
since. The 2026-12-20 contract pass in this branch fixes the issues that would
break live calls:

- every GeeLark request now sends a v4 UUID `traceId` header (required by the
  API; missing it returns `40002`);
- `/open/v1/app/list` now reads `data.items` (and pagination), not `data.apps`;
- multi-phone app installs now loop over single-env calls instead of sending an
  invalid `{envIds, appVersionId}` payload to `/open/v1/app/install`;
- Reddit warmup now sends the required `duration` in minutes (defaults to 10;
  valid range 1–9999);
- Spaces credentials moved from source to environment variables, `.env` is
  ignored, and `.env.example` documents the required names;
- `GEELARK_TOKEN` is accepted as the primary server-side token name, with
  `GEELARK_API_TOKEN` kept as a legacy fallback.

**Still blocked on live access:** no GeeLark API plan/token yet, so real
`phone/list`, group/app IDs, MCP auth and tunnel checks were not run. The app's
UI routes still expect a bearer token in the `Authorization` header from the
dashboard; a server-side `GEELARK_TOKEN` alone does not make the UI work until
the route auth is unified. The existing `next lint` script is also stale for
Next 16; run `npx tsc --noEmit` / `npm run build` after `npm ci` on a machine
with the full dependency cache.

## Setup

```bash
cp .env.example .env
# fill GEELARK_TOKEN and DIGITALOCEAN_SPACES_* locally; never commit .env
npm ci
npm run dev
```

Open http://localhost:3000, enter the GeeLark API token in the dashboard
configuration panel, and use read-only phone/group listings before any phone
start or publish action.

### GeeLark MCP

The official `geelark-cli` MCP setup and remote routing notes live in
`docs/GEELARK_MCP_SETUP.md` and `docs/GEELARK_REMOTE_ROUTING.md` (open PR #1).
Those are separate from this dashboard's in-app API routes; verify the MCP
session on an authenticated host before relying on it.

## GeeLark API notes

- All requests are `POST` JSON with `Authorization: Bearer <token>` and
  `traceId` (v4 UUID). Official docs: https://github.com/GeeLark/geelark-openapi
- Current contracts used by the fixes:
  - `POST /open/v1/app/list` → `data.items` + `total`/`page`/`pageSize`
  - `POST /open/v1/app/install` → one `envId` + `appVersionId` per call
  - `POST /open/v1/app/operation/batch` → group-based batch (action 4)
  - `POST /open/v1/rpa/task/redditWarmup` → `duration` required (1–9999 min)
- Bundled docs under `README/` are an older snapshot; prefer the official repo
  for new fields.

## Safety / operations

- The dashboard can start/stop paid cloud phones, install/start apps and launch
  automation. Keep starts and writes behind operator approval; first call must
  be read-only.
- Never commit `.env`, tokens, cookies, or proxy credentials. A Vercel project
  named `gl-bot` exists, but its linked repository is reported as
  `relaydigitalyyc-coder/nova-automation` (not this repo); do not retarget it
  without operator confirmation.
