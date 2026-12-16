'use client';

import { useId, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Button } from '@/shared/components/atoms/Button';
import { Chip } from '@/shared/components/atoms/Chip';
import { Input } from '@/shared/components/atoms/Input';
import { Label } from '@/shared/components/atoms/Label';
import { Select } from '@/shared/components/atoms/Select';
import { Modal } from '@/shared/components/molecules/Modal';
import { NavIcon } from '@/shared/components/atoms/NavIcon';
import { ENLACE_REGISTRO, ESTADO_LABEL, ESTADO_TONO, REGISTRO_LABEL, type ConsultaFila } from '@/core/legalidad/domain';
import { guardarConsultaAction } from '../../../actions/legalidadActions';

/** Revisar una celda: elegir del registro, escribir el valor o vaciarla. */
export function RevisarConsultaDialog({
  consulta,
  proveedor,
  onClose,
}: {
  consulta: ConsultaFila;
  proveedor: string;
  onClose: () => void;
}) {
  const router = useRouter();
  const id = useId();
  const [valor, setValor] = useState(consulta.valor ?? '');
  const [pendiente, start] = useTransition();
  const opciones = consulta.candidatos
    .filter((c) => c.value)
    .map((c) => ({
      value: c.value,
      label: `${c.value} · ${c.name}`,
      description: [c.province, c.extra].filter(Boolean).join(' · ') || undefined,
    }));
  // Radix Select no admite dos opciones con el mismo valor (varias filas del mismo almacén).
  const unicas = opciones.filter((o, i) => opciones.findIndex((x) => x.value === o.value) === i);

  function guardar(v: string | null) {
    start(async () => {
      const r = await guardarConsultaAction(consulta.id, v);
      if (!r.ok) {
        toast.error(r.error);
        return;
      }
      toast.success(v ? 'Celda guardada' : 'Celda vaciada');
      router.refresh();
      onClose();
    });
  }

  return (
    <Modal
      open
      onOpenChange={(o) => !o && onClose()}
      title={`${REGISTRO_LABEL[consulta.registro]} · ${proveedor}`}
      maxWidth="md"
      footer={
        <div className="flex w-full flex-wrap gap-2 sm:justify-between">
          <Button type="button" variant="ghost" disabled={pendiente} onClick={() => guardar(null)} className="flex-1 sm:flex-none">
            Vaciar
          </Button>
          <div className="flex flex-1 gap-2 sm:flex-none">
            <Button type="button" variant="secondary" disabled={pendiente} onClick={onClose} className="flex-1 sm:flex-none">
              Cancelar
            </Button>
            <Button type="submit" form={`${id}-form`} variant="accent" disabled={pendiente} className="flex-1 sm:flex-none">
              {pendiente ? 'Guardando…' : 'Guardar'}
            </Button>
          </div>
        </div>
      }
    >
      <form
        id={`${id}-form`}
        noValidate
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          guardar(valor.trim() || null);
        }}
      >
        <div className="flex flex-col gap-1.5 text-[14px] text-[var(--color-ink-2)]">
          <span className="inline-flex flex-wrap items-center gap-2">
            <Chip tone={ESTADO_TONO[consulta.estado]}>{ESTADO_LABEL[consulta.estado]}</Chip>
            {consulta.editadaAMano && <span className="text-[13px] text-[var(--color-muted)]">Editado a mano</span>}
          </span>
          {consulta.nombreEncontrado && (
            <p className="m-0">
              En el registro: <span className="font-medium text-[var(--color-ink)]">{consulta.nombreEncontrado}</span>
            </p>
          )}
          {consulta.nota && <p className="m-0 text-[var(--color-yellow-ink)]">{consulta.nota}</p>}
          {consulta.error && <p className="m-0 text-[var(--color-red-ink)]">{consulta.error}</p>}
          {ENLACE_REGISTRO[consulta.registro] && (
            <a
              href={ENLACE_REGISTRO[consulta.registro]!.url}
              target="_blank"
              rel="noopener noreferrer"
              className="-mx-2 inline-flex min-h-11 sm:min-h-8 w-fit items-center gap-1.5 rounded-md px-2 font-medium text-[var(--color-accent)] underline-offset-2 hover:underline"
            >
              Comprobar en {ENLACE_REGISTRO[consulta.registro]!.web}
              <NavIcon name="ArrowSquareOut" size={14} className="shrink-0" />
              <span className="sr-only">(se abre en otra pestaña)</span>
            </a>
          )}
        </div>

        {unicas.length > 0 && (
          <div>
            <Label htmlFor={`${id}-registro`}>Elegir del registro</Label>
            <Select
              id={`${id}-registro`}
              placeholder="Elegir del registro…"
              value={unicas.some((o) => o.value === valor) ? valor : ''}
              onValueChange={(v) => v && setValor(v)}
              options={unicas}
            />
          </div>
        )}

        <div>
          <Label htmlFor={`${id}-valor`}>Valor de la celda</Label>
          <Input
            id={`${id}-valor`}
            className="font-mono-tabular"
            value={valor}
            maxLength={500}
            placeholder="Valor de la celda"
            onChange={(e) => setValor(e.target.value)}
          />
        </div>
      </form>
    </Modal>
  );
}
