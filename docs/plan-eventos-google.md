# Plan: eventos en Google Maps desde el backoffice (empezando por Torrents)

Estado al 11-12-2026: propuesta, sin código.

## Qué es un «evento» en Google Maps

En la ficha de un negocio (Google Business Profile), Google ofrece tres tipos de
publicación: **Novedad**, **Oferta** y **Evento**. Un evento es el tipo que lleva:

- título;
- fecha y hora de inicio y de fin;
- descripción;
- foto;
- botón opcional («Más información», «Reservar», «Registrarse», «Llamar»…).

Sale en la ficha de Maps y del buscador, en el bloque de novedades y eventos, y
Google lo retira solo cuando pasa la fecha de fin. No hay otro tipo de «evento» para
negocios: esto es lo que se crea desde el panel de Google («Añadir actualización →
Evento»). El plan es hacerlo desde el backoffice, farmacia por farmacia.

La API es la misma de las reseñas, que ya está aprobada para el proyecto
`larokifarm-resenas` y vale para todas las farmacias del grupo: `localPosts` con
`topicType: EVENT` y scope `business.manage`.

## Qué podrá hacer el usuario

- **Eventos** (menú lateral). Lista de los eventos de su farmacia (el admin, con
  filtro por farmacia), con columnas Evento · Fechas · Estado en Google · ⋯.
  - Estado en lenguaje llano: «Enviando a Google», «Publicado en Google»,
    «Rechazado por Google (motivo)», «Terminado».
- **Nuevo evento** (botón azul de la cabecera → modal, formulario corto):
  - Título (máx. 58 caracteres, con contador).
  - Empieza / Termina (fecha y hora; casilla «Todo el día»).
  - Descripción (máx. 1.500, con contador).
  - Foto (opcional, con la misma subida y compresión del editor).
  - Botón (opcional): tipo + enlace.
  - **Cuándo sale en Google**: «Ahora» o «Programar»: día (por defecto 14 días
    antes del inicio) y hora opcional (en tramos de 15 min). Ayuda visible: «Si no
    eliges hora, se publicará a las 8:00 de ese día». Programado = se guarda y lo
    publica el proceso automático.
  - **«Se repite cada año»** (casilla): lo convierte en evento fijo (ver abajo).
  - Pie: «Guardar borrador» (secundario) + «Publicar en Google» / «Programar» /
    «Guardar evento fijo» (azul). El borrador no va a Google ni a la web; se
    termina y se publica (o programa) cuando se quiera.
  - **Vista previa** al lado del formulario (debajo en móvil), al momento mientras
    se escribe, con dos pestañas:
    - «En Google»: tarjeta con el formato de un evento en la ficha (foto, título,
      fechas, texto recortado como lo recorta Google, botón). Es una aproximación
      propia, sin logos de Google.
    - «En la web»: la tarjeta real del bloque «Próximos eventos» de Torrents
      (mismo componente que la landing, cuando esté la Fase 4).
- **Pestañas** de la lista: «Próximos» (programados, en Google y en curso) ·
  «Borradores» · «Fijos cada año» · «Pasados».
- **Menú ⋯** de cada fila:
  - «Editar»: cambia el evento en Google (o, si está programado, solo lo guardado).
  - «Publicar ahora»: para un programado que se quiere adelantar.
  - «Ver en Google»: enlace que devuelve la API.
  - «Duplicar»: para eventos que se repiten.
  - «Eliminar de Google»: con confirmación; se borra de Google y queda en el
    historial como eliminado.
- Avisos antes de enviar, para que Google no lo rechace: nada de teléfonos en el
  texto (Google los rechaza; para eso está el botón «Llamar») y fin posterior al
  inicio.

### Eventos fijos (se repiten cada año, decidido 11-12-2026)

Para lo que pasa todos los años el mismo día (p. ej. «Día de la piel atópica, 14
de septiembre», «Campaña de la gripe, 15 de octubre»):

