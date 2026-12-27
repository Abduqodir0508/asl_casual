import { NextResponse } from 'next/server';
import { upsertGoogleUser, signUserToken } from '@/lib/db';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

function getOrigin(request) {
  const configured = String(process.env.WEB_APP_URL || '').trim().replace(/\/$/, '');
  if (configured.startsWith('https://') || configured.startsWith('http://')) {
    return configured;
  }
  const forwardedHost = request.headers.get('x-forwarded-host');
  const forwardedProto = request.headers.get('x-forwarded-proto') || 'https';
  if (forwardedHost) {
    return `${forwardedProto}://${forwardedHost}`;
  }
  return new URL(request.url).origin;
}

export async function GET(request) {
  const origin = getOrigin(request);

  try {
    const url = new URL(request.url);
    const code = url.searchParams.get('code');
    const state = url.searchParams.get('state');
    const oauthErr = url.searchParams.get('error');

    if (oauthErr || !code) {
      console.warn('[Google OAuth callback] Cancelled or missing code:', oauthErr || 'no_code');
      return NextResponse.redirect(`${origin}/?auth_error=google_cancelled`, 302);
    }

    const expectedState = request.cookies.get('asl_oauth_state')?.value || '';
    if (!expectedState || expectedState !== state) {
      console.warn('[Google OAuth callback] State mismatch');
      return NextResponse.redirect(`${origin}/?auth_error=google_state_mismatch`, 302);
    }

    const clientId = String(
      process.env.GOOGLE_CLIENT_ID || process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || ''
    ).trim();
    const clientSecret = String(process.env.GOOGLE_CLIENT_SECRET || '').trim();
    if (!clientId || !clientSecret) {
      console.error('[Google OAuth callback] Missing GOOGLE_CLIENT_ID/GOOGLE_CLIENT_SECRET');
      return NextResponse.redirect(`${origin}/?auth_error=google_not_configured`, 302);
    }

    const redirectUri = `${origin}/api/auth/google/callback`;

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
    const tokenData = await tokenRes.json().catch(() => ({}));
    if (!tokenRes.ok || !tokenData.access_token) {
      console.error('[Google OAuth token exchange failed]', tokenData);
      throw new Error(tokenData.error_description || tokenData.error || 'Token exchange failed');
    }

    const profileRes = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });
    const profile = await profileRes.json().catch(() => ({}));
    if (!profileRes.ok || !profile.email) {
      console.error('[Google OAuth profile fetch failed]', profile);
      throw new Error('Could not fetch Google profile');
    }

    const user = await upsertGoogleUser({
      email: profile.email,
      name:
        profile.name ||
        [profile.given_name, profile.family_name].filter(Boolean).join(' '),
      google_id: profile.sub,
      avatar: profile.picture || null,
    });
    const sessionToken = signUserToken(user);

    const payloadUser = encodeURIComponent(JSON.stringify(user));
    const redirectRes = NextResponse.redirect(
      `${origin}/?google_token=${encodeURIComponent(sessionToken)}&google_user=${payloadUser}`,
      302
    );
    redirectRes.cookies.set('asl_oauth_state', '', {
      httpOnly: true,
      sameSite: 'lax',
      secure: origin.startsWith('https://'),
      path: '/',
      maxAge: 0,
    });
    return redirectRes;
  } catch (err) {
    console.error('[Google OAuth callback error]', err.stack || err.message);
    return NextResponse.redirect(`${origin}/?auth_error=google_failed`, 302);
  }
}
