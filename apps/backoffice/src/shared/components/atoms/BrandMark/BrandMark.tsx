import Image, { type StaticImageData } from 'next/image';
import isologo from '@/assets/icons/isologo-larokifarm.svg';
import logo from '@/assets/icons/logo-larokifarm.svg';
import { cn } from '@/shared/lib/cn';

const VARIANTES = {
  logo: { svg: logo as StaticImageData, proporcion: 1579 / 454 },
  isologo: { svg: isologo as StaticImageData, proporcion: 1 },
};

const ALTURAS = { sm: 32, md: 34, lg: 44, xl: 64 };

/**
 * Marca del backoffice (login, sidebar, drawer móvil) con sus colores: rombo
 * azul y la R y los `< >` en blanco (el blanco va dentro de los SVG). Sobre
 * fondos azules, ponla encima de algo blanco: el rombo no se vería.
 */
export function BrandMark({
  variante = 'logo',
  size = 'md',
  alto: altoFijo,
  decorativo = false,
  className,
}: {
  variante?: keyof typeof VARIANTES;
  size?: keyof typeof ALTURAS;
  /** Alto en px para usos sueltos (marca de agua); manda sobre `size`. */
  alto?: number;
  /** true cuando el contenedor (enlace) ya lleva el nombre accesible. */
  decorativo?: boolean;
  className?: string;
}) {
  const { svg, proporcion } = VARIANTES[variante];
  const alto = altoFijo ?? ALTURAS[size];
  return (
    <Image
      src={svg}
      alt={decorativo ? '' : 'Larokifarm'}
      width={Math.round(alto * proporcion)}
      height={alto}
      unoptimized
      loading="eager"
      className={cn('shrink-0', className)}
    />
  );
}
