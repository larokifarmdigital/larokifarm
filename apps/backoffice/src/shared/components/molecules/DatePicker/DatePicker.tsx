'use client';

import * as Popover from '@radix-ui/react-popover';
import { useState } from 'react';
import { DayPicker } from 'react-day-picker';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';
import 'react-day-picker/style.css';
import { NavIcon } from '@/shared/components/atoms/NavIcon';
import { enfocarDia } from '@/shared/components/molecules/DateRangePicker';
import { cn } from '@/shared/lib/cn';

function ymd(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function parseYMD(s: string): Date | undefined {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : undefined;
}

export function DatePicker({
  value,
  onChange,
  id,
  desde,
  hasta,
  placeholder = 'Elige el día',
  invalido,
  describedBy,
  disabled,
  className,
}: {
  value: string;
  onChange: (v: string) => void;
  id?: string;
  desde?: string;
  hasta?: string;
  placeholder?: string;
  invalido?: boolean;
  describedBy?: string;
  disabled?: boolean;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const elegido = parseYMD(value);
  const min = desde ? parseYMD(desde) : undefined;
  const max = hasta ? parseYMD(hasta) : undefined;
  const texto = elegido ? format(elegido, "EEE d 'de' MMM 'de' y", { locale: es }) : placeholder;
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>
        <button
          id={id}
          type="button"
          disabled={disabled}
          data-invalido={invalido || undefined}
          aria-describedby={describedBy}
          aria-label={elegido ? undefined : placeholder}
          className={cn(
            'field inline-flex min-w-0 items-center justify-between gap-2 text-left cursor-pointer',
            'data-[state=open]:border-[var(--color-accent)]',
            invalido && 'border-[var(--color-red-ink)]',
            className,
          )}
        >
          <span className={cn('truncate first-letter:uppercase', elegido ? 'text-[var(--color-ink)]' : 'text-[var(--color-muted)]')}>
            {texto}
          </span>
          <NavIcon name="CalendarBlank" size={16} className="shrink-0 text-[var(--color-muted)]" />
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="start"
          sideOffset={6}
          aria-label="Elegir día"
          onOpenAutoFocus={(e) => {
            e.preventDefault();
            enfocarDia(e.currentTarget as HTMLElement);
          }}
          className="z-[60] rounded-lg border border-[var(--color-hairline)] bg-[var(--color-surface)] px-3 pt-3 pb-1 shadow-[var(--shadow-elevated)] outline-none"
        >
          <DayPicker
            mode="single"
            selected={elegido}
            onSelect={(d) => {
              if (!d) return;
              onChange(ymd(d));
              setOpen(false);
            }}
            defaultMonth={elegido ?? min}
            locale={es}
            weekStartsOn={1}
            disabled={[...(min ? [{ before: min }] : []), ...(max ? [{ after: max }] : [])]}
            labels={{
              labelPrevious: () => 'Mes anterior',
              labelNext: () => 'Mes siguiente',
              labelNav: () => 'Cambiar de mes',
              labelGrid: (d: Date) => format(d, "MMMM 'de' y", { locale: es }),
              labelDayButton: (d: Date, m: { today?: boolean; selected?: boolean }) =>
                `${m.today ? 'Hoy, ' : ''}${format(d, "EEEE, d 'de' MMMM 'de' y", { locale: es })}${m.selected ? ', elegido' : ''}`,
            }}
            classNames={{ root: 'rdp-brand' }}
          />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
