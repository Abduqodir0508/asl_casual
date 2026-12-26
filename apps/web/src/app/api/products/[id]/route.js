import { getProductByIdOrSlug, updateProduct, deleteProduct } from '@/lib/db';
import { isAdminRequest, unauthorizedResponse } from '@/lib/auth';
import { validateProductInput } from '@asl/shared';

export const dynamic = 'force-dynamic';

export async function GET(_request, context) {
  try {
    const { id } = await context.params;
    const product = await getProductByIdOrSlug(id);
    if (!product) {
      return Response.json({ error: 'Product not found' }, { status: 404 });
    }
    return Response.json({ product });
  } catch (err) {
    return Response.json({ error: err.message }, { status: 500 });
  }
}

export async function PATCH(request, context) {
  if (!isAdminRequest(request)) return unauthorizedResponse();

  try {
    const { id } = await context.params;
    const body = await request.json();
    const { valid, errors, data } = validateProductInput(body, { partial: true });
    if (!valid) {
      return Response.json({ error: errors.join(', '), errors }, { status: 400 });
    }
    const updated = await updateProduct(id, data);
    if (!updated) {
      return Response.json({ error: 'Product not found' }, { status: 404 });
    }
    return Response.json({ product: updated });
  } catch (err) {
    return Response.json({ error: err.message }, { status: 500 });
  }
}

export async function DELETE(request, context) {
  if (!isAdminRequest(request)) return unauthorizedResponse();

  try {
    const { id } = await context.params;
    const deleted = await deleteProduct(id);
    if (!deleted) {
      return Response.json({ error: 'Product not found' }, { status: 404 });
    }
    return Response.json({ deleted });
  } catch (err) {
    return Response.json({ error: err.message }, { status: 500 });
  }
}
