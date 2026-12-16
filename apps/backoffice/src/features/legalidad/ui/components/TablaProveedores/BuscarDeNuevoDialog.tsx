'use client';

import { useId, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Input } from '@/shared/components/atoms/Input';
import { Label } from '@/shared/components/atoms/Label';
import { Modal, ModalAcciones } from '@/shared/components/molecules/Modal';
import type { ProveedorFila } from '@/core/legalidad/domain';
import { buscarDeNuevoAction } from '../../../actions/legalidadActions';
import { EVENTO_COMPROBAR } from '../TarjetaComprobacion';

/** Cambiar la palabra de búsqueda y repetir (útil para abreviaturas: «ANOTA», «LCN»…). */
export function BuscarDeNuevoDialog({ proveedor, onClose }: { proveedor: ProveedorFila; onClose: () => void }) {
  const router = useRouter();
  const id = useId();
  const [busqueda, setBusqueda] = useState(proveedor.busqueda);
  const [error, setError] = useState<string | null>(null);
  const [pendiente, start] = useTransition();

  function enviar(e: React.FormEvent) {
    e.preventDefault();
    if (busqueda.trim().length < 2) {
      setError('Escribe al menos 2 letras');
      document.getElementById(`${id}-busqueda`)?.focus();
      return;
    }
    start(async () => {
      const r = await buscarDeNuevoAction(proveedor.id, busqueda);
      if (!r.ok) {
        setError(r.error);
        return;
      }
      toast.success(`Buscando «${busqueda.trim()}» otra vez`);
      onClose();
      router.refresh();
      window.dispatchEvent(new Event(EVENTO_COMPROBAR));
    });
  }

  return (
    <Modal
      open
      onOpenChange={(o) => !o && onClose()}
      title={`Volver a buscar ${proveedor.nombre}`}
      description="Las celdas que hayas editado a mano no se tocan."
      maxWidth="sm"
      footer={<ModalAcciones onCancelar={onClose} textoPrincipal="Volver a buscar" textoEnviando="Buscando…" enviando={pendiente} form={`${id}-form`} />}
    >
      <form id={`${id}-form`} onSubmit={enviar} noValidate>
        <Label htmlFor={`${id}-busqueda`} required>
          Palabra que se busca en los registros
        </Label>
        <Input
          id={`${id}-busqueda`}
          value={busqueda}
          maxLength={80}
          invalid={!!error}
          aria-describedby={`${id}-ayuda${error ? ` ${id}-error` : ''}`}
          onChange={(e) => {
            setBusqueda(e.target.value);
            setError(null);
          }}
        />
        <p id={`${id}-ayuda`} className="m-0 mt-1.5 text-[13px] text-[var(--color-muted)]">
          Los registros buscan nombres que contengan esta palabra. Útil para abreviaturas: «ANOTA», «LCN»…
        </p>
        {error && (
          <p id={`${id}-error`} className="m-0 mt-1.5 text-[13px] text-[var(--color-red-ink)]">
            {error}
          </p>
        )}
      </form>
    </Modal>
  );
}
