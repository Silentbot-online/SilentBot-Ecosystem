import { env } from 'cloudflare:workers';
import { getChatGPTUser } from '@/app/chatgpt-auth';
import { APP_VERSION } from '@/lib/control-model';

export const dynamic = 'force-dynamic';

export async function GET() {
  const headers = { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' };
  const user = await getChatGPTUser();
  if (!user) return Response.json({ status: 'authentication_required' }, { status: 401, headers });
  try {
    if (!env.DB) throw new Error('Database binding unavailable');
    await env.DB.prepare('SELECT id FROM cc_records WHERE owner_id = ? LIMIT 1').bind(user.userId).first();
    return Response.json({ application: 'Silent Bot Ecosystem Control Center', version: APP_VERSION,
      status: 'ok', database: 'reachable', checkedAt: new Date().toISOString() }, { headers });
  } catch {
    return Response.json({ application: 'Silent Bot Ecosystem Control Center', version: APP_VERSION,
      status: 'degraded', database: 'unavailable', checkedAt: new Date().toISOString() }, { status: 503, headers });
  }
}
