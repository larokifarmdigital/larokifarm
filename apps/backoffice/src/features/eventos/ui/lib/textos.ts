import { fechaLarga } from '@/core/eventos/domain';

const MES_CORTO = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sept', 'oct', 'nov', 'dic'];

export function textoFechas(e: {
  fechaInicio: string | null;
  fechaFin: string | null;
  horaInicio: string | null;
  horaFin: string | null;
  todoElDia: boolean;
}): string {
  if (!e.fechaInicio) return 'Sin fecha';
  const fin = e.fechaFin || e.fechaInicio;
  const corta = (f: string) => fechaLarga(f).replace(/ \d{4}$/, '');
  if (fin === e.fechaInicio) {
    if (e.todoElDia) return `${corta(e.fechaInicio)} · todo el día`;
    return `${corta(e.fechaInicio)} · ${e.horaInicio ?? '--:--'}–${e.horaFin ?? '--:--'}`;
  }
  if (e.todoElDia) return `${corta(e.fechaInicio)} – ${corta(fin)}`;
  return `${corta(e.fechaInicio)} ${e.horaInicio ?? ''} – ${corta(fin)} ${e.horaFin ?? ''}`.replace(/\s+/g, ' ').trim();
}

export function diaYMes(fecha: string | null): { dia: string; mes: string } | null {
  if (!fecha) return null;
  const [, m, d] = fecha.split('-').map(Number);
  return { dia: String(d), mes: MES_CORTO[m - 1] };
}

export function textoPublicacion(fecha: string | null, hora: string | null): string {
  if (!fecha) return '';
  return `${fechaLarga(fecha).replace(/ \d{4}$/, '')} a las ${hora ?? '08:00'}`;
}
