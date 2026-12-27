import { listOrders, createOrder, verifyUserToken } from '@/lib/db';
import { isAdminRequest, unauthorizedResponse } from '@/lib/auth';
import { validateOrderInput } from '@asl/shared';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  const { searchParams } = new URL(request.url);
  const tgUserId = searchParams.get('tg_user_id');

  // Admin can list all orders; users can list their own by tg_user_id
  if (!isAdminRequest(request) && !tgUserId) {
    return unauthorizedResponse();
  }

  try {
    const orders = await listOrders({
      tgUserId: isAdminRequest(request) ? tgUserId || undefined : tgUserId,
    });
    return Response.json({ orders, count: orders.length });
  } catch (err) {
    return Response.json({ error: err.message }, { status: 500 });
  }
}

export async function POST(request) {
  try {
    const body = await request.json();
    const { valid, errors, data } = validateOrderInput(body);
    if (!valid) {
      return Response.json({ error: errors.join(', '), errors }, { status: 400 });
    }

    // Attach verified user_id from session token if signed in
    const authHeader = request.headers.get('authorization');
    const bearer = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
    const sessionUser = bearer ? verifyUserToken(bearer) : null;
    if (sessionUser?.id) {
      data.user_id = sessionUser.id;
    }

    const created = await createOrder(data);
    const { _telegram, ...order } = created;
    return Response.json(
      { order, telegram: _telegram || { ok: false, reason: 'unknown' } },
      { status: 201 }
    );
  } catch (err) {
    return Response.json({ error: err.message }, { status: 500 });
  }
}
