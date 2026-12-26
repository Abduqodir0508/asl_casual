import crypto from 'node:crypto';
import { isAdminRequest, unauthorizedResponse } from '@/lib/auth';
import { getSupabaseAdmin } from '@/lib/db';

export const dynamic = 'force-dynamic';

const MAX_BYTES = 5 * 1024 * 1024; // 5 MB

export async function POST(request) {
  if (!isAdminRequest(request)) return unauthorizedResponse();

  try {
    const formData = await request.formData();
    const file = formData.get('file');

    if (!file || typeof file === 'string') {
      return Response.json({ error: 'Image file is required' }, { status: 400 });
    }
    if (!file.type?.startsWith('image/')) {
      return Response.json({ error: 'Only image files are allowed' }, { status: 400 });
    }
    if (file.size > MAX_BYTES) {
      return Response.json({ error: 'Image must be under 5 MB' }, { status: 400 });
    }

    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);

    // 1) Upload to Supabase Storage if configured
    const sb = getSupabaseAdmin();
    if (sb) {
      const ext = (file.name?.split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '');
      const fileName = `products/${Date.now()}-${crypto.randomBytes(4).toString('hex')}.${ext}`;
      const { error } = await sb.storage
        .from('products')
        .upload(fileName, buffer, { contentType: file.type, upsert: true });

      if (!error) {
        const { data } = sb.storage.from('products').getPublicUrl(fileName);
        return Response.json({ url: data.publicUrl, storage: 'supabase' }, { status: 201 });
      }
    }

    // 2) Demo / serverless-safe data URL fallback (works immediately on Vercel & local)
    const dataUrl = `data:${file.type};base64,${buffer.toString('base64')}`;
    return Response.json({ url: dataUrl, storage: 'inline-preview' }, { status: 201 });
  } catch (err) {
    return Response.json({ error: err.message }, { status: 500 });
  }
}
