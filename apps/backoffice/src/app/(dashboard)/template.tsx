/** Se vuelve a montar en cada navegación: cada pantalla entra con un fundido corto. */
export default function DashboardTemplate({ children }: { children: React.ReactNode }) {
  return <div className="entrada-pagina">{children}</div>;
}
