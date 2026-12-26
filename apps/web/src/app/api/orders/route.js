import { listOrders, createOrder } from '@/lib/db';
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
    const order = await createOrder(data);
    return Response.json({ order }, { status: 201 });
  } catch (err) {
    return Response.json({ error: err.message }, { status: 500 });
  }
}
