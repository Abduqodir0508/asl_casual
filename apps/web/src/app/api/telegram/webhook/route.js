import crypto from 'node:crypto';
import { getTelegramConfig, handleTelegramUpdate } from '@/lib/telegram';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

function safeSecretEqual(a, b) {
  const bufA = Buffer.from(String(a || ''));
  const bufB = Buffer.from(String(b || ''));
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Safe GET diagnostics endpoint (exposes zero secret values).
 */
export async function GET() {
  const cfg = getTelegramConfig();
  return Response.json({
    ok: cfg.isConfigured,
    mode: 'webhook',
    missing_keys: cfg.missing,
    admin_count: cfg.adminIds.length,
    webhook_secret_configured: Boolean(cfg.webhookSecret),
    web_app_url: cfg.webAppUrl,
  });
}

/**
 * Single idempotent Telegram webhook handler for Vercel serverless.
 * Always returns HTTP 200 OK on valid Telegram updates while logging errors cleanly
 * so Telegram does not get stuck in retry storms.
 */
export async function POST(request) {
  const cfg = getTelegramConfig();

  if (cfg.webhookSecret) {
    const headerSecret = request.headers.get('x-telegram-bot-api-secret-token') || '';
    if (!safeSecretEqual(headerSecret, cfg.webhookSecret)) {
      console.warn('[TG:webhook] Rejected request: invalid x-telegram-bot-api-secret-token');
      return Response.json({ ok: false, error: 'Invalid webhook secret token' }, { status: 401 });
    }
  }

  let update;
  try {
    update = await request.json();
  } catch (err) {
    console.error('[TG:webhook] Invalid JSON body:', err.message);
    return Response.json({ ok: false, error: 'Invalid JSON' }, { status: 400 });
  }

  try {
    const result = await handleTelegramUpdate(update);
    return Response.json({ ok: true, result }, { status: 200 });
  } catch (err) {
    // Log clearly, return 200 so Telegram stops infinite retry loop on app-level bugs
    console.error('[TG:webhook] Update processing error:', err.stack || err.message);
    return Response.json({ ok: true, logged_error: true }, { status: 200 });
  }
}
