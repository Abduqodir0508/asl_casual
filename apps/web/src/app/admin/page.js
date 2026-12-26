import { notFound } from 'next/navigation';

export const dynamic = 'force-dynamic';

/**
 * Public /admin path is intentionally disabled (returns 404).
 * Use the unlinked restricted console route instead.
 */
export default function DisabledAdminRoute() {
  notFound();
}
