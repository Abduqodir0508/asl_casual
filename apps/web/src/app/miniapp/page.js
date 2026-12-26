import { listProducts, listCategories } from '@/lib/db';
import { Storefront } from '@/components/Storefront';

export const dynamic = 'force-dynamic';

export default async function MiniAppPage() {
  const [initialProducts, initialCategories] = await Promise.all([
    listProducts(),
    listCategories(),
  ]);
  return (
    <Storefront
      initialProducts={initialProducts}
      initialCategories={initialCategories}
    />
  );
}
