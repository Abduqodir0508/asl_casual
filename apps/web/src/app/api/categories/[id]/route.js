import { deleteCategory } from '@/lib/db';
import { isAdminRequest, unauthorizedResponse } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function DELETE(request, context) {
  if (!isAdminRequest(request)) return unauthorizedResponse();

  try {
    const { id } = await context.params;
    const deleted = await deleteCategory(id);
    if (!deleted) {
      return Response.json({ error: 'Category not found' }, { status: 404 });
    }
    return Response.json({ deleted });
  } catch (err) {
    return Response.json({ error: err.message }, { status: 500 });
  }
}
