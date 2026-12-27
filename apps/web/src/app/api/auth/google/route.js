import crypto from 'node:crypto';
import { NextResponse } from 'next/server';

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
  try {
    const origin = getOrigin(request);
    const clientId = String(
      process.env.GOOGLE_CLIENT_ID || process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || ''
    ).trim();
    const clientSecret = String(process.env.GOOGLE_CLIENT_SECRET || '').trim();

    if (!clientId || !clientSecret) {
      console.error('[Google OAuth] Missing env vars:', {
        GOOGLE_CLIENT_ID: Boolean(clientId),
        GOOGLE_CLIENT_SECRET: Boolean(clientSecret),
      });
      return NextResponse.redirect(`${origin}/?auth_error=google_not_configured`, 302);
    }

    const redirectUri =
      String(process.env.GOOGLE_REDIRECT_URI || '').trim() ||
      `${origin}/api/auth/google/callback`;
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

    const authUrl = `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
    const res = NextResponse.redirect(authUrl, 302);
    res.cookies.set('asl_oauth_state', state, {
      httpOnly: true,
      sameSite: 'lax',
      secure: origin.startsWith('https://'),
      path: '/',
      maxAge: 600,
    });
    return res;
  } catch (err) {
    console.error('[Google OAuth init error]', err.stack || err.message);
    return NextResponse.json(
      { error: 'Google OAuth initialization failed', detail: err.message },
      { status: 500 }
    );
  }
}
