'use client';

import { useEffect, useId, useRef, useState, useTransition, type ReactNode } from 'react';
import {
  ANTELACION_POR_DEFECTO,
  BOTON_LABEL,
  BOTON_TIPOS,
  DESCRIPCION_MAX,
  NOMBRE_DIA_SEMANA,
  NOMBRE_MES,
  NOMBRE_ORDINAL,
  TITULO_MAX,
  ahoraMadrid,
  avisos as calcularAvisos,
  describirRegla,
  edicionDeFijo,
  esBotonTipo,
  fechaLarga,
  proximaEdicion,
  sumarDias,
  type BotonTipo,
  type Problema,
  type ReglaFecha,
} from '@/core/eventos/domain';
import { Button } from '@/shared/components/atoms/Button';
import { Label } from '@/shared/components/atoms/Label';
import { NavIcon } from '@/shared/components/atoms/NavIcon';
import { OpcionEleccion } from '@/shared/components/atoms/OpcionEleccion';
import { Select } from '@/shared/components/atoms/Select';
import { Switch } from '@/shared/components/atoms/Switch';
import { DatePicker } from '@/shared/components/molecules/DatePicker';
import { Modal } from '@/shared/components/molecules/Modal';
import { TimePicker } from '@/shared/components/molecules/TimePicker';
import { prepareImageUpload } from '@/shared/lib/prepareImageUpload';
import { cn } from '@/shared/lib/cn';
import { guardarEventoAction, guardarFijoAction, subirImagenEventoAction } from '../../../actions/eventosActions';
import type { EventoVista, FarmaciaVista, FijoVista } from '../../lib/vista';
import { textoPublicacion } from '../../lib/textos';
import { VistaPreviaEvento } from '../VistaPreviaEvento';

export type Inicial = { tipo: 'evento'; evento?: EventoVista } | { tipo: 'fijo'; fijo?: FijoVista };

type Form = {
  repite: boolean;
  titulo: string;
  descripcion: string;
  imagen: { id: string; url: string } | null;
  botonTipo: BotonTipo | '';
  botonUrl: string;
  todoElDia: boolean;
  fechaInicio: string;
  horaInicio: string;
  fechaFin: string;
  horaFin: string;
  cuando: 'ahora' | 'programar';
  publicarFecha: string;
  conHora: boolean;
  publicarHora: string;
  tipoFecha: ReglaFecha['tipo'];
  mes: number;
  dia: number;
  ordinal: number;
  diaSemana: number;
  duracionDias: number;
  antelacionDias: number;
};

function formInicial(i: Inicial): Form {
  const base: Form = {
    repite: i.tipo === 'fijo',
    titulo: '',
    descripcion: '',
    imagen: null,
    botonTipo: '',
    botonUrl: '',
    todoElDia: false,
    fechaInicio: '',
    horaInicio: '10:00',
    fechaFin: '',
    horaFin: '14:00',
    cuando: 'ahora',
    publicarFecha: '',
    conHora: false,
    publicarHora: '08:00',
    tipoFecha: 'DIA_FIJO',
    mes: 1,
    dia: 1,
    ordinal: 1,
    diaSemana: 7,
    duracionDias: 1,
    antelacionDias: ANTELACION_POR_DEFECTO,
  };
  if (i.tipo === 'evento' && i.evento) {
    const e = i.evento;
    return {
      ...base,
      titulo: e.titulo,
      descripcion: e.descripcion,
      imagen: e.imagenId && e.imagenUrl ? { id: e.imagenId, url: e.imagenUrl } : null,
      botonTipo: e.botonTipo ?? '',
      botonUrl: e.botonUrl ?? '',
      todoElDia: e.todoElDia,
      fechaInicio: e.fechaInicio ?? '',
      horaInicio: e.horaInicio ?? base.horaInicio,
      fechaFin: e.fechaFin && e.fechaFin !== e.fechaInicio ? e.fechaFin : '',
      horaFin: e.horaFin ?? base.horaFin,
      cuando: e.publicarFecha ? 'programar' : 'ahora',
      publicarFecha: e.publicarFecha ?? '',
      conHora: !!e.publicarHora,
      publicarHora: e.publicarHora ?? '08:00',
    };
  }
  if (i.tipo === 'fijo' && i.fijo) {
    const f = i.fijo;
    return {
      ...base,
      titulo: f.titulo,
      descripcion: f.descripcion,
      imagen: f.imagenId && f.imagenUrl ? { id: f.imagenId, url: f.imagenUrl } : null,
      botonTipo: f.botonTipo ?? '',
      botonUrl: f.botonUrl ?? '',
      todoElDia: f.todoElDia,
      horaInicio: f.horaInicio ?? base.horaInicio,
      horaFin: f.horaFin ?? base.horaFin,
      conHora: !!f.horaPublicacion,
      publicarHora: f.horaPublicacion ?? '08:00',
      tipoFecha: f.regla.tipo,
      mes: f.regla.mes,
      dia: f.regla.tipo === 'DIA_FIJO' ? f.regla.dia : 1,
      ordinal: f.regla.tipo === 'DIA_SEMANA' ? f.regla.ordinal : 1,
      diaSemana: f.regla.tipo === 'DIA_SEMANA' ? f.regla.diaSemana : 7,
      duracionDias: f.duracionDias,
      antelacionDias: f.antelacionDias,
    };
  }
  return base;
}

