import type { Metadata } from 'next';
import localFont from 'next/font/local';
import { Toaster } from 'sonner';
import * as Tooltip from '@radix-ui/react-tooltip';
import './globals.css';

const gilroy = localFont({
  src: [
    { path: '../assets/fonts/Gilroy-Regular.ttf', weight: '100 600', style: 'normal' },
    { path: '../assets/fonts/Gilroy-Black.ttf', weight: '700 900', style: 'normal' },
  ],
  variable: '--font-sans-family',
  display: 'swap',
});

// En el repo y no con next/font/google: la descarga al compilar tumbaba los despliegues.
const geistMono = localFont({
  src: '../assets/fonts/GeistMono-Variable.woff2',
  variable: '--font-mono-family',
  weight: '100 900',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'larokifarm · Backoffice',
  description: 'Gestión de contenido y operaciones del ecosistema larokifarm.',
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" className={`${gilroy.variable} ${geistMono.variable}`}>
      <body>
        <a href="#main" className="skip-link">
          Ir al contenido principal
        </a>
        <Tooltip.Provider delayDuration={200} skipDelayDuration={100}>
          {children}
        </Tooltip.Provider>
        <Toaster
          position="bottom-right"
          // Por encima de las barras de acción fijas (conciliador, editor)
          offset={{ bottom: 96 }}
          mobileOffset={{ bottom: 96 }}
          toastOptions={{
            classNames: { actionButton: '!min-h-11 !px-4 !text-[14px]' },
            style: {
              background: 'var(--color-surface)',
              color: 'var(--color-ink)',
              border: '1px solid var(--color-hairline)',
              borderRadius: 'var(--radius-md)',
              fontFamily: 'var(--font-sans)',
            },
          }}
        />
      </body>
    </html>
  );
}
