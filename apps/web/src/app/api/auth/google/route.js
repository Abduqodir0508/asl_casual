import crypto from 'node:crypto';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  const clientId = String(
    process.env.GOOGLE_CLIENT_ID || process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || ''
  ).trim();
  const clientSecret = String(process.env.GOOGLE_CLIENT_SECRET || '').trim();

  const origin = new URL(request.url).origin;

  if (!clientId || !clientSecret) {
    return Response.redirect(`${origin}/?auth_error=google_not_configured`, 302);
  }

  const redirectUri = `${origin}/api/auth/google/callback`;
  const state = crypto.randomBytes(16).toString('hex');

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: 'openid email profile',
    access_type: 'online',
    prompt: 'select_account',
    state,
  });

  const res = Response.redirect(
    `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`,
    302
  );
  res.headers.append(
    'Set-Cookie',
    `asl_oauth_state=${state}; HttpOnly; SameSite=Lax; Path=/; Max-Age=600${
      origin.startsWith('https://') ? '; Secure' : ''
    }`
  );
  return res;
}
