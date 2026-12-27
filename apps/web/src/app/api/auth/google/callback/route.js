import { upsertGoogleUser, signUserToken } from '@/lib/db';

export const dynamic = 'force-dynamic';

function readCookie(header, name) {
  if (!header) return null;
  for (const part of header.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return v.join('=');
  }
  return null;
}

export async function GET(request) {
  const url = new URL(request.url);
  const origin = url.origin;
  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');
  const oauthErr = url.searchParams.get('error');

  if (oauthErr || !code) {
    return Response.redirect(`${origin}/?auth_error=google_cancelled`, 302);
  }

  const expectedState = readCookie(request.headers.get('cookie'), 'asl_oauth_state');
  if (!expectedState || expectedState !== state) {
    return Response.redirect(`${origin}/?auth_error=google_state_mismatch`, 302);
  }

  const clientId = String(
    process.env.GOOGLE_CLIENT_ID || process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || ''
  ).trim();
  const clientSecret = String(process.env.GOOGLE_CLIENT_SECRET || '').trim();
  const redirectUri = `${origin}/api/auth/google/callback`;

  try {
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code',
      }),
    });
    const tokenData = await tokenRes.json();
    if (!tokenRes.ok || !tokenData.access_token) {
      throw new Error(tokenData.error_description || 'Token exchange failed');
    }

    const profileRes = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });
    const profile = await profileRes.json();
    if (!profileRes.ok || !profile.email) {
      throw new Error('Could not fetch Google profile');
    }

    const user = await upsertGoogleUser({
      email: profile.email,
      name: profile.name || [profile.given_name, profile.family_name].filter(Boolean).join(' '),
      google_id: profile.sub,
      avatar: profile.picture || null,
    });
    const sessionToken = signUserToken(user);

    const payloadUser = encodeURIComponent(JSON.stringify(user));
    const redirectRes = Response.redirect(
      `${origin}/?google_token=${encodeURIComponent(sessionToken)}&google_user=${payloadUser}`,
      302
    );
    redirectRes.headers.append(
      'Set-Cookie',
      `asl_oauth_state=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0`
    );
    return redirectRes;
  } catch (err) {
    console.error('[Google OAuth callback]', err.message);
    return Response.redirect(`${origin}/?auth_error=google_failed`, 302);
  }
}