function regla(f: Form): ReglaFecha {
  return f.tipoFecha === 'DIA_FIJO'
    ? { tipo: 'DIA_FIJO', mes: f.mes, dia: f.dia }
    : { tipo: 'DIA_SEMANA', mes: f.mes, ordinal: f.ordinal, diaSemana: f.diaSemana };
}

function edicionFijo(f: Form, ultimoAnioCreado: number | null) {
  const r = regla(f);
  const p = proximaEdicion({ regla: r, duracionDias: f.duracionDias, antelacionDias: f.antelacionDias, ultimoAnioCreado });
  return edicionDeFijo({ regla: r, duracionDias: f.duracionDias, antelacionDias: f.antelacionDias }, p.anio);
}

const opciones = (n: number, desde = 1) => Array.from({ length: n }, (_, i) => ({ value: String(i + desde), label: String(i + desde) }));

export function EventoDialog({
  open,
  onOpenChange,
  farmacia,
  inicial,
  onGuardado,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  farmacia: FarmaciaVista;
  inicial: Inicial;
  onGuardado: (mensaje: string, avisos?: string[]) => void;
}) {
  const uid = useId();
  const id = (k: string) => `${uid}-${k}`;
  const [f, setF] = useState<Form>(() => formInicial(inicial));
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [errorGeneral, setErrorGeneral] = useState<string | null>(null);
  const [enviando, startEnviar] = useTransition();
  const [subiendo, setSubiendo] = useState(false);
  const archivo = useRef<HTMLInputElement>(null);
  const [enfocarError, setEnfocarError] = useState(0);
  // Tras pintar los errores (no antes): el foco va al primer campo marcado.
  useEffect(() => {
    if (!enfocarError) return;
    cuerpo.current?.querySelector<HTMLElement>('[aria-invalid="true"], [data-invalido="true"]')?.focus();
  }, [enfocarError]);
  const cuerpo = useRef<HTMLDivElement>(null);

  const evento = inicial.tipo === 'evento' ? inicial.evento : undefined;
  const fijo = inicial.tipo === 'fijo' ? inicial.fijo : undefined;
  const nuevo = !evento && !fijo;
  const esFijo = f.repite;
  const publicado = evento?.estado === 'PUBLICADO';
  const hoy = ahoraMadrid().fecha;

  const set = <K extends keyof Form>(k: K, v: Form[K]) => {
    setF((p) => ({ ...p, [k]: v }));
    setErrores((p) => {
      if (!p[k as string]) return p;
      const resto = { ...p };
      delete resto[k as string];
      return resto;
    });
  };

  const edicion = esFijo ? edicionFijo(f, fijo?.ultimoAnioCreado ?? null) : null;

  const fechasPrevia = esFijo
    ? { fechaInicio: edicion?.fechaInicio ?? null, fechaFin: edicion?.fechaFin ?? null }
    : { fechaInicio: f.fechaInicio || null, fechaFin: f.fechaFin || f.fechaInicio || null };

  const avisos = calcularAvisos({
    titulo: f.titulo,
    descripcion: f.descripcion,
    ...(!esFijo && f.cuando === 'programar' ? { publicarFecha: f.publicarFecha, publicarHora: f.conHora ? f.publicarHora : null } : {}),
  });

  function mostrarProblemas(ps: Problema[]) {
    const mapa: Record<string, string> = {};
    for (const p of ps) mapa[p.campo] ??= p.mensaje;
    setErrores(mapa);
    setEnfocarError((n) => n + 1);
  }

  async function subirFoto(file: File) {
    const prep = await prepareImageUpload(file);
    if (!prep.ok) {
      setErrores((p) => ({ ...p, imagen: prep.error }));
      return;
    }
    setSubiendo(true);
    const fd = new FormData();
    fd.set('businessId', farmacia.id);
    fd.set('archivo', prep.file);
    const r = await subirImagenEventoAction(fd);
    setSubiendo(false);
    if (r.ok && r.data) set('imagen', r.data);
    else setErrores((p) => ({ ...p, imagen: (!r.ok && r.error) || 'No se ha podido subir la foto.' }));
  }

  function enviar(accion: 'borrador' | 'principal') {
    if (enviando || subiendo) return;
    setErrorGeneral(null);
    startEnviar(async () => {
      const boton = f.botonTipo || null;
      if (esFijo) {
        const r = await guardarFijoAction({
          id: fijo?.id ?? null,
          businessId: farmacia.id,
          esperado: fijo?.updatedAt ?? null,
          datos: {
            titulo: f.titulo,
            descripcion: f.descripcion,
            imagenId: f.imagen?.id ?? null,
            botonTipo: boton,
            botonUrl: f.botonUrl,
            regla: regla(f),
            todoElDia: f.todoElDia,
            horaInicio: f.todoElDia ? null : f.horaInicio,
            horaFin: f.todoElDia ? null : f.horaFin,
            duracionDias: f.duracionDias,
            antelacionDias: f.antelacionDias,
            horaPublicacion: f.conHora ? f.publicarHora : null,
            activo: accion === 'principal',
          },
        });
        if (!r.ok) {
          if (r.problemas) mostrarProblemas(r.problemas);
          else setErrorGeneral(r.error ?? 'No se ha podido guardar.');
          return;
        }
        const d = r.data!;
        onGuardado(
          accion === 'principal'
            ? d.creados
              ? 'Evento fijo guardado. Ya se ha creado el de este año.'
              : `Evento fijo guardado. El próximo será el ${fechaLarga(d.primera)}.`
            : 'Evento fijo guardado sin activar.',
          r.avisos,
        );
        return;
      }
      const r = await guardarEventoAction({
        id: evento?.id ?? null,
        businessId: farmacia.id,
        esperado: evento?.updatedAt ?? null,
        accion: accion === 'borrador' ? 'borrador' : publicado || f.cuando === 'ahora' ? 'publicar' : 'programar',
        datos: {
          titulo: f.titulo,
          descripcion: f.descripcion,
          imagenId: f.imagen?.id ?? null,
          botonTipo: boton,
          botonUrl: f.botonUrl,
          todoElDia: f.todoElDia,
          fechaInicio: f.fechaInicio || null,
          fechaFin: f.fechaFin || null,
          horaInicio: f.horaInicio,
          horaFin: f.horaFin,
          publicarFecha: f.cuando === 'programar' ? f.publicarFecha || null : null,
          publicarHora: f.cuando === 'programar' && f.conHora ? f.publicarHora : null,
        },
      });
      if (!r.ok) {
        if (r.problemas) mostrarProblemas(r.problemas);
        else setErrorGeneral(r.error ?? 'No se ha podido guardar.');
        return;
      }
      const e = r.data!;
      const msg =
        accion === 'borrador'
          ? 'Borrador guardado. No se ha publicado en ningún sitio.'
          : e.estado === 'PROGRAMADO'
            ? `Programado: sale en Google el ${textoPublicacion(e.publicarFecha, e.publicarHora)}.`
            : e.estado === 'ERROR'
              ? `Guardado, pero no se ha podido publicar: ${e.error}`
              : e.estado === 'RECHAZADO'
                ? 'Google ha rechazado el evento. Revisa el texto y vuelve a enviarlo.'
                : 'Enviado a Google. Suele tardar unos minutos en aparecer.';
      onGuardado(msg, r.avisos);
    });
  }

  const textoPrincipal = esFijo
    ? 'Guardar evento fijo'
    : publicado
      ? 'Guardar y enviar a Google'
      : f.cuando === 'ahora'
        ? 'Publicar en Google'
        : 'Programar';
  const sinFicha = !farmacia.conFicha;

  const titulo = fijo ? 'Evento fijo' : evento ? (publicado ? 'Editar evento publicado' : 'Editar evento') : 'Nuevo evento';
  const err = (k: string, extra?: string) => {
    const describedBy = [errores[k] ? id(`${k}-error`) : null, extra].filter(Boolean).join(' ') || undefined;
    return { ...(errores[k] ? { 'aria-invalid': true as const } : {}), 'aria-describedby': describedBy };
  };

  return (
    <Modal
      open={open}
      onOpenChange={(v) => !enviando && onOpenChange(v)}
      title={titulo}
      description={`${farmacia.nombre} · Se publica en su ficha de Google Maps y en su web.`}
      maxWidth="xl"
      footer={
        <div className="flex w-full flex-col gap-2 sm:flex-row-reverse sm:items-center">
          {/* aria-disabled (no disabled) mientras guarda: el foco no se pierde a <body>. */}
          <Button
            type="button"
            variant="accent"
            aria-disabled={enviando || subiendo || undefined}
            className="aria-disabled:cursor-wait aria-disabled:opacity-55"
            disabled={sinFicha && !esFijo}
            onClick={() => enviar('principal')}
          >
            {enviando ? 'Guardando…' : textoPrincipal}
          </Button>
          {!publicado && (
            <Button type="button" variant="secondary" aria-disabled={enviando || subiendo || undefined}
            className="aria-disabled:cursor-wait aria-disabled:opacity-55" onClick={() => enviar('borrador')}>
              {esFijo ? 'Guardar sin activar' : 'Guardar borrador'}
            </Button>
          )}
          <p role="status" className="sr-only">
            {Object.keys(errores).length
              ? `Hay ${Object.keys(errores).length === 1 ? 'un campo' : `${Object.keys(errores).length} campos`} por corregir: ${Object.values(errores)[0]}`
              : ''}
          </p>
        </div>
      }
    >
      <div ref={cuerpo} className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex min-w-0 flex-col gap-5">
          {sinFicha && (
            <Aviso tono="ambar">
              Esta farmacia no tiene su ficha de Google enlazada: puedes preparar borradores, pero no publicar.
            </Aviso>
          )}
          {errorGeneral && (
            <Aviso tono="rojo" rol="alert">
              {errorGeneral}
            </Aviso>
          )}

          {nuevo && (
            <fieldset className="m-0 flex min-w-0 flex-col gap-1 border-0 p-0">
              <legend className="float-left mb-1 w-full p-0 text-[14.5px] font-semibold text-[var(--color-ink)]">¿Qué tipo de evento es?</legend>
              <OpcionEleccion
                tipo="radio"
                name={id('repite')}
                marcado={!f.repite}
                onChange={() => set('repite', false)}
                titulo="Una sola vez"
                descripcion="Eliges el día en el calendario (por ejemplo, el 20 de diciembre de este año)."
              />
              <OpcionEleccion
                tipo="radio"
                name={id('repite')}
                marcado={f.repite}
                onChange={() => set('repite', true)}
                titulo="Se repite cada año"
                descripcion="Lo guardas una vez y cada año se crea y se publica solo (por ejemplo, el primer domingo de mayo)."
              />
            </fieldset>
          )}

          <div className="flex flex-col gap-1.5">
            <Label htmlFor={id('titulo')} required>
              Título
            </Label>
            <input
              id={id('titulo')}
              className="field"
              data-autofocus
              value={f.titulo}
              maxLength={TITULO_MAX + 20}
              onChange={(e) => set('titulo', e.target.value)}
              {...err('titulo', id('titulo-contador'))}
            />
            <Contador id={id('titulo-contador')} n={f.titulo.trim().length} max={TITULO_MAX} />
            <Error id={id('titulo-error')} texto={errores.titulo} />
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor={id('descripcion')}>Descripción</Label>
            <textarea
              id={id('descripcion')}
              className="field min-h-28 py-2"
              value={f.descripcion}
              onChange={(e) => set('descripcion', e.target.value)}
              {...err('descripcion', id('descripcion-contador'))}
            />
            <Contador id={id('descripcion-contador')} n={f.descripcion.length} max={DESCRIPCION_MAX} />
            <Error id={id('descripcion-error')} texto={errores.descripcion} />
          </div>

          <div className="flex flex-col gap-1.5">
            <span className="label" id={id('foto')}>
              Foto <span className="font-normal text-[var(--color-muted)]">(opcional)</span>
            </span>
            <div className="flex flex-wrap items-center gap-3">
              {f.imagen && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={f.imagen.url} alt="Foto del evento" className="h-16 w-24 rounded-[var(--radius-sm)] object-cover" />
              )}
              <input
                ref={archivo}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="sr-only"
                tabIndex={-1}
                aria-hidden
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (file) void subirFoto(file);
                }}
              />
              <Button type="button" variant="secondary" disabled={subiendo} aria-describedby={id('foto')} onClick={() => archivo.current?.click()}>
                <NavIcon name="UploadSimple" size={16} />
                {subiendo ? 'Subiendo…' : f.imagen ? 'Cambiar foto' : 'Añadir foto'}
              </Button>
              {f.imagen && (
                <Button type="button" variant="ghost" onClick={() => set('imagen', null)}>
                  Quitar
                </Button>
              )}
            </div>
            <p className="m-0 text-[12.5px] text-[var(--color-muted)]">JPG, PNG o WebP. Mejor apaisada, de al menos 1200 × 900 px.</p>
            <Error id={id('imagen-error')} texto={errores.imagen} />
          </div>

          <fieldset className="m-0 flex min-w-0 flex-col gap-3 border-0 border-t border-[var(--color-hairline)] p-0 pt-5">
            <legend className="float-left mb-1 w-full p-0 text-[14.5px] font-semibold text-[var(--color-ink)]">Cuándo es</legend>
            {esFijo && (
              <div className="flex flex-col gap-3">
                <div className="flex flex-col gap-2" role="radiogroup" aria-label="Tipo de fecha">
                  <OpcionEleccion tipo="radio" name={id('tipo')} marcado={f.tipoFecha === 'DIA_FIJO'} onChange={() => set('tipoFecha', 'DIA_FIJO')} titulo="El mismo día cada año" descripcion="Ej.: 15 de octubre" />
                  <OpcionEleccion tipo="radio" name={id('tipo')} marcado={f.tipoFecha === 'DIA_SEMANA'} onChange={() => set('tipoFecha', 'DIA_SEMANA')} titulo="Un día de la semana del mes" descripcion="Ej.: primer domingo de mayo" />
                </div>
                <div className="flex flex-wrap items-end gap-2">
                  {f.tipoFecha === 'DIA_FIJO' ? (
                    <Campo etiqueta="Día" htmlFor={id('dia')} className="w-24">
                      <Select id={id('dia')} options={opciones(31)} value={String(f.dia)} onValueChange={(v) => set('dia', +v)} aria-invalid={!!errores.dia} />
                    </Campo>
                  ) : (
                    <>
                      <Campo etiqueta="Cuál" htmlFor={id('ordinal')} className="w-32">
                        <Select
                          id={id('ordinal')}
                          options={[1, 2, 3, 4, -1].map((o) => ({ value: String(o), label: NOMBRE_ORDINAL[o] }))}
                          value={String(f.ordinal)}
                          onValueChange={(v) => set('ordinal', +v)}
                        />
                      </Campo>
                      <Campo etiqueta="Día de la semana" htmlFor={id('diaSemana')} className="w-40">
                        <Select
                          id={id('diaSemana')}
                          options={NOMBRE_DIA_SEMANA.map((d, i) => ({ value: String(i + 1), label: d }))}
                          value={String(f.diaSemana)}
                          onValueChange={(v) => set('diaSemana', +v)}
                        />
                      </Campo>
                    </>
                  )}
                  <Campo etiqueta="Mes" htmlFor={id('mes')} className="w-40">
                    <Select id={id('mes')} options={NOMBRE_MES.map((m, i) => ({ value: String(i + 1), label: m }))} value={String(f.mes)} onValueChange={(v) => set('mes', +v)} />
                  </Campo>
                  <Campo etiqueta="Dura" htmlFor={id('duracion')} className="w-32">
                    <Select
                      id={id('duracion')}
                      options={Array.from({ length: 14 }, (_, i) => ({ value: String(i + 1), label: i === 0 ? '1 día' : `${i + 1} días` }))}
                      value={String(f.duracionDias)}
                      onValueChange={(v) => set('duracionDias', +v)}
                    />
                  </Campo>
                </div>
                <Error id={id('dia-error')} texto={errores.dia ?? errores.mes ?? errores.ordinal ?? errores.diaSemana} />
                <p className="m-0 text-[13px] text-[var(--color-muted)]" aria-live="polite">
                  Cada año: {describirRegla(regla(f))}.
                  {edicion && ` El próximo: ${fechaLarga(edicion.fechaInicio)}.`}
                  {f.mes === 2 && f.dia === 29 && f.tipoFecha === 'DIA_FIJO' && ' Los años que no son bisiestos, el 28.'}
                </p>
              </div>
            )}

            <div className="flex items-center gap-3">
              <Switch id={id('todoElDia')} aria-label="Todo el día" checked={f.todoElDia} onCheckedChange={(v) => set('todoElDia', v)} />
              <label htmlFor={id('todoElDia')} className="text-[14.5px] text-[var(--color-ink)]">
                Todo el día
              </label>
            </div>

            {!esFijo && (
              <div className="grid gap-3 sm:grid-cols-2">
                <Campo etiqueta="Empieza" htmlFor={id('fechaInicio')} requerido>
                  <div className="flex gap-2">
                    <DatePicker
                      id={id('fechaInicio')}
                      value={f.fechaInicio}
                      desde={hoy}
                      onChange={(v) => {
                        set('fechaInicio', v);
                        if (f.fechaFin && f.fechaFin < v) set('fechaFin', '');
                        if (f.cuando === 'programar' && !f.publicarFecha) {
                          const p = sumarDias(v, -ANTELACION_POR_DEFECTO);
                          set('publicarFecha', p < hoy ? hoy : p);
                        }
                      }}
                      invalido={!!errores.fechaInicio}
                      describedBy={errores.fechaInicio ? id('fechaInicio-error') : undefined}
                      className="flex-1"
                    />
                    {!f.todoElDia && <TimePicker value={f.horaInicio} onChange={(v) => set('horaInicio', v)} ariaLabel={`Hora de inicio ${f.horaInicio}`} />}
                  </div>
                  <Error id={id('fechaInicio-error')} texto={errores.fechaInicio ?? errores.horaInicio} />
                </Campo>
                <Campo etiqueta="Termina" htmlFor={id('fechaFin')}>
                  <div className="flex gap-2">
                    <DatePicker
                      id={id('fechaFin')}
                      value={f.fechaFin}
                      desde={f.fechaInicio || hoy}
                      placeholder="El mismo día"
                      onChange={(v) => set('fechaFin', v === f.fechaInicio ? '' : v)}
                      invalido={!!errores.fechaFin}
                      describedBy={errores.fechaFin ? id('fechaFin-error') : undefined}
                      className="flex-1"
                    />
                    {!f.todoElDia && <TimePicker value={f.horaFin} onChange={(v) => set('horaFin', v)} ariaLabel={`Hora de fin ${f.horaFin}`} />}
                  </div>
                  <Error id={id('fechaFin-error')} texto={errores.fechaFin ?? errores.horaFin} />
                </Campo>
              </div>
            )}

            {esFijo && !f.todoElDia && (
              <div className="flex flex-wrap gap-3">
                <Campo etiqueta="De" htmlFor={id('hi')}>
                  <TimePicker value={f.horaInicio} onChange={(v) => set('horaInicio', v)} ariaLabel={`Hora de inicio ${f.horaInicio}`} />
                </Campo>
                <Campo etiqueta="A" htmlFor={id('hf')}>
                  <TimePicker value={f.horaFin} onChange={(v) => set('horaFin', v)} ariaLabel={`Hora de fin ${f.horaFin}`} />
                </Campo>
                <Error id={id('horaFin-error')} texto={errores.horaInicio ?? errores.horaFin} />
              </div>
            )}
          </fieldset>

          <fieldset className="m-0 flex min-w-0 flex-col gap-3 border-0 border-t border-[var(--color-hairline)] p-0 pt-5">
            <legend className="float-left mb-1 w-full p-0 text-[14.5px] font-semibold text-[var(--color-ink)]">Botón</legend>
            <div className="grid gap-3 sm:grid-cols-[200px_minmax(0,1fr)]">
              <Campo etiqueta="Tipo" htmlFor={id('botonTipo')}>
                <Select
                  id={id('botonTipo')}
                  options={[{ value: '', label: 'Sin botón' }, ...BOTON_TIPOS.map((t) => ({ value: t, label: BOTON_LABEL[t] }))]}
                  value={f.botonTipo}
                  onValueChange={(v) => set('botonTipo', esBotonTipo(v) ? v : '')}
                />
              </Campo>
              {f.botonTipo && f.botonTipo !== 'CALL' && (
                <Campo etiqueta="Enlace" htmlFor={id('botonUrl')} requerido>
                  <input
                    id={id('botonUrl')}
                    className="field"
                    type="url"
                    inputMode="url"
                    placeholder="https://"
                    value={f.botonUrl}
                    onChange={(e) => set('botonUrl', e.target.value)}
                    {...err('botonUrl')}
                  />
                  <Error id={id('botonUrl-error')} texto={errores.botonUrl} />
                </Campo>
              )}
              {f.botonTipo === 'CALL' && (
                <p className="m-0 self-end pb-2 text-[13px] text-[var(--color-muted)]">Llama al teléfono de la ficha de Google.</p>
              )}
            </div>
          </fieldset>

          {!publicado && (
            <fieldset className="m-0 flex min-w-0 flex-col gap-3 border-0 border-t border-[var(--color-hairline)] p-0 pt-5">
              <legend className="float-left mb-1 w-full p-0 text-[14.5px] font-semibold text-[var(--color-ink)]">Cuándo sale en Google</legend>
              {esFijo ? (
                <>
                  <div className="flex flex-wrap items-end gap-3">
                    <Campo etiqueta="Días antes del evento" htmlFor={id('antelacion')} className="w-44">
                      <input
                        id={id('antelacion')}
                        className="field"
                        type="number"
                        min={0}
                        max={90}
                        value={f.antelacionDias}
                        onChange={(e) => set('antelacionDias', Math.max(0, Math.min(90, Number(e.target.value) || 0)))}
                        {...err('antelacionDias')}
                      />
                    </Campo>
                    <HoraOpcional f={f} set={set} id={id} />
                  </div>
                  <Error id={id('antelacionDias-error')} texto={errores.antelacionDias} />
                  {edicion && (
                    <p className="m-0 text-[13px] text-[var(--color-muted)]" aria-live="polite">
                      El próximo saldrá en Google el {textoPublicacion(edicion.fechaCreacion, f.conHora ? f.publicarHora : null)}
                      {edicion.fechaCreacion < hoy ? ' (en cuanto lo actives, porque esa fecha ya ha pasado)' : ''}.
                    </p>
                  )}
                </>
              ) : (
                <>
                  <div className="flex flex-col gap-1" role="radiogroup" aria-label="Cuándo sale en Google">
                    <OpcionEleccion tipo="radio" name={id('cuando')} marcado={f.cuando === 'ahora'} onChange={() => set('cuando', 'ahora')} titulo="Ahora" />
                    <OpcionEleccion
                      tipo="radio"
                      name={id('cuando')}
                      marcado={f.cuando === 'programar'}
                      onChange={() => {
                        set('cuando', 'programar');
                        if (!f.publicarFecha) {
                          const p = f.fechaInicio ? sumarDias(f.fechaInicio, -ANTELACION_POR_DEFECTO) : hoy;
                          set('publicarFecha', p < hoy ? hoy : p);
                        }
                      }}
                      titulo="Programar"
                      descripcion={`Elige el día. Por defecto, ${ANTELACION_POR_DEFECTO} días antes del evento.`}
                    />
                  </div>
                  {f.cuando === 'programar' && (
                    <div className="flex flex-wrap items-end gap-3">
                      <Campo etiqueta="Día" htmlFor={id('publicarFecha')} className="w-60">
                        <DatePicker
                          id={id('publicarFecha')}
                          value={f.publicarFecha}
                          desde={hoy}
                          hasta={f.fechaFin || f.fechaInicio || undefined}
                          onChange={(v) => set('publicarFecha', v)}
                          invalido={!!errores.publicarFecha}
                          describedBy={errores.publicarFecha ? id('publicarFecha-error') : undefined}
                        />
                      </Campo>
                      <HoraOpcional f={f} set={set} id={id} />
                    </div>
                  )}
                  {f.cuando === 'programar' && <Error id={id('publicarFecha-error')} texto={errores.publicarFecha ?? errores.publicarHora} />}
                </>
              )}
            </fieldset>
          )}

          {avisos.length > 0 && (
            <Aviso tono="ambar">
              <ul className="m-0 list-none p-0">
                {avisos.map((a) => (
                  <li key={a}>{a}</li>
                ))}
              </ul>
            </Aviso>
          )}
        </div>

        <aside className="min-w-0 lg:sticky lg:top-0 lg:self-start" aria-label="Vista previa del evento">
          <VistaPreviaEvento
            nombreFarmacia={farmacia.nombre}
            datos={{
              titulo: f.titulo,
              descripcion: f.descripcion,
              imagenUrl: f.imagen?.url ?? null,
              botonTipo: f.botonTipo || null,
              todoElDia: f.todoElDia,
              horaInicio: f.todoElDia ? null : f.horaInicio,
              horaFin: f.todoElDia ? null : f.horaFin,
              ...fechasPrevia,
            }}
          />
        </aside>
      </div>
    </Modal>
  );
}

