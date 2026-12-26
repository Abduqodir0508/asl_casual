import { getDbMode, listProducts, listOrders } from '@/lib/db';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const [products, orders] = await Promise.all([listProducts(), listOrders()]);
    return Response.json({
      status: 'ok',
      brand: 'ASL CASUAL',
      db_mode: getDbMode(),
      products_count: products.length,
      orders_count: orders.length,
      ts: new Date().toISOString(),
    });
  } catch (err) {
    return Response.json({ status: 'error', error: err.message }, { status: 500 });
  }
}
