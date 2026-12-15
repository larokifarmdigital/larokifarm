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
  diaSemanaDe,
  diasEntre,
  edicionDeFijo,
  esBotonTipo,
  fechaLarga,
  problemasDeFijo,
  problemasParaPublicar,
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
  variosDias: boolean;
  fechaFin: string;
  horaFin: string;
  cuando: 'ahora' | 'programar';
  publicarFecha: string;
  publicarHora: string;
  tipoFecha: ReglaFecha['tipo'];
  antelacionDias: number;
};

function formInicial(i: Inicial): Form {
  const base: Form = {
    repite: false,
    titulo: '',
    descripcion: '',
    imagen: null,
    botonTipo: '',
    botonUrl: '',
    todoElDia: false,
    fechaInicio: '',
    horaInicio: '10:00',
    variosDias: false,
    fechaFin: '',
    horaFin: '14:00',
    cuando: 'ahora',
    publicarFecha: '',
    publicarHora: '08:00',
    tipoFecha: 'DIA_FIJO',
    antelacionDias: ANTELACION_POR_DEFECTO,
  };
  if (i.tipo === 'evento' && i.evento) {
    const e = i.evento;
    const varios = !!e.fechaFin && e.fechaFin !== e.fechaInicio;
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
      variosDias: varios,
      fechaFin: varios ? e.fechaFin! : '',
      horaFin: e.horaFin ?? base.horaFin,
      cuando: e.publicarFecha ? 'programar' : 'ahora',
      publicarFecha: e.publicarFecha ?? '',
      publicarHora: e.publicarHora ?? '08:00',
    };
  }
  if (i.tipo === 'fijo' && i.fijo) {
    const f = i.fijo;
    // El fijo guarda una regla, no un día: el formulario lo edita con el día de su próxima edición.
    const ed = edicionDeFijo(f, proximaEdicion(f).anio);
    return {
      ...base,
      repite: true,
      titulo: f.titulo,
      descripcion: f.descripcion,
      imagen: f.imagenId && f.imagenUrl ? { id: f.imagenId, url: f.imagenUrl } : null,
      botonTipo: f.botonTipo ?? '',
      botonUrl: f.botonUrl ?? '',
      todoElDia: f.todoElDia,
      fechaInicio: ed.fechaInicio,
      horaInicio: f.horaInicio ?? base.horaInicio,
      variosDias: f.duracionDias > 1,
      fechaFin: f.duracionDias > 1 ? ed.fechaFin : '',
      horaFin: f.horaFin ?? base.horaFin,
      publicarHora: f.horaPublicacion ?? '08:00',
      tipoFecha: f.regla.tipo,
      antelacionDias: f.antelacionDias,
    };
  }
  return base;
}

// Mismo día del mes, o «n-ésimo <día>» del mes.
function reglaDe(fecha: string, tipo: ReglaFecha['tipo']): ReglaFecha | null {
  if (!fecha) return null;
  const mes = +fecha.slice(5, 7);
  const dia = +fecha.slice(8, 10);
  if (tipo === 'DIA_FIJO') return { tipo, mes, dia };
  const n = Math.ceil(dia / 7);
  return { tipo, mes, ordinal: n > 4 ? -1 : n, diaSemana: diaSemanaDe(fecha) };
}

const textoRegla = (r: ReglaFecha) =>
  r.tipo === 'DIA_FIJO'
    ? `Cada ${r.dia} de ${NOMBRE_MES[r.mes - 1]}`
    : `Cada ${NOMBRE_ORDINAL[r.ordinal]} ${NOMBRE_DIA_SEMANA[r.diaSemana - 1]} de ${NOMBRE_MES[r.mes - 1]}`;

