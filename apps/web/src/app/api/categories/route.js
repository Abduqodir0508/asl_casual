import { listCategories, createCategory } from '@/lib/db';
import { isAdminRequest, unauthorizedResponse } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const categories = await listCategories();
    return Response.json({ categories, count: categories.length });
  } catch (err) {
    return Response.json({ error: err.message }, { status: 500 });
  }
}

export async function POST(request) {
  if (!isAdminRequest(request)) return unauthorizedResponse();

  try {
    const body = await request.json();
    const name = String(body.name || '').trim();
    const slug = String(body.slug || '').trim();
    const name_ru = String(body.name_ru || name).trim();

    if (!name || name.length < 2) {
      return Response.json({ error: 'Category name is required' }, { status: 400 });
    }

    const category = await createCategory({ name, slug, name_ru });
    return Response.json({ category }, { status: 201 });
  } catch (err) {
    const status = err.message?.includes('already exists') ? 409 : 500;
    return Response.json({ error: err.message }, { status });
  }
}
