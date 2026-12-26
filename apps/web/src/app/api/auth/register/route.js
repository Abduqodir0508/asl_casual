import { createUser, signUserToken } from '@/lib/db';
import { sanitizeText, isValidUzPhone } from '@asl/shared';

export const dynamic = 'force-dynamic';

export async function POST(request) {
  try {
    const body = await request.json();
    const name = sanitizeText(body.name, 80);
    const phone = sanitizeText(body.phone, 24);
    const password = String(body.password || '');

    if (name.length < 2) {
      return Response.json({ error: 'Ism kamida 2 ta harf bo‘lishi kerak' }, { status: 400 });
    }
    if (!isValidUzPhone(phone)) {
      return Response.json({ error: 'To‘g‘ri +998 telefon raqamini kiriting' }, { status: 400 });
    }
    if (password.length < 4) {
      return Response.json({ error: 'Parol kamida 4 ta belgi bo‘lishi kerak' }, { status: 400 });
    }

    const user = await createUser({ name, phone, password });
    const token = signUserToken(user);
    return Response.json({ user, token }, { status: 201 });
  } catch (err) {
    const status = err.message?.includes('already registered') ? 409 : 500;
    return Response.json({ error: err.message }, { status });
  }
}