- Se guarda UNA vez como **evento fijo**: título, descripción, foto, botón, día
  y mes, horas, cuántos días dura y con cuánta antelación sale en Google (14 por
  defecto).
- Cada año, al llegar la fecha de antelación, el proceso diario **crea el evento
  de ese año** (copia del fijo con las fechas del año) y lo publica en Google.
  Aparece en «Próximos» como cualquier otro: se puede editar ese año sin tocar el
  fijo.
- El fijo se puede **pausar** (no se crea este año) o editar (vale desde el
  siguiente que se cree). Si se crea con la fecha de este año ya pasada, empieza
  el año que viene.
- Dos formas de fecha (decisión 11-12-2026):
  - **Día fijo**: «15 de octubre».
  - **Día de la semana del mes**: «primer / segundo / tercer / cuarto / último
    domingo de mayo» → cada año se calcula (Día de la Madre 2026 = 3 may,
    2027 = 2 may).
  Lo que no sigue ninguna de las dos (Semana Santa): evento normal programado.

Quién: el administrador y el personal con el nuevo módulo **Eventos** (casilla en
Ajustes → Usuarios, como Albaranes y Precios). Solo para farmacias con ficha de
Google enlazada (`googleLocationName`); si falta, el administrador ve «Enlazar
ficha de Google» y el resto, un aviso.

## Cómo funciona por dentro

```
Modal «Nuevo evento» ─► crearEventoAction
                          1. valida (zod: longitudes, fechas, enlace seguro)
                          2. guarda en Neon (estado ENVIANDO)
                          3. Google: POST {location}/localPosts (EVENT)
                          4. guarda googlePostName + estado (PROCESSING/LIVE)
                       ◄─ toast «Enviado a Google»
La lista consulta el estado mientras haya alguno «Enviando» (Google tarda
minutos en revisarlo) y pasa a «Terminado» los que ya acabaron.

Proceso automático (cada 15 min → POST /api/cron/eventos, protegido con
CRON_SECRET; decisión 11-12-2026: la hora de publicación se puede elegir):
  1. Eventos fijos activos: si hoy ≥ (fecha de este año − antelación) y aún no
     se ha creado el de este año → crea el evento del año (PROGRAMADO, hoy).
  2. Eventos PROGRAMADOS con día+hora ≤ ahora (sin hora = 08:00) → los publica.
  3. Reintenta una vez los que quedaron en ERROR por fallo de red/Google.
  4. Marca TERMINADO los que ya acabaron.
  5. Si algo cambió en una farmacia con web: lanza su deploy hook (web al día).
  Registro por ejecución: publicados, creados, errores (visible para el admin).
```

- **Quién lo dispara**: un Worker de Cloudflare mínimo (`workers/eventos-cron`,
  cuenta empresa, gratis) con cron cada 15 min que solo llama a la ruta del
  backoffice. Vercel Cron en plan Hobby solo permite una vez al día, y ahora se
  puede elegir la hora. Toda la lógica vive en el backoffice; el Worker no sabe
  nada de eventos. Los pasos 1, 3 y 4 solo hacen algo una vez al día (8:00).
  La misma llamada servirá para sincronizar las reseñas.

- **Foto**: Google la descarga de una URL pública. Se sube a R2 como el resto de
  imágenes y se le pasa `/api/content-images/:id` del backoffice (ya es pública).
  Mínimo 400×300 px, JPG o PNG.
- **Si Google falla** (token, cuota, rechazo): el evento queda guardado con el
  error en lenguaje llano y «Reintentar». Nunca se pierde lo escrito.
- **Cliente de Google compartido** con la sincronización de reseñas: un único
  `core/google/` con OAuth (refresh token), `accounts.list`/`locations.list` y
  manejo de errores. Lo usan reseñas y eventos.

### Datos (migración aditiva; la ejecutas tú en Neon)

Tabla `google_eventos`:

