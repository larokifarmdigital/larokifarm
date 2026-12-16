import { requireModulo } from '@/core/auth';
import { RevisionesView } from '@/features/legalidad';

export const metadata = { title: 'Legalidad de proveedores · Backoffice' };
export const dynamic = 'force-dynamic';

export default async function LegalidadPage() {
  await requireModulo('legalidad');
  return <RevisionesView />;
}
