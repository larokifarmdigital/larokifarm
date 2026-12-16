import { requireModulo } from '@/core/auth';
import { RevisionView } from '@/features/legalidad';

export const metadata = { title: 'Apéndice 12-2 · Legalidad de proveedores · Backoffice' };
export const dynamic = 'force-dynamic';

export default async function RevisionPage({ params }: { params: Promise<{ id: string }> }) {
  await requireModulo('legalidad');
  const { id } = await params;
  return <RevisionView id={id} />;
}
