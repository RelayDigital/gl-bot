# Deployment auth & hardening — gl.relaydigital.agency

Live deployment: **https://gl.relaydigital.agency/** (host `next start` on
`127.0.0.1:3010` behind a dedicated Cloudflare Tunnel named `gl-bot`).

The app itself is a single-tenant console with no built-in user accounts. The
access gate is therefore enforced at the Cloudflare edge with **Cloudflare
Access** (Zero Trust), plus a small app-level gate on the one destructive
endpoint that did not require a caller token.

## Cloudflare Access (edge gate)

- Application: **GL Bot Console** (self-hosted, domain `gl.relaydigital.agency`),
  in Cloudflare account `duro-dp02`, team domain
  `muddy-fog-c444.cloudflareaccess.com`.
- Identity provider: Cloudflare account login ("Sign in with Cloudflare").
  Only members of the Cloudflare account can authenticate.
- Policies:
  1. **Allow — operators**: emails `erhazeariel@gmail.com`,
     `duro.dp02@gmail.com`, plus the `relaydigital.agency` email domain.
     Interactive browsers authenticate with their Cloudflare account; Access
     sets the `CF_Authorization` cookie for a 24 h session.
  2. **Service Auth — agents/curl** (`non_identity`): a dedicated Access
     service token, *GL-Bot-Ops-Service-20261221*. Machine callers send
     `CF-Access-Client-Id` and `CF-Access-Client-Secret` headers.
- **Public path override:** `/api/health` is exempt from Access so external
  monitors can check liveness without credentials. It returns only
  `{"ok":true,"service":"gl-bot"}`. No other path is public; the UI, all
  `/api/*` routes and the SSE stream `/api/events` require Access.
- Requests without a valid Access session or service token receive a `302` to
  the Access login page (browsers) — the origin is never reached.
- The service token's client id/secret are **not** in this repo. On the
  deployment host they are stored `0600` in
  `/root/state/glbot-fix-20261221/gl-bot-access.env`. Never commit, paste into
  issues, or echo them in logs.

### Calling the API as an agent / curl

```bash
# service-token credentials (0600 on the deployment host)
set -a; . /root/state/glbot-fix-20261221/gl-bot-access.env; set +a

# UI (authenticated) — expect 200 and <title>GL Bot</title>
curl -sS -o /dev/null -w '%{http_code}\n' \
  -H "CF-Access-Client-Id: $CF_ACCESS_CLIENT_ID" \
  -H "CF-Access-Client-Secret: $CF_ACCESS_CLIENT_SECRET" \
  https://gl.relaydigital.agency/

# GeeLark read — expect 200; the GeeLark bearer token is separate from Access
curl -sS \
  -H "CF-Access-Client-Id: $CF_ACCESS_CLIENT_ID" \
  -H "CF-Access-Client-Secret: $CF_ACCESS_CLIENT_SECRET" \
  -H "Authorization: Bearer $GEELARK_TOKEN" \
  https://gl.relaydigital.agency/api/geelark/groups

# Liveness — no credentials
curl -sS https://gl.relaydigital.agency/api/health
```

The UI remains BYO-token: after Access login, the operator pastes the GeeLark
API token into the dashboard, which sends it as `Authorization: Bearer …` on
API calls. Access and the GeeLark token are independent layers.

## App-level hardening

1. **`POST /api/uploads/cleanup` requires `GLBOT_CLEANUP_TOKEN`.** The route
   deletes arbitrary objects from the Spaces bucket by URL, so it now requires
   `Authorization: Bearer <GLBOT_CLEANUP_TOKEN>` in addition to Access. If the
   env var is empty the route fails closed (`401`). Internal orchestrator
   cleanup calls `deleteByUrls()` directly and is unaffected.
2. **`GET /api/health`** is the only unauthenticated route; keep it free of
   configuration, data or secrets.
3. **AI routes fail closed** when `ANTHROPIC_API_KEY` / `OPENAI_API_KEY` are
   unset (they return "API key not configured" instead of spending).
4. **No Spaces or GeeLark credentials in source or build output.** Secrets are
   supplied server-side via environment (`GLBOT_CLEANUP_TOKEN`,
   `DIGITALOCEAN_SPACES_*`, `GEELARK_TOKEN` as fallback) or per request.

## Origin exposure / defense in depth

- The Next.js process binds `127.0.0.1:3010` only; the only public path is the
  token-managed Cloudflare Tunnel `gl-bot`. Access is enforced at the edge
  before traffic reaches the tunnel.
- For defense in depth, enable **Protect with Access** on the tunnel's origin
  parameters, or validate the `Cf-Access-Jwt-Assertion` header at the origin.
  Verify service-token callers against the chosen mechanism before enforcing it
  (service-token requests do not present an interactive Access JWT).
- Keep the tunnel token and app env files `0600`; do not expose the origin
  port or tunnel through any additional ingress.

## Secret rotation

- **DigitalOcean Spaces key pair:** the pre-2026-12-20 `main` history still
  contains the original pair in `src/lib/storage/spaces.ts` (removed from the
  working tree by PR #2). Treat it as compromised and rotate it in the
  DigitalOcean console; update `gl-bot.env` on the host.
- **Access service token:** rotate with `cf`/the Cloudflare API or the
  dashboard; update the host `gl-bot-access.env` afterwards.
- **GeeLark token:** rotate via the GeeLark console; update `gl-bot.env` and
  restart `gl-bot.service`.
- **Cleanup token:** rotate `GLBOT_CLEANUP_TOKEN` in `gl-bot.env` and restart
  `gl-bot.service`.

## Deployment checklist (host)

1. `gl-bot.service` loads `/root/state/glbot-fix-20261221/gl-bot.env` (`0600`)
   and runs `next start -H 127.0.0.1 -p 3010`.
2. `gl-bot-tunnel.service` runs `cloudflared tunnel run` with `TUNNEL_TOKEN`
   from `tunnel.env` (`0600`).
3. The Access application protects `gl.relaydigital.agency`; `/api/health` is
   the only public override.
4. Verify: unauth `/` → 302; service-token `/` → 200; `/api/health` → 200;
   `/api/geelark/groups` unauth → 302 and with service token + GeeLark bearer →
   200.