| Grupo | Columnas |
|---|---|
| Identidad | id, businessId |
| Contenido | titulo, descripcion, inicio, fin, todoElDia, imagenId, botonTipo, botonUrl |
| Programación | publicarEl (fecha; null = ya), eventoFijoId (si lo creó un fijo), anio |
| Estado | estado (BORRADOR, PROGRAMADO, ENVIANDO, PUBLICADO, RECHAZADO, ERROR, TERMINADO, ELIMINADO), googlePostName, googleUrl, error |
| Registro | creadoPor, createdAt, updatedAt |

Tabla `google_eventos_fijos`:

| Grupo | Columnas |
|---|---|
| Identidad | id, businessId |
| Contenido | titulo, descripcion, imagenId, botonTipo, botonUrl |
| Fecha | tipoFecha (DIA_FIJO, DIA_SEMANA), mes, dia (día fijo), ordinal (1-4 o -1 = último) + diaSemana (día de la semana), horaInicio, horaFin, todoElDia, duracionDias, antelacionDias |
| Estado | activo (un fijo en borrador = inactivo), ultimoAnioCreado |
| Registro | creadoPor, createdAt, updatedAt |

Índice único (eventoFijoId, anio) en `google_eventos`: aunque el cron se ejecute
dos veces, nunca crea dos eventos del mismo año.

Más un valor nuevo en el enum de módulos: `EVENTOS`.

### Dónde va el código (convenciones del backoffice)

- `core/google/`: cliente OAuth + fichas (compartido).
- `core/eventos/`:
  - dominio: modelo y reglas de validación (longitudes, sin teléfonos, fechas);
  - aplicación: `CrearEvento`, `EditarEvento`, `EliminarEvento`,
    `RefrescarEstados`, `GuardarEventoFijo` y `ProcesoDiarioEventos` (el cron);
  - infraestructura: repositorio Prisma y adaptador `localPosts`.
- `features/eventos/`: vista de lista, `EventoDialog` y actions.
- `app/(dashboard)/eventos/`: página fina con `requireModulo('eventos')`.

## Fases

### Fase 0: la llave de Google (tú, 15 min, una vez)
Es la Fase A del plan de reseñas (`docs/plan-resenas-google.md`), que aún no está
hecha: en el backoffice no hay `GOOGLE_*`. Sirve para eventos y reseñas a la vez:
1. Crear el ID de cliente OAuth.
2. Publicar la pantalla de consentimiento.
3. Sacar el refresh token con la cuenta Propietaria de farmaciapediatrica.com.
4. Poner las variables en Vercel y en tu `.env.local`.

### Fase 1: prueba con Torrents (código + 1 evento real)
- Cliente `core/google/` y script que lista las fichas y comprueba
  el `googleLocationName` de Torrents.
- Crear UN evento real y próximo que decidas tú (es público en cuanto Google lo
  aprueba), ver cuánto tarda y que sale bien en Maps, y borrarlo si era solo prueba.
- Con esto se confirman los límites reales y si la categoría «farmacia» tiene
  alguna restricción para eventos.

### Fase 2: backend
Migración, `core/eventos` (crear / editar / eliminar / refrescar estado,
programados y fijos), proceso diario + `vercel.json` (cron) + `CRON_SECRET`,
módulo `EVENTOS` y permisos en el servidor. Pruebas del proceso diario con
fechas simuladas (sin tocar Google).

### Fase 3: pantalla
- Lista y modal según los patrones del backoffice: botón azul, menú ⋯, modal
  corto, 44 px en móvil.
- Auditoría de accesibilidad hasta 0 incidencias.

### Fase 4: eventos en la web de Torrents (decidido 11-12-2026)
- API pública: `eventos` (próximos y en curso, solo los publicados en Google).
- Bloque «Próximos eventos» en la landing de Torrents (sin cookies: foto servida
  desde el backoffice). Crear, editar o eliminar un evento lanza el deploy hook
  de la farmacia, y la web se reconstruye sola cada día para quitar los terminados.

### Fase 5 (opcional, después)
- Evento «semanal»: crear varios de golpe (Google no tiene eventos recurrentes).

