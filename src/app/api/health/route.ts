import { NextResponse } from 'next/server';

/**
 * Minimal unauthenticated liveness endpoint for external monitoring.
 * Exposed through the Cloudflare Access public path override for /api/health.
 * Returns no configuration, data, or secrets.
 */
export const dynamic = 'force-dynamic';

export async function GET() {
  return NextResponse.json({ ok: true, service: 'gl-bot' });
}