const minuscula = (t: string) => t.charAt(0).toLowerCase() + t.slice(1);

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
  const cuerpo = useRef<HTMLDivElement>(null);
  const [enfocarError, setEnfocarError] = useState(0);
  const [conBoton, setConBoton] = useState(() => !!formInicial(inicial).botonTipo);
  // Tras pintar los errores (no antes): el foco va al primer campo marcado.
  useEffect(() => {
    if (!enfocarError) return;
    cuerpo.current?.querySelector<HTMLElement>('[aria-invalid="true"], [data-invalido="true"]')?.focus();
  }, [enfocarError]);

  const evento = inicial.tipo === 'evento' ? inicial.evento : undefined;
  const fijo = inicial.tipo === 'fijo' ? inicial.fijo : undefined;
  const nuevo = !evento && !fijo;
  const esFijo = f.repite;
  const publicado = evento?.estado === 'PUBLICADO';
  const sinFicha = !farmacia.conFicha;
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

  const fin = (f.variosDias && f.fechaFin) || f.fechaInicio;
  const duracionDias = f.fechaInicio && fin ? diasEntre(f.fechaInicio, fin) + 1 : 1;
  const regla = reglaDe(f.fechaInicio, f.tipoFecha);
  const edicion = esFijo && regla ? edicionDeFijo({ regla, duracionDias, antelacionDias: f.antelacionDias }, proximaEdicion({ regla, duracionDias, antelacionDias: f.antelacionDias, ultimoAnioCreado: fijo?.ultimoAnioCreado ?? null }).anio) : null;

  const avisos = calcularAvisos({
    titulo: f.titulo,
    descripcion: f.descripcion,
    ...(!esFijo && f.cuando === 'programar' ? { publicarFecha: f.publicarFecha, publicarHora: f.publicarHora } : {}),
  });

  const contenido = () => ({
    titulo: f.titulo,
    descripcion: f.descripcion,
    imagenId: f.imagen?.id ?? null,
    botonTipo: f.botonTipo || null,
    botonUrl: f.botonUrl,
    todoElDia: f.todoElDia,
  });

  function datosFijo() {
    return {
      ...contenido(),
      regla: regla ?? { tipo: 'DIA_FIJO' as const, mes: 0, dia: 0 },
      horaInicio: f.todoElDia ? null : f.horaInicio,
      horaFin: f.todoElDia ? null : f.horaFin,
      duracionDias,
      antelacionDias: f.antelacionDias,
      horaPublicacion: f.publicarHora,
    };
  }

  function datosEvento() {
    return {
      ...contenido(),
      fechaInicio: f.fechaInicio || null,
      fechaFin: (f.variosDias && f.fechaFin) || null,
      horaInicio: f.horaInicio,
      horaFin: f.horaFin,
      publicarFecha: f.cuando === 'programar' ? f.publicarFecha || null : null,
      publicarHora: f.cuando === 'programar' ? f.publicarHora : null,
    };
  }

  // Los errores de la regla (mes, duración…) se muestran en el campo del día.
  function mostrarProblemas(ps: Problema[]) {
    const mapa: Record<string, string> = {};
    for (const p of ps) {
      const campo = ['mes', 'dia', 'ordinal', 'diaSemana'].includes(p.campo) ? 'fechaInicio' : p.campo === 'duracionDias' ? 'fechaFin' : p.campo;
      mapa[campo] ??= p.mensaje;
    }
    if (mapa.botonUrl) setConBoton(true);
    if (mapa.fechaFin) setF((p) => ({ ...p, variosDias: true }));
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
    if (accion === 'principal') {
      const ps: Problema[] = esFijo
        ? [...(f.fechaInicio ? [] : [{ campo: 'fechaInicio', mensaje: 'Elige el día del evento.' }]), ...problemasDeFijo(datosFijo())]
        : problemasParaPublicar(datosEvento());
      if (f.variosDias && !f.fechaFin) ps.push({ campo: 'fechaFin', mensaje: 'Elige el último día o desmarca «Dura varios días».' });
      if (!esFijo && f.cuando === 'programar' && !f.publicarFecha) ps.push({ campo: 'publicarFecha', mensaje: 'Elige qué día sale en Google.' });
      if (ps.length) return mostrarProblemas(ps);
    }
    startEnviar(async () => {
      if (esFijo) {
        const r = await guardarFijoAction({
          id: fijo?.id ?? null,
          businessId: farmacia.id,
          esperado: fijo?.updatedAt ?? null,
          datos: { ...datosFijo(), activo: accion === 'principal' },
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
              ? 'Evento guardado. Ya se ha creado el de este año.'
              : `Evento guardado. Se publicará solo cada año; el próximo, el ${minuscula(fechaLarga(d.primera))}.`
            : 'Guardado como borrador. No se publicará hasta que lo actives.',
          r.avisos,
        );
        return;
      }
      const r = await guardarEventoAction({
        id: evento?.id ?? null,
        businessId: farmacia.id,
        esperado: evento?.updatedAt ?? null,
        accion: accion === 'borrador' ? 'borrador' : publicado || f.cuando === 'ahora' ? 'publicar' : 'programar',
        datos: datosEvento(),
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
    ? 'Guardar'
    : publicado
      ? 'Guardar cambios'
      : f.cuando === 'ahora'
        ? 'Publicar ahora'
        : 'Programar';

  const titulo = evento || fijo ? (publicado ? 'Editar evento publicado' : 'Editar evento') : 'Nuevo evento';
  const err = (k: string, extra?: string) => {
    const describedBy = [errores[k] ? id(`${k}-error`) : null, extra].filter(Boolean).join(' ') || undefined;
    return { ...(errores[k] ? { 'aria-invalid': true as const } : {}), 'aria-describedby': describedBy };
  };

  const donde = farmacia.mostrarEventos ? 'en Google Maps y en la web' : 'en Google Maps';
  const dia = (x: string) => minuscula(fechaLarga(x));

  let resumen: string | null = null;
  if (esFijo) {
    if (regla && edicion) {
      resumen =
        edicion.fechaCreacion < hoy
          ? `El próximo es el ${dia(edicion.fechaInicio)}: como ya falta poco, saldrá ${donde} en cuanto lo guardes.`
          : `El próximo es el ${dia(edicion.fechaInicio)}. Saldrá ${donde} el ${minuscula(textoPublicacion(edicion.fechaCreacion, f.publicarHora))}, y así cada año.`;
    }
  } else if (sinFicha) {
    resumen = 'Esta farmacia aún no está conectada a Google: de momento solo puedes guardarlo como borrador.';
  } else if (publicado) {
    resumen = 'Ya está publicado. Al guardar, Google revisa los cambios (unos minutos).';
  } else if (f.fechaInicio) {
    resumen =
      (f.cuando === 'ahora'
        ? `Saldrá ${donde} en unos minutos`
        : f.publicarFecha
          ? `Saldrá ${donde} el ${minuscula(textoPublicacion(f.publicarFecha, f.publicarHora))}`
          : `Saldrá ${donde} el día que elijas`) + ` y se quitará solo cuando termine, el ${dia(fin)}.`;
  }

  const ocupado = enviando || subiendo || undefined;
  const numErrores = Object.keys(errores).length;

  return (
    <Modal
      open={open}
      onOpenChange={(v) => !enviando && onOpenChange(v)}
      title={titulo}
      description={`${farmacia.nombre} · Sale ${donde}.`}
      maxWidth="xl"
      footer={
        <div className="flex w-full flex-col gap-2 sm:flex-row-reverse sm:items-center">
          {/* aria-disabled (no disabled) mientras guarda: el foco no se pierde a <body>. */}
          <Button
            type="button"
            variant="accent"
            aria-disabled={ocupado}
            className="aria-disabled:cursor-wait aria-disabled:opacity-55"
            disabled={sinFicha && !esFijo && !publicado}
            onClick={() => enviar('principal')}
          >
            {enviando ? 'Guardando…' : textoPrincipal}
          </Button>
          {!publicado && (
            <Button
              type="button"
              variant="secondary"
              aria-disabled={ocupado}
              className="aria-disabled:cursor-wait aria-disabled:opacity-55"
              onClick={() => enviar('borrador')}
            >
              Guardar como borrador
            </Button>
          )}
          <p role="status" className="sr-only">
            {numErrores ? `Hay ${numErrores === 1 ? 'un campo' : `${numErrores} campos`} por corregir: ${Object.values(errores)[0]}` : ''}
          </p>
        </div>
      }
    >
      <div className="grid min-w-0 gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div ref={cuerpo} className="flex min-w-0 flex-col gap-8">
          {errorGeneral && (
            <Aviso tono="rojo" rol="alert">
              {errorGeneral}
            </Aviso>
          )}

          <Bloque titulo="El evento">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={id('titulo')} required>
                Título
              </Label>
              <input
                id={id('titulo')}
                className="field"
                data-autofocus
                placeholder="Ej.: Control de tensión gratuito"
                value={f.titulo}
                maxLength={TITULO_MAX + 20}
                onChange={(e) => set('titulo', e.target.value)}
                {...err('titulo', id('titulo-contador'))}
              />
              <Contador id={id('titulo-contador')} n={f.titulo.trim().length} max={TITULO_MAX} />
              <Error id={id('titulo-error')} texto={errores.titulo} />
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor={id('descripcion')}>
                Descripción <span className="font-normal text-[var(--color-muted)]">(opcional)</span>
              </Label>
              <textarea
                id={id('descripcion')}
                className="field min-h-24 py-2"
                placeholder="Qué se hace, para quién es y si hay que pedir cita."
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
                <Button
                  type="button"
                  variant="secondary"
                  disabled={subiendo}
                  aria-describedby={`${id('foto')} ${id('foto-ayuda')}`}
                  onClick={() => archivo.current?.click()}
                >
                  <NavIcon name="UploadSimple" size={16} />
                  {subiendo ? 'Subiendo…' : f.imagen ? 'Cambiar foto' : 'Añadir foto'}
                </Button>
                {f.imagen && (
                  <Button type="button" variant="ghost" onClick={() => set('imagen', null)}>
                    Quitar
                  </Button>
                )}
              </div>
              <p id={id('foto-ayuda')} className="m-0 text-[12.5px] text-[var(--color-muted)]">
                JPG, PNG o WebP, mejor horizontal.
              </p>
              <Error id={id('imagen-error')} texto={errores.imagen} />
            </div>

            <details className="group/det text-[13.5px]" open={conBoton} onToggle={(e) => setConBoton((e.currentTarget as HTMLDetailsElement).open)}>
              <summary className="-mx-2 inline-flex min-h-11 cursor-pointer list-none items-center gap-1.5 rounded-md px-2 font-medium text-[var(--color-accent)] hover:bg-[var(--color-accent-soft)] focus-visible:outline-2 focus-visible:outline-[var(--color-accent)] sm:min-h-8 [&::-webkit-details-marker]:hidden">
                <NavIcon name="CaretRight" size={14} className="shrink-0 transition-transform group-open/det:rotate-90 motion-reduce:transition-none" />
                Añadir un botón{' '}
                <span className="font-normal text-[var(--color-muted)]">(opcional){f.botonTipo ? `: ${BOTON_LABEL[f.botonTipo]}` : ''}</span>
              </summary>
              <div className="mt-2 grid gap-3 sm:grid-cols-[200px_minmax(0,1fr)]">
                <Campo etiqueta="Qué botón" htmlFor={id('botonTipo')}>
                  <Select
                    id={id('botonTipo')}
                    options={[{ value: '', label: 'Sin botón' }, ...BOTON_TIPOS.map((t) => ({ value: t, label: BOTON_LABEL[t] }))]}
                    value={f.botonTipo}
                    onValueChange={(v) => set('botonTipo', esBotonTipo(v) ? v : '')}
                  />
                </Campo>
                {f.botonTipo && f.botonTipo !== 'CALL' && (
                  <Campo etiqueta="A qué página lleva" htmlFor={id('botonUrl')} requerido>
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
                {f.botonTipo === 'CALL' && <p className="m-0 self-end pb-2 text-[13px] text-[var(--color-muted)]">Llama al teléfono de la ficha de Google.</p>}
                {!f.botonTipo && (
                  <p className="m-0 self-end pb-2 text-[13px] text-[var(--color-muted)]">Sale debajo del evento en Google, p. ej. «Reservar».</p>
                )}
              </div>
            </details>
          </Bloque>

          <Bloque titulo="Cuándo es">
            <div className="flex flex-wrap items-start gap-3">
              <Campo etiqueta={f.variosDias ? 'Primer día' : 'Día'} htmlFor={id('fechaInicio')} requerido className="w-full sm:w-60">
                <DatePicker
                  id={id('fechaInicio')}
                  value={f.fechaInicio}
                  desde={hoy}
                  onChange={(v) => {
                    set('fechaInicio', v);
                    if (f.fechaFin && f.fechaFin <= v) set('fechaFin', '');
                    if (f.cuando === 'programar' && !f.publicarFecha) {
                      const p = sumarDias(v, -ANTELACION_POR_DEFECTO);
                      set('publicarFecha', p < hoy ? hoy : p);
                    }
                  }}
                  invalido={!!errores.fechaInicio}
                  describedBy={errores.fechaInicio ? id('fechaInicio-error') : undefined}
                />
                <Error id={id('fechaInicio-error')} texto={errores.fechaInicio} />
              </Campo>
              {f.variosDias && (
                <Campo etiqueta="Último día" htmlFor={id('fechaFin')} requerido className="w-full sm:w-60">
                  <DatePicker
                    id={id('fechaFin')}
                    value={f.fechaFin}
                    desde={f.fechaInicio ? sumarDias(f.fechaInicio, 1) : hoy}
                    onChange={(v) => set('fechaFin', v === f.fechaInicio ? '' : v)}
                    invalido={!!errores.fechaFin}
                    describedBy={errores.fechaFin ? id('fechaFin-error') : undefined}
                  />
                  <Error id={id('fechaFin-error')} texto={errores.fechaFin} />
                </Campo>
              )}
            </div>
            <OpcionEleccion
              tipo="checkbox"
              marcado={f.variosDias}
              onChange={() => {
                if (f.variosDias) set('fechaFin', '');
                set('variosDias', !f.variosDias);
              }}
              titulo="Dura varios días"
            />

            <div className="flex flex-col gap-2">
              {!f.todoElDia && (
                <div className="flex flex-wrap items-center gap-2 text-[14.5px] text-[var(--color-ink-2)]">
                  <span>{f.variosDias ? 'Empieza a las' : 'De'}</span>
                  <TimePicker value={f.horaInicio} onChange={(v) => set('horaInicio', v)} ariaLabel={`Hora de inicio ${f.horaInicio}`} />
                  <span>{f.variosDias ? 'y termina a las' : 'a'}</span>
                  <TimePicker value={f.horaFin} onChange={(v) => set('horaFin', v)} ariaLabel={`Hora de fin ${f.horaFin}`} />
                </div>
              )}
              <OpcionEleccion tipo="checkbox" marcado={f.todoElDia} onChange={() => set('todoElDia', !f.todoElDia)} titulo="Todo el día (sin hora)" />
              <Error id={id('horaFin-error')} texto={errores.horaInicio ?? errores.horaFin} />
            </div>

            {(nuevo || fijo) && (
              <div className="flex flex-col gap-1 rounded-[var(--radius-md)] bg-[var(--color-surface-2)] px-3 py-2">
                <OpcionEleccion
                  tipo="checkbox"
                  marcado={f.repite}
                  desactivado={!!fijo}
                  onChange={() => set('repite', !f.repite)}
                  titulo="Repetir cada año"
                  descripcion="Se vuelve a publicar solo cada año, sin que tengas que crearlo otra vez."
                />
                {f.repite && regla && (
                  <div role="radiogroup" aria-label="Qué día se repite" className="flex flex-col gap-1 pl-8">
                    <OpcionEleccion
                      tipo="radio"
                      name={id('regla')}
                      marcado={f.tipoFecha === 'DIA_FIJO'}
                      onChange={() => set('tipoFecha', 'DIA_FIJO')}
                      titulo={textoRegla(reglaDe(f.fechaInicio, 'DIA_FIJO')!)}
                    />
                    <OpcionEleccion
                      tipo="radio"
                      name={id('regla')}
                      marcado={f.tipoFecha === 'DIA_SEMANA'}
                      onChange={() => set('tipoFecha', 'DIA_SEMANA')}
                      titulo={textoRegla(reglaDe(f.fechaInicio, 'DIA_SEMANA')!)}
                      descripcion="Para eventos que caen en un día de la semana, como el Día de la Madre."
                    />
                  </div>
                )}
                {f.repite && !regla && <p className="m-0 pl-8 text-[13px] text-[var(--color-ink-2)]">Elige el día de arriba y aquí te diremos cómo se repite.</p>}
              </div>
            )}
          </Bloque>

          {!publicado && (
            <Bloque titulo="Cuándo sale en Google">
              {esFijo ? (
                <div className="flex flex-col gap-2">
                  <div className="flex flex-wrap items-center gap-2 text-[14.5px] text-[var(--color-ink-2)]">
                    <label htmlFor={id('antelacion')}>Sale</label>
                    <input
                      id={id('antelacion')}
                      className="field w-20 text-center"
                      type="number"
                      min={0}
                      max={90}
                      value={f.antelacionDias}
                      onChange={(e) => set('antelacionDias', Math.max(0, Math.min(90, Number(e.target.value) || 0)))}
                      {...err('antelacionDias')}
                    />
                    <span>días antes, a las</span>
                    <TimePicker value={f.publicarHora} onChange={(v) => set('publicarHora', v)} ariaLabel={`Hora de publicación ${f.publicarHora}`} />
                  </div>
                  <Error id={id('antelacionDias-error')} texto={errores.antelacionDias ?? errores.horaPublicacion} />
                </div>
              ) : (
                <div role="radiogroup" aria-label="Cuándo sale en Google" className="flex flex-col gap-1">
                  <OpcionEleccion
                    tipo="radio"
                    name={id('cuando')}
                    marcado={f.cuando === 'ahora'}
                    onChange={() => set('cuando', 'ahora')}
                    titulo="Ahora, al pulsar «Publicar ahora»"
                  />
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
                    titulo="Otro día"
                    descripcion="Lo dejas preparado y sale solo ese día."
                  />
                  {f.cuando === 'programar' && (
                    <div className="flex flex-col gap-1.5 pl-8 pt-1">
                      <div className="flex flex-wrap items-end gap-2">
                        <Campo etiqueta="Día en que sale" htmlFor={id('publicarFecha')} className="w-full sm:w-60">
                          <DatePicker
                            id={id('publicarFecha')}
                            value={f.publicarFecha}
                            desde={hoy}
                            hasta={fin || undefined}
                            onChange={(v) => set('publicarFecha', v)}
                            invalido={!!errores.publicarFecha}
                            describedBy={errores.publicarFecha ? id('publicarFecha-error') : undefined}
                          />
                        </Campo>
                        <span className="pb-2.5 text-[14.5px] text-[var(--color-ink-2)]">a las</span>
                        <TimePicker value={f.publicarHora} onChange={(v) => set('publicarHora', v)} ariaLabel={`Hora de publicación ${f.publicarHora}`} />
                      </div>
                      <Error id={id('publicarFecha-error')} texto={errores.publicarFecha ?? errores.publicarHora} />
                    </div>
                  )}
                </div>
              )}
            </Bloque>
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

          {resumen && (
            <p className="m-0 flex gap-2 rounded-[var(--radius-md)] bg-[var(--color-accent-soft)] px-3.5 py-3 text-[14px] leading-[1.5] text-[var(--color-ink)]">
              <NavIcon name="Info" size={18} className="mt-0.5 shrink-0 text-[var(--color-accent)]" />
              <span>{resumen}</span>
            </p>
          )}
        </div>

        <aside aria-label="Vista previa" className="min-w-0 lg:sticky lg:top-0 lg:self-start">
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
              fechaInicio: (esFijo ? edicion?.fechaInicio : f.fechaInicio) || null,
              fechaFin: (esFijo ? edicion?.fechaFin : fin) || null,
            }}
          />
        </aside>
      </div>
    </Modal>
  );
}

function Bloque({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <section className="flex min-w-0 flex-col gap-4">
      <h3 className="m-0 border-b border-[var(--color-hairline)] pb-2 text-[16px] font-bold text-[var(--color-ink)]">{titulo}</h3>
      {children}
    </section>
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