## Casos y reglas (análisis 11-12-2026)

Regla de oro: **nada se pierde y nada se publica dos veces**. Lo escrito se
guarda antes de llamar a Google; cada llamada a Google se puede repetir sin
duplicar (se mira `googlePostName` antes de crear).

### 1. Ciclo de vida de un evento

```
                 ┌──────────── Guardar borrador ────────────┐
                 ▼                                          │
Nuevo ──► BORRADOR ──Programar──► PROGRAMADO ──(cron, su día)──┐
   │          │                      │  ▲                      │
   │          └──Publicar ahora──┐   │  └─Volver a borrador     │
   └──────Publicar ahora─────────┴───┴──Publicar ahora──────────┤
                                                               ▼
                                                           ENVIANDO
                                     ┌────────────┬────────────┼───────────┐
                                     ▼            ▼            ▼           ▼
                                PUBLICADO   EN REVISIÓN    RECHAZADO     ERROR
                                     │     (Google tarda)  (motivo)  (red/token)
                                     │            │            │           │
                                     ▼            ▼            └─Editar y  └─Reintentar
                                 TERMINADO ◄── fin pasado         reenviar    (y el cron
                                     │                                          1 vez)
        Eliminar (desde cualquier estado con googlePostName) ──► ELIMINADO
```

### 2. Qué se puede hacer en cada estado

| Estado | Editar | Publicar ahora | Programar | Volver a borrador | Eliminar | En la web |
|---|---|---|---|---|---|---|
| Borrador | Sí | Sí | Sí | — | Sí (se borra del todo) | No |
| Programado | Sí (solo lo guardado) | Sí | Cambiar día | Sí | Sí (se borra del todo) | No |
| Enviando | No (esperar) | — | — | — | No (esperar) | No |
| En revisión | No (esperar) | — | — | Sí (se quita de Google) | Sí | No |
| Publicado | Sí → se reenvía a Google (vuelve a revisión) | — | — | Sí: «Quitar de Google y pasar a borrador» (con confirmación; al republicar, Google revisa de nuevo) | Sí, de Google y web | Sí |
| Rechazado | Sí → «Reenviar a Google» | — | — | Sí | Sí | No |
| Error | Sí | «Reintentar» | Sí | Sí | Sí | No |
| Terminado | No (solo «Duplicar») | — | — | — | Quitar de la lista (Google ya lo retiró) | No |
| Eliminado | No (solo «Duplicar») | — | — | — | — | No |

«Duplicar» existe en todos: crea un borrador con el mismo contenido y sin fechas.

### 3. Fechas y horas

- **Hora de Madrid siempre, sin conversiones**: se guarda fecha y hora «de
  pared» (2026-10-15 09:00), no un instante UTC. Google interpreta las horas del
  evento en la zona de la ficha, así que no hay desfases ni sorpresas con el
  cambio de hora de marzo/octubre.
- **Todo el día**: solo fechas; en Google sin horas.
- **Varios días** (p. ej. semana de la gripe 13–17 oct): inicio y fin en días
  distintos; Google lo muestra como rango.
- **Validaciones al guardar** (un borrador puede quedar incompleto; las reglas se
  exigen al publicar o programar):
  - fin posterior al inicio;
  - el evento no puede haber terminado ya («Este evento ya ha pasado»);
  - **duración máxima** y **antelación máxima** que acepte Google: se confirman
    en la Fase 1 y se validan aquí con un mensaje claro;
  - si empieza hoy o ya ha empezado: se permite (sale como «en curso»).
- **Día de publicación (programado)**: entre hoy y el día de fin. Si queda
  después del fin, se avisa al guardar. Si el día llega y el cron no corrió (caída
  de Vercel), el siguiente cron lo publica igual mientras el evento no haya
  terminado; si ya terminó, pasa a «No se publicó: el evento ya había pasado».
- **Programado para una hora que ya pasó hoy**: se publica en la siguiente
  pasada (≤ 15 min); se avisa al guardar y se ofrece «Publicar ahora».
