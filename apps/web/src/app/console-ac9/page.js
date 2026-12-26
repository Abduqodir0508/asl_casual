import { AdminPanel } from '@/components/AdminPanel';

export const dynamic = 'force-dynamic';

export const metadata = {
  title: 'Console — ASL CASUAL',
  robots: { index: false, follow: false },
};

export default function SecretAdminConsolePage() {
  return <AdminPanel />;
}
