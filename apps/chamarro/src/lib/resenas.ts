import { t, type Locale } from '@/lib/i18n';

/** «hace 3 días», «hace 2 meses»… */
export function haceCuanto(fechaIso: string, lang: Locale): string {
  const dias = Math.round(Math.max(0, Date.now() - new Date(fechaIso).getTime()) / 86_400_000);
  if (dias < 1) return t('resenas.hace.ahora', lang);
  if (dias < 14) return t(dias === 1 ? 'resenas.hace.diasUno' : 'resenas.hace.diasN', lang, { n: dias });
  const semanas = Math.round(dias / 7);
  if (dias < 60) return t(semanas === 1 ? 'resenas.hace.semanasUno' : 'resenas.hace.semanasN', lang, { n: semanas });
  const meses = Math.round(dias / 30);
  if (dias < 365) return t(meses === 1 ? 'resenas.hace.mesesUno' : 'resenas.hace.mesesN', lang, { n: meses });
  const anyos = Math.round(dias / 365);
  return t(anyos === 1 ? 'resenas.hace.anyosUno' : 'resenas.hace.anyosN', lang, { n: anyos });
}

/** 4,9 en castellano; 4.9 en inglés. */
export function formatearNota(media: number, lang: Locale): string {
  return media > 0
    ? new Intl.NumberFormat(lang, { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(media)
    : '—';
}

export function inicial(nombre?: string): string {
  return nombre?.trim()[0]?.toUpperCase() ?? '?';
}