- **Precisión**: sale en Google como mucho 15 min después de la hora elegida
  (más lo que tarde Google en revisarlo). Se dice en la ayuda.
- **Borrador cuyas fechas ya pasaron**: se ve con aviso «Fechas pasadas» y solo
  deja editar fechas, duplicar o eliminar.

### 4. Contenido y foto

| Caso | Regla |
|---|---|
| Título | Obligatorio para publicar; máx. 58 caracteres (contador). |
| Descripción | Opcional; máx. 1.500 (contador). La vista previa corta donde Google corta. |
| Teléfono en el texto | Aviso antes de enviar (Google suele rechazarlo); se ofrece el botón «Llamar». |
| Enlace en el texto / botón | Solo `https://`; mismo filtro de enlaces seguros del editor. |
| Botón «Llamar» | Sin URL: Google usa el teléfono de la ficha. |
| Medicamentos con receta, precios de medicamentos | Aviso suave: Google puede rechazarlo. No se bloquea. |
| Emojis, acentos, catalán | Permitidos. Un solo idioma por evento (Google no tiene traducciones); en la web se muestra tal cual en todos los idiomas. |
| Foto | Opcional. JPG/PNG/WebP del ordenador o del móvil; se comprime como en el editor (WebP para la web) y a Google se le da una versión JPG ≥ 400×300 (Google no acepta WebP en todas las rutas). HEIC rechazado con mensaje, como en el editor. |
| Foto cambiada en un evento publicado | Se reenvía a Google con la foto nueva. |
| Foto borrada del almacén | No se borra mientras la use un evento o un fijo. |

### 5. Respuestas de Google

| Respuesta | Qué se ve | Qué se hace |
|---|---|---|
| Aceptado y visible (`LIVE`) | «Publicado en Google» + «Ver en Google» | — |
| En revisión (`PROCESSING`) | «Google lo está revisando» | La lista consulta cada 30 s mientras esté abierta; el cron lo revisa cada mañana. |
| Rechazado (`REJECTED`) | «Rechazado por Google» + motivo si lo da | Editar y reenviar. |
| Token caducado o revocado | «Hay que renovar la llave de Google» (al admin) | Nada se pierde; todo queda en Error/Programado. Se repite el paso del refresh token. |
| Sin permiso sobre la ficha | «La cuenta de Google ya no gestiona esta ficha» | Revisar en business.google.com quién es administrador. |
| Cuota o error temporal (429/5xx) | «Google no responde, se reintentará» | Reintento automático (1 inmediato con espera + el cron). |
| Ficha suspendida o no verificada | Mensaje de Google tal cual | No se reintenta. |
| Red caída durante el envío | Error | Al reintentar, si Google sí lo creó (`googlePostName` guardado o encontrado en la lista de la ficha), no se duplica. |

### 6. Cambios hechos fuera del backoffice

- **Alguien borra el evento en Google** (desde Maps o business.google.com): el
  cron lo detecta (404 al consultar) → «Eliminado en Google», sale de la web.
- **Alguien lo edita en Google**: manda el backoffice. El cron no lo sobrescribe
  solo; si se detecta diferencia se avisa («Cambiado en Google») y se ofrece
  «Traer lo de Google» o «Volver a enviar el nuestro».
- **Eventos creados a mano en Google** (no en el backoffice): no se importan en
  la primera versión; se listan en una nota «Hay N eventos creados fuera del
  backoffice». Importarlos: fase posterior si hace falta.

### 7. Eventos fijos (cada año)

