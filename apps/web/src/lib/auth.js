import crypto from 'node:crypto';

/**
 * Strictly reads ADMIN_API_KEY from server environment variables.
 * Fails closed (returns null) when unconfigured — zero hardcoded passwords.
 */
export function getAdminKey() {
  const key = String(process.env.ADMIN_API_KEY || '').trim();
  return key.length > 0 ? key : null;
}

/**
 * Server-side configurable Telegram admin IDs loaded exclusively from env vars.
 * Never expose this list in client bundles or unauthenticated API responses.
 */
export function getAdminTgIds() {
  return new Set(
    String(process.env.ADMIN_TG_IDS || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
  );
}

export function isAdminTgId(tgUserId) {
  if (!tgUserId) return false;
  return getAdminTgIds().has(String(tgUserId).trim());
}

function safeEqual(a, b) {
  const bufA = Buffer.from(String(a || ''));
  const bufB = Buffer.from(String(b || ''));
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function isAdminRequest(request) {
  const expected = getAdminKey();
  if (!expected) return false; // Fail closed when ADMIN_API_KEY env var is missing
  const headerKey = request.headers.get('x-admin-key');
  const authHeader = request.headers.get('authorization');
  const bearer = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
  const candidate = (headerKey || bearer || '').trim();
  if (!candidate) return false;
  return safeEqual(candidate, expected);
}

export function unauthorizedResponse() {
  return Response.json(
    { error: 'Unauthorized: valid admin key required' },
    { status: 401 }
  );
}