function HoraOpcional({
  f,
  set,
  id,
}: {
  f: Form;
  set: <K extends keyof Form>(k: K, v: Form[K]) => void;
  id: (k: string) => string;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center gap-2">
        <Switch id={id('conHora')} aria-label="Elegir hora de publicación" checked={f.conHora} onCheckedChange={(v) => set('conHora', v)} aria-describedby={id('conHora-ayuda')} />
        <label htmlFor={id('conHora')} className="text-[14px] text-[var(--color-ink)]">
          Elegir hora
        </label>
        {f.conHora && <TimePicker value={f.publicarHora} onChange={(v) => set('publicarHora', v)} ariaLabel={`Hora de publicación ${f.publicarHora}`} />}
      </div>
      <p id={id('conHora-ayuda')} className="m-0 text-[12.5px] text-[var(--color-muted)]">
        {f.conHora
          ? 'Sale en Google como mucho 15 minutos después de esa hora.'
          : 'Si no eliges hora, se publicará a las 8:00 de ese día.'}
      </p>
    </div>
  );
}

function Campo({
  etiqueta,
  htmlFor,
  requerido,
  className,
  children,
}: {
  etiqueta: string;
  htmlFor: string;
  requerido?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cn('flex min-w-0 flex-col gap-1.5', className)}>
      <Label htmlFor={htmlFor} required={requerido}>
        {etiqueta}
      </Label>
      {children}
    </div>
  );
}

function Contador({ id, n, max }: { id: string; n: number; max: number }) {
  return (
    <p id={id} className={cn('m-0 text-right text-[12.5px] tabular-nums', n > max ? 'font-semibold text-[var(--color-red-ink)]' : 'text-[var(--color-muted)]')}>
      {n} / {max}
      {n > max && ` (te pasas en ${n - max})`}
    </p>
  );
}

function Error({ id, texto }: { id: string; texto?: string }) {
  if (!texto) return null;
  return (
    <p id={id} className="m-0 text-[13px] font-medium text-[var(--color-red-ink)]">
      {texto}
    </p>
  );
}

function Aviso({ tono, rol, children }: { tono: 'ambar' | 'rojo'; rol?: 'alert'; children: ReactNode }) {
  return (
    <div
      role={rol}
      className={cn(
        'rounded-[var(--radius-sm)] px-3 py-2 text-[13.5px] leading-[1.5]',
        tono === 'ambar' ? 'bg-[var(--color-yellow-soft)] text-[var(--color-yellow-ink)]' : 'bg-[var(--color-red-soft)] text-[var(--color-red-ink)]',
      )}
    >
      {children}
    </div>
  );
}
