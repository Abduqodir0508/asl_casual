import { updateOrderStatus } from '@/lib/db';
import { isAdminRequest, unauthorizedResponse } from '@/lib/auth';
import { ORDER_STATUSES } from '@asl/shared';

export const dynamic = 'force-dynamic';

export async function PATCH(request, context) {
  if (!isAdminRequest(request)) return unauthorizedResponse();

  try {
    const { id } = await context.params;
    const body = await request.json();
    const status = String(body.status || '').trim();
    if (!ORDER_STATUSES.includes(status)) {
      return Response.json(
        { error: `Invalid status. Allowed: ${ORDER_STATUSES.join(', ')}` },
        { status: 400 }
      );
    }
    const order = await updateOrderStatus(id, status);
    if (!order) {
      return Response.json({ error: 'Order not found' }, { status: 404 });
    }
    return Response.json({ order });
  } catch (err) {
    return Response.json({ error: err.message }, { status: 500 });
  }
}
