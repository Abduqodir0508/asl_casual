import { listProducts } from '@/lib/db';
import { Storefront } from '@/components/Storefront';

export const dynamic = 'force-dynamic';

export default async function MiniAppPage() {
  const initialProducts = await listProducts();
  return <Storefront initialProducts={initialProducts} />;
}
