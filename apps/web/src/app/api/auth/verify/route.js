import { isAdminRequest } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function POST(request) {
  let body = {};
  try {
    body = await request.json();
  } catch {
    body = {};
  }

  const keyFromBody = String(body.key || '').trim();
  const fakeReq = new Request(request.url, {
    headers: {
      'x-admin-key': request.headers.get('x-admin-key') || keyFromBody,
      authorization: request.headers.get('authorization') || '',
    },
  });

  if (isAdminRequest(fakeReq)) {
    return Response.json({ ok: true });
  }
  return Response.json({ ok: false, error: 'Invalid admin key' }, { status: 401 });
}
