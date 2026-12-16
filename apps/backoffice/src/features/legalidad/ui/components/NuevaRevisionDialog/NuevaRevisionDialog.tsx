'use client';

import { useId, useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Button } from '@/shared/components/atoms/Button';
import { Input } from '@/shared/components/atoms/Input';
import { Label } from '@/shared/components/atoms/Label';
import { NavIcon } from '@/shared/components/atoms/NavIcon';
import { Modal, ModalAcciones } from '@/shared/components/molecules/Modal';
import { cn } from '@/shared/lib/cn';
import { crearRevisionAction } from '../../../actions/legalidadActions';
import { PARAM_COMPROBAR } from '../TarjetaComprobacion';

/** Subir el Excel del año: se importan los proveedores (Hoja1) y su razón social (Hoja2). */
export function NuevaRevisionDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const router = useRouter();
  const id = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const elegirRef = useRef<HTMLButtonElement>(null);
  const [archivo, setArchivo] = useState<File | null>(null);
  const [anio, setAnio] = useState(String(new Date().getFullYear()));
  const [errorArchivo, setErrorArchivo] = useState<string | null>(null);
  const [errorAnio, setErrorAnio] = useState<string | null>(null);
  const [errorGeneral, setErrorGeneral] = useState<string | null>(null);
  const [arrastrando, setArrastrando] = useState(false);
  const [guardando, start] = useTransition();

  function reiniciar() {
    setArchivo(null);
    setAnio(String(new Date().getFullYear()));
    setErrorArchivo(null);
    setErrorAnio(null);
    setErrorGeneral(null);
  }

  function elegir(files: FileList | null) {
    if (!files || files.length === 0) return;
    setErrorGeneral(null);
    if (files.length > 1) {
      setErrorArchivo('Sube un solo archivo.');
      return;
    }
    const f = files[0];
    if (!/\.xlsx$/i.test(f.name)) {
      setArchivo(null);
      setErrorArchivo('Sube el Apéndice 12-2 en formato .xlsx.');
      elegirRef.current?.focus();
      return;
    }
    setErrorArchivo(null);
    setArchivo(f);
  }

  function enviar(e: React.FormEvent) {
    e.preventDefault();
    if (!archivo) {
      setErrorArchivo('Elige el Excel del Apéndice 12-2.');
      elegirRef.current?.focus();
      return;
    }
    if (!/^\d{4}$/.test(anio.trim())) {
      setErrorAnio('Escribe el año con 4 cifras.');
      document.getElementById(`${id}-anio`)?.focus();
      return;
    }
    start(async () => {
      const fd = new FormData();
      fd.set('archivo', archivo);
      fd.set('anio', anio.trim());
      const r = await crearRevisionAction(fd);
      if (!r.ok) {
        if (r.campo === 'anio') {
          setErrorAnio(r.error);
          document.getElementById(`${id}-anio`)?.focus();
        } else if (r.campo === 'archivo') {
          setErrorArchivo(r.error);
          setArchivo(null);
        } else setErrorGeneral(r.error);
        return;
      }
      toast.success('Excel importado: empieza la comprobación', {
        description: r.avisos ? `${r.avisos} avisos al importar: los tienes en la revisión.` : undefined,
      });
      onOpenChange(false);
      reiniciar();
      router.push(`/legalidad/${r.id}?${PARAM_COMPROBAR}=1`);
    });
  }

  return (
    <Modal
      open={open}
      onOpenChange={(o) => {
        onOpenChange(o);
        if (!o) reiniciar();
      }}
      title="Nueva revisión"
      description="Sube el Excel del Apéndice 12-2 del año. Se importan los proveedores (Hoja1) y su razón social (Hoja2)."
      maxWidth="md"
      footer={
        <ModalAcciones
          onCancelar={() => onOpenChange(false)}
          textoPrincipal="Subir y comprobar"
          textoEnviando="Subiendo…"
          enviando={guardando}
          form={`${id}-form`}
        />
      }
    >
      <form id={`${id}-form`} onSubmit={enviar} noValidate className="flex flex-col gap-4">
        <input
          ref={inputRef}
          type="file"
          accept=".xlsx"
          className="sr-only"
          tabIndex={-1}
          aria-hidden
          onChange={(e) => {
            elegir(e.target.files);
            e.target.value = '';
          }}
        />

        {archivo ? (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg bg-[var(--color-surface-2)] px-3.5 py-2.5">
            <NavIcon name="FileXls" size={20} className="text-[var(--color-green-ink)]" />
            <span className="min-w-0 flex-1 truncate text-[14.5px] font-medium text-[var(--color-ink)]">{archivo.name}</span>
            <Button type="button" variant="link" className="min-h-11 sm:min-h-0" onClick={() => inputRef.current?.click()}>
              Cambiar archivo
            </Button>
          </div>
        ) : (
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setArrastrando(true);
            }}
            onDragLeave={() => setArrastrando(false)}
            onDrop={(e) => {
              e.preventDefault();
              setArrastrando(false);
              elegir(e.dataTransfer.files);
            }}
            className={cn(
              'flex flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed px-5 py-8 text-center transition-colors',
              arrastrando ? 'border-[var(--color-accent)] bg-[var(--color-accent-soft)]' : 'border-[var(--color-hairline-strong)] bg-[var(--color-surface)]',
            )}
          >
            <p className="hidden sm:block m-0 text-[16px] font-bold text-[var(--color-ink)]">Arrastra aquí el Excel</p>
            <button
              ref={elegirRef}
              type="button"
              aria-describedby={`${id}-ayuda${errorArchivo ? ` ${id}-archivo-error` : ''}`}
              onClick={() => inputRef.current?.click()}
              className="inline-flex w-full sm:w-auto items-center justify-center gap-2 min-h-11 px-6 rounded-md bg-[var(--color-accent)] text-white text-[15px] font-semibold hover:bg-[var(--color-accent-hover)]"
            >
              <NavIcon name="UploadSimple" size={17} />
              {errorArchivo ? 'Elegir otro archivo' : 'Elegir archivo'}
            </button>
            <p id={`${id}-ayuda`} className="m-0 max-w-md text-[13.5px] leading-[1.5] text-[var(--color-muted)]">
              Apéndice 12-2 (.xlsx), hasta 5 MB.
            </p>
          </div>
        )}

        {errorArchivo && (
          <p id={`${id}-archivo-error`} role="alert" className="m-0 rounded-md bg-[var(--color-red-soft)] px-3 py-2 text-[13.5px] text-[var(--color-red-ink)]">
            {errorArchivo}
          </p>
        )}

        <div className="max-w-[10rem]">
          <Label htmlFor={`${id}-anio`} required>
            Año
          </Label>
          <Input
            id={`${id}-anio`}
            inputMode="numeric"
            maxLength={4}
            value={anio}
            invalid={!!errorAnio}
            aria-describedby={errorAnio ? `${id}-anio-error` : undefined}
            onChange={(e) => {
              setAnio(e.target.value.replace(/\D/g, ''));
              setErrorAnio(null);
            }}
          />
          {errorAnio && (
            <p id={`${id}-anio-error`} className="m-0 mt-1.5 text-[13px] text-[var(--color-red-ink)]">
              {errorAnio}
            </p>
          )}
        </div>

        {errorGeneral && (
          <p role="alert" className="m-0 rounded-md bg-[var(--color-red-soft)] px-3 py-2 text-[13.5px] text-[var(--color-red-ink)]">
            {errorGeneral}
          </p>
        )}
      </form>
    </Modal>
  );
}
