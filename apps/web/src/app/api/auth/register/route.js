import { createUser, signUserToken } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function POST(request) {
  try {
    const body = await request.json();
    const name = String(body.name || '').trim();
    const phone = String(body.phone || '').trim();
    const password = String(body.password || '');

    if (name.length < 2) {
      return Response.json({ error: 'Name must be at least 2 characters' }, { status: 400 });
    }
    if (phone.replace(/\D/g, '').length < 7) {
      return Response.json({ error: 'Please enter a valid phone number' }, { status: 400 });
    }
    if (password.length < 4) {
      return Response.json({ error: 'Password must be at least 4 characters' }, { status: 400 });
    }

    const user = await createUser({ name, phone, password });
    const token = signUserToken(user);
    return Response.json({ user, token }, { status: 201 });
  } catch (err) {
    const status = err.message?.includes('already registered') ? 409 : 500;
    return Response.json({ error: err.message }, { status });
  }
}
