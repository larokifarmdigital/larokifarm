import { requireModulo } from '@/core/auth';
import { EventosView, getPantallaEventos } from '@/features/eventos';

export const metadata = { title: 'Eventos · Backoffice' };
export const dynamic = 'force-dynamic';

export default async function EventosPage({ searchParams }: { searchParams: Promise<{ farmacia?: string }> }) {
  const user = await requireModulo('eventos');
  const { farmacia } = await searchParams;
  const datos = await getPantallaEventos(user, farmacia);
  return <EventosView datos={datos} esAdmin={user.rol === 'admin'} />;
}
