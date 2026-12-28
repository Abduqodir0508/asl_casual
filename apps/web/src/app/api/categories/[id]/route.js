import { updateCategory, deleteCategory } from '@/lib/db';
import { isAdminRequest, unauthorizedResponse } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function PATCH(request, context) {
  if (!isAdminRequest(request)) return unauthorizedResponse();

  try {
    const { id } = await context.params;
    const body = await request.json();
    const updated = await updateCategory(id, {
      name: body.name,
      name_ru: body.name_ru,
    });
    if (!updated) {
      return Response.json({ error: 'Category not found' }, { status: 404 });
    }
    return Response.json({ category: updated });
  } catch (err) {
    return Response.json({ error: err.message }, { status: 400 });
  }
}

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
