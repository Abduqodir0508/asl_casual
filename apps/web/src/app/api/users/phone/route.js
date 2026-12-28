import { updateUserPhone, verifyUserToken } from '@/lib/db';
import { isValidUzPhone } from '@asl/shared';

export const dynamic = 'force-dynamic';

export async function PATCH(request) {
  const authHeader = request.headers.get('authorization');
  const bearer = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
  const sessionUser = bearer ? verifyUserToken(bearer) : null;

  if (!sessionUser) {
    return Response.json({ error: 'Authentication required' }, { status: 401 });
  }

  try {
    const body = await request.json();
    const phone = String(body.phone || '').trim();
    if (!isValidUzPhone(phone)) {
      return Response.json({ error: 'To‘g‘ri +998 telefon raqamini kiriting' }, { status: 400 });
    }
    const updated = await updateUserPhone(sessionUser.id, phone);
    if (!updated) {
      return Response.json({ error: 'User not found' }, { status: 404 });
    }
    return Response.json({ user: updated });
  } catch (err) {
    return Response.json({ error: err.message }, { status: 500 });
  }
}
