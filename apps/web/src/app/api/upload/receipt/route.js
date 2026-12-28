import crypto from 'node:crypto';
import { getSupabaseAdmin } from '@/lib/db';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const MAX_BYTES = 5 * 1024 * 1024; // 5 MB
const ALLOWED_TYPES = new Set(['image/png', 'image/jpeg', 'image/jpg', 'image/webp']);

/**
 * Public receipt upload endpoint for checkout card-transfer orders.
 * Strictly validates image type (PNG/JPG/WEBP) and size (<= 5 MB).
 */
export async function POST(request) {
  try {
    const formData = await request.formData();
    const file = formData.get('file');

    if (!file || typeof file === 'string') {
      return Response.json({ error: 'Chek rasmi yuklanishi shart' }, { status: 400 });
    }
    if (!ALLOWED_TYPES.has(String(file.type || '').toLowerCase())) {
      return Response.json(
        { error: 'Faqat PNG, JPG yoki WEBP formatidagi rasm yuklang' },
        { status: 400 }
      );
    }
    if (file.size > MAX_BYTES) {
      return Response.json(
        { error: 'Rasm hajmi 5 MB dan oshmasligi kerak' },
        { status: 400 }
      );
    }

    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);

    // 1) Use Supabase Storage if configured
    const sb = getSupabaseAdmin();
    if (sb) {
      const ext = (file.name?.split('.').pop() || 'jpg')
        .toLowerCase()
        .replace(/[^a-z0-9]/g, '');
      const fileName = `receipts/${Date.now()}-${crypto.randomBytes(4).toString('hex')}.${ext}`;
      const { error } = await sb.storage
        .from('products')
        .upload(fileName, buffer, { contentType: file.type, upsert: true });

      if (!error) {
        const { data } = sb.storage.from('products').getPublicUrl(fileName);
        return Response.json(
          { receiptUrl: data.publicUrl, storage: 'supabase' },
          { status: 201 }
        );
      }
    }

    // 2) Serverless-safe inline data URL fallback (persists directly in MongoDB)
    const dataUrl = `data:${file.type};base64,${buffer.toString('base64')}`;
    return Response.json(
      { receiptUrl: dataUrl, storage: 'inline' },
      { status: 201 }
    );
  } catch (err) {
    console.error('[Receipt upload error]', err.message);
    return Response.json({ error: 'Chekni yuklashda xatolik yuz berdi' }, { status: 500 });
  }
}
