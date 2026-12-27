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

function safeDetail(raw) {
  return String(raw || '')
    .replace(/[^a-zA-Z0-9_.:-]/g, '_')
    .slice(0, 80);
}

export async function GET(request) {
  const origin = getOrigin(request);
  let step = 'init';

  try {
    const url = new URL(request.url);
    const code = url.searchParams.get('code');
    const state = url.searchParams.get('state');
    const oauthErr = url.searchParams.get('error');

    if (oauthErr || !code) {
      console.warn('[Google OAuth callback] Cancelled or missing code:', oauthErr || 'no_code');
      return NextResponse.redirect(
        `${origin}/?auth_error=google_cancelled&detail=${safeDetail(oauthErr || 'no_code')}`,
        302
      );
    }

    step = 'state_check';
    const expectedState = request.cookies.get('asl_oauth_state')?.value || '';
    if (!expectedState || expectedState !== state) {
      console.warn('[Google OAuth callback] State mismatch', {
        hasCookie: Boolean(expectedState),
        hasState: Boolean(state),
      });
      return NextResponse.redirect(`${origin}/?auth_error=google_state_mismatch`, 302);
    }

    step = 'env_check';
    const clientId = String(
      process.env.GOOGLE_CLIENT_ID || process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || ''
    ).trim();
    const clientSecret = String(process.env.GOOGLE_CLIENT_SECRET || '').trim();
    if (!clientId || !clientSecret) {
      console.error('[Google OAuth callback] Missing env vars', {
        GOOGLE_CLIENT_ID: Boolean(clientId),
        GOOGLE_CLIENT_SECRET: Boolean(clientSecret),
      });
      return NextResponse.redirect(`${origin}/?auth_error=google_not_configured`, 302);
    }

    const redirectUri =
      String(process.env.GOOGLE_REDIRECT_URI || '').trim() ||
      `${origin}/api/auth/google/callback`;

    step = 'token_exchange';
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
    const tokenBody = await tokenRes.text();
    let tokenData = {};
    try {
      tokenData = JSON.parse(tokenBody);
    } catch {
      tokenData = { raw: tokenBody };
    }
    if (!tokenRes.ok || !tokenData.access_token) {
      console.error('[Google OAuth token_exchange FAILED]', {
        status: tokenRes.status,
        redirectUri,
        error: tokenData.error,
        description: tokenData.error_description,
      });
      throw new Error(tokenData.error || tokenData.error_description || `http_${tokenRes.status}`);
    }

    step = 'profile_fetch';
    const profileRes = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
      headers: { Authorization: `Bearer ${tokenData.access_token}` },
    });
    const profile = await profileRes.json().catch(() => ({}));
    if (!profileRes.ok || !profile.email) {
      console.error('[Google OAuth profile_fetch FAILED]', {
        status: profileRes.status,
        profile,
      });
      throw new Error(`profile_http_${profileRes.status}`);
    }

    step = 'db_upsert';
    const user = await upsertGoogleUser({
      email: profile.email,
      name:
        profile.name ||
        [profile.given_name, profile.family_name].filter(Boolean).join(' '),
      google_id: profile.sub,
      avatar: profile.picture || null,
    });

    step = 'sign_token';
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
    console.error(`[Google OAuth callback ERROR at step=${step}]`, err.stack || err.message);
    return NextResponse.redirect(
      `${origin}/?auth_error=google_${step}&detail=${safeDetail(err.code || err.message)}`,
      302
    );
  }
}
