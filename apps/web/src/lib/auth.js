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
 * Stable HMAC signing secret shared across all serverless invocations.
 */
export function getStableSecret() {
  const secret = String(
    process.env.AUTH_SECRET ||
      process.env.ADMIN_API_KEY ||
      process.env.TELEGRAM_BOT_TOKEN ||
      process.env.BOT_TOKEN ||
      ''
  ).trim();
  if (!secret) {
    if (!globalThis.__asl_ephemeral_secret__) {
      globalThis.__asl_ephemeral_secret__ = crypto.randomBytes(32).toString('hex');
    }
    return globalThis.__asl_ephemeral_secret__;
  }
  return secret;
}

/**
 * Server-side configurable Telegram admin IDs loaded exclusively from env vars.
 */
export function getAdminTgIds() {
  return new Set(
    [
      process.env.ADMIN_TG_IDS,
      process.env.ADMIN_USER_ID,
      process.env.ADMIN_CHAT_IDS,
      process.env.ADMIN_CHAT_ID,
    ]
      .filter(Boolean)
      .flatMap((v) => String(v).split(','))
      .map((s) => s.trim())
      .filter((s) => /^-?\d+$/.test(s))
      .map((s) => {
        try {
          return BigInt(s).toString();
        } catch {
          return s;
        }
      })
  );
}

export function isAdminTgId(tgUserId) {
  if (!tgUserId || !/^-?\d+$/.test(String(tgUserId).trim())) return false;
  try {
    return getAdminTgIds().has(BigInt(String(tgUserId).trim()).toString());
  } catch {
    return false;
  }
}

function safeEqual(a, b) {
  const bufA = Buffer.from(String(a || ''));
  const bufB = Buffer.from(String(b || ''));
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Sign a short-lived (24h) passwordless admin token tied to a verified ADMIN_TG_ID.
 */
export function signAdminMagicToken(tgUserId) {
  const payload = Buffer.from(
    JSON.stringify({
      tg_user_id: String(tgUserId).trim(),
      role: 'admin',
      exp: Date.now() + 24 * 60 * 60 * 1000,
    })
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', getStableSecret())
    .update(`admin:${payload}`)
    .digest('base64url');
  return `${payload}.${sig}`;
}

export function verifyAdminMagicToken(token) {
  if (!token || typeof token !== 'string' || !token.includes('.')) return null;
  const [payload, sig] = token.split('.');
  if (!payload || !sig) return null;
  const expected = crypto
    .createHmac('sha256', getStableSecret())
    .update(`admin:${payload}`)
    .digest('base64url');
  if (!safeEqual(sig, expected)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf-8'));
    if (data?.role !== 'admin' || !data?.tg_user_id) return null;
    if (data.exp && Date.now() > data.exp) return null;
    if (!isAdminTgId(data.tg_user_id)) return null;
    return data;
  } catch {
    return null;
  }
}

/**
 * Accepts EITHER:
 * 1) Server/bot `x-admin-key` matching ADMIN_API_KEY
 * 2) Valid signed Telegram Admin magic token in `x-admin-key` or `Authorization: Bearer`
 */
export function isAdminRequest(request) {
  const headerKey = (request.headers.get('x-admin-key') || '').trim();
  const authHeader = request.headers.get('authorization') || '';
  const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const candidate = headerKey || bearer;
  if (!candidate) return false;

  // Check Telegram magic admin token first
  if (verifyAdminMagicToken(candidate)) return true;

  // Check shared server ADMIN_API_KEY
  const expected = getAdminKey();
  if (!expected) return false;
  return safeEqual(candidate, expected);
}

export function unauthorizedResponse() {
  return Response.json(
    { error: 'Unauthorized: admin Telegram access required' },
    { status: 401 }
  );
}
