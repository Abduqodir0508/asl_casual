import { listOrdersForUser, verifyUserToken } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  const authHeader = request.headers.get('authorization');
  const bearer = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
  const sessionUser = bearer ? verifyUserToken(bearer) : null;

  if (!sessionUser) {
    return Response.json({ error: 'Authentication required' }, { status: 401 });
  }

  try {
    const orders = await listOrdersForUser({
      userId: sessionUser.id,
      phone: sessionUser.phone,
    });
    return Response.json({ orders, count: orders.length });
  } catch (err) {
    return Response.json({ error: err.message }, { status: 500 });
  }
}