| Caso | Regla |
|---|---|
| Crear un fijo cuya fecha de este año ya pasó | Empieza el año que viene (se dice al guardar: «El primero será el 15 oct 2027»). |
| Crear un fijo cuya fecha de antelación ya pasó pero el evento no | Se crea el de este año en el siguiente cron (o al momento con «Crear el de este año ya»). |
| 29 de febrero | Los años no bisiestos, el 28 de febrero (se avisa al guardar). |
| Fin en otro año (30 dic – 2 ene) | Permitido: el año del fijo es el del inicio. |
| Editar el fijo | Vale para los años que aún no se han creado; el evento de este año (si ya existe) no cambia y se ofrece «Aplicar también al de este año». |
| Pausar / desactivar | No se crean más; el de este año, si ya existe, sigue (se puede eliminar aparte). |
| Eliminar el fijo | Pregunta qué hacer con el de este año si existe (mantener o eliminar). Los pasados quedan en el historial. |
| Eliminar el evento de un año | Solo ese año; el fijo sigue y el año que viene se crea igual. No se vuelve a crear ese mismo año. |
| El cron no corre unos días | Al volver, crea los que tocaban si el evento aún no ha terminado. |
| Doble ejecución del cron | Índice único (fijo, año): nunca dos eventos del mismo año. |
| «Primer/…/último <día> de <mes>» | Se calcula cada año (incluido «último»). |
| Semana Santa u otras fechas sin regla fija | Evento programado normal. |

### 8. Personas y permisos

- Pueden crear y publicar **directamente, sin aprobación** (decisión
  11-12-2026): administrador y personal con el módulo **Eventos** y acceso a
  esa farmacia (`puedeAccederFarmacia`). El servidor lo vuelve a mirar
  en cada acción y el cron no depende de ningún usuario.
- Varias personas editando el mismo evento: control optimista con `updatedAt`,
  como en el editor («Alguien lo ha cambiado, recarga»).
- Desactivar a la persona que creó un fijo o un programado: se publica igual
  (queda «creado por» en el historial).
- Farmacia sin ficha de Google enlazada: la sección se ve con «Enlazar ficha»
  (admin) o un aviso (resto); se pueden preparar borradores, no publicar.
- Farmacia archivada o en borrador: no se publica nada (el cron la salta y lo
  anota); los programados esperan.
- Ficha de Google desenlazada o cambiada después: los eventos ya en Google
  quedan donde estaban; los nuevos van a la ficha nueva.

### 9. Web de la farmacia

- La web muestra los eventos **publicados en Google y no terminados** (también
  los «en revisión»: el contenido es nuestro). Nunca borradores ni programados.
- Cambios que actualizan la web (deploy hook): publicar, editar uno publicado,
  eliminar, terminar. Varios cambios seguidos → un solo despliegue (se agrupan
  1-2 min).
- Para que los terminados desaparezcan aunque nadie toque nada: el cron diario
  lanza el despliegue si algún evento terminó.
- La web de la farmacia sin «Mostrar eventos»: interruptor en el editor de la
  web (sección nueva o en Portada); por defecto activo si hay eventos.
- Sin eventos próximos: el bloque no se pinta.

### 10. Registro y avisos

- Cada evento guarda su historial corto: creado, programado, enviado, publicado,
  rechazado, editado, eliminado (quién y cuándo; el cron figura como
  «Automático»).
- El admin ve el resultado del último proceso diario («Hoy 08:01: 1 publicado,
  1 creado de fijo, 0 errores»). Si hay errores, aviso en Inicio, en
  «Requiere atención».

## Riesgos y dudas

- **Uso declarado a Google**: al pedir la API se declaró uso de solo lectura
  (reseñas). Publicar eventos es escritura. La aprobación es por proyecto y el
  scope es el mismo, así que debería funcionar; si Google pidiera ampliar el caso
  de uso, se ve en la Fase 1 antes de escribir el resto.
- **Revisión de Google**: cada evento pasa una revisión automática (minutos) y
  puede rechazarse por el contenido (por ejemplo, promoción de medicamentos con
  receta). El backoffice enseña el motivo.
- **Token caducado** (p. ej. cambio de contraseña de la cuenta propietaria):
  publicar falla con un aviso claro; se repite la Fase 0, paso 3.
- **Otras farmacias**: igual que las reseñas, el propietario de cada ficha invita
  a la cuenta del proyecto como administrador y se enlaza su ficha desde el
  backoffice.
