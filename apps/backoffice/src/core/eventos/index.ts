// server-only. Los client components importan de '@/core/eventos/domain'.
export * from './domain';
export * from './application';
export { getEventoRepository, ConflictoError, type DatosEvento, type DatosFijo, type FarmaciaEventos } from './infrastructure';
