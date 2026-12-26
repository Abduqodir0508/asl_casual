import { findUserByPhone, verifyPassword, sanitizeUser, signUserToken } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function POST(request) {
  try {
    const body = await request.json();
    const phone = String(body.phone || '').trim();
    const password = String(body.password || '');

    if (!phone || !password) {
      return Response.json({ error: 'Phone and password are required' }, { status: 400 });
    }

    const user = await findUserByPhone(phone);
    if (!user || !verifyPassword(password, user.password_hash)) {
      return Response.json({ error: 'Invalid phone number or password' }, { status: 401 });
    }

    const safeUser = sanitizeUser(user);
    const token = signUserToken(safeUser);
    return Response.json({ user: safeUser, token });
  } catch (err) {
    return Response.json({ error: err.message }, { status: 500 });
  }
}
