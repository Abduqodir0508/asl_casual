import { listUsers } from '@/lib/db';
import { isAdminRequest, unauthorizedResponse } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  if (!isAdminRequest(request)) return unauthorizedResponse();

  try {
    const users = await listUsers();
    return Response.json({ users, count: users.length });
  } catch (err) {
    return Response.json({ error: err.message }, { status: 500 });
  }
}
