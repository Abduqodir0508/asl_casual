import { isAdminRequest, verifyAdminMagicToken } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function POST(request) {
  let body = {};
  try {
    body = await request.json();
  } catch {
    body = {};
  }

  const tgAuth = String(body.tg_auth || '').trim();
  if (tgAuth) {
    const verified = verifyAdminMagicToken(tgAuth);
    if (verified) {
      return Response.json({
        ok: true,
        mode: 'telegram',
        greeting: 'Salom admin',
        tg_user_id: verified.tg_user_id,
        token: tgAuth,
      });
    }
    return Response.json(
      { ok: false, error: 'Telegram admin havolasi yaroqsiz yoki muddati tugagan' },
      { status: 401 }
    );
  }

  const keyFromBody = String(body.key || '').trim();
  const fakeReq = new Request(request.url, {
    headers: {
      'x-admin-key': request.headers.get('x-admin-key') || keyFromBody,
      authorization: request.headers.get('authorization') || '',
    },
  });

  if (isAdminRequest(fakeReq)) {
    return Response.json({
      ok: true,
      mode: 'key',
      greeting: 'Salom admin',
      token: request.headers.get('x-admin-key') || keyFromBody,
    });
  }
  return Response.json({ ok: false, error: 'Ruxsat yo‘q' }, { status: 401 });
}
