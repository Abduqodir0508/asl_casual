import { listProducts, createProduct } from '@/lib/db';
import { isAdminRequest, unauthorizedResponse } from '@/lib/auth';
import { validateProductInput } from '@asl/shared';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const products = await listProducts({
      category: searchParams.get('category') || undefined,
      featured: searchParams.get('featured') || undefined,
      search: searchParams.get('search') || undefined,
      inStock: searchParams.get('inStock') || undefined,
    });
    return Response.json({ products, count: products.length });
  } catch (err) {
    return Response.json({ error: err.message }, { status: 500 });
  }
}

export async function POST(request) {
  if (!isAdminRequest(request)) return unauthorizedResponse();

  try {
    const body = await request.json();
    const { valid, errors, data } = validateProductInput(body);
    if (!valid) {
      return Response.json({ error: errors.join(', '), errors }, { status: 400 });
    }
    const product = await createProduct(data);
    return Response.json({ product }, { status: 201 });
  } catch (err) {
    return Response.json({ error: err.message }, { status: 500 });
  }
}
