# Larokifarm

Herramientas digitales de las farmacias: **las webs públicas**, el **panel de gestión** (backoffice) y los procesos que funcionan solos por detrás.

Esta guía explica **para qué sirve cada cosa, cómo se usa, dónde está cada servicio y qué hacer si algo cambia o pide pago**. No hace falta saber programar para seguirla.
La parte técnica para programadores está en [`docs/DESARROLLO.md`](docs/DESARROLLO.md).

> **El repositorio es público.** Nunca escribas aquí contraseñas, claves ni correos privados. Las claves viven en los paneles de cada servicio (Vercel, Cloudflare, GitHub), nunca en estos archivos.

---

## Índice

1. [El proyecto de un vistazo](#1-el-proyecto-de-un-vistazo)
2. [Las piezas](#2-las-piezas)
3. [Cómo se usa el panel de gestión](#3-cómo-se-usa-el-panel-de-gestión)
4. [Lo que funciona solo](#4-lo-que-funciona-solo)
5. [Servicios externos: qué es cada uno y dónde está](#5-servicios-externos-qué-es-cada-uno-y-dónde-está)
6. [Si un servicio pide pago o se acaba el plan gratuito](#6-si-un-servicio-pide-pago-o-se-acaba-el-plan-gratuito)
7. [Claves y ajustes: qué cambiar cuando cambia algo](#7-claves-y-ajustes-qué-cambiar-cuando-cambia-algo)
8. [Problemas frecuentes](#8-problemas-frecuentes)

---

## 1. El proyecto de un vistazo

```mermaid
flowchart LR
    equipo(["👩‍⚕️ Equipo de la farmacia"]) --> panel["🖥️ Panel de gestión<br/>(backoffice)"]
    panel --> datos[("🗄️ Base de datos<br/>Neon")]
    panel --> archivos[("📁 Fotos y archivos<br/>Cloudflare R2")]
    panel -- "Publicar" --> webs["🌐 Webs de las farmacias<br/>Torrents · Chamarro"]
    panel -- "Eventos" --> google["📍 Ficha de Google Maps"]
    webs --> clientes(["🧑 Clientes de la farmacia"])
    chat["💬 Chat de medicamentos"] --> webs
    inventario["📦 Inventario<br/>(SharePoint)"] -- "cada 6 h" --> chat
```

- **El panel de gestión** es donde trabaja el equipo: edita las webs, concilia albaranes, compara precios, publica eventos en Google y comprueba la legalidad de los proveedores.
- **Las webs** de cada farmacia se generan a partir de lo que se guarda en el panel. Al pulsar **«Publicar cambios»** se actualizan solas en 1–2 minutos.
- **Todo lo demás** (base de datos, fotos, tareas automáticas) vive en servicios externos que se explican en el [apartado 5](#5-servicios-externos-qué-es-cada-uno-y-dónde-está).

---

## 2. Las piezas

| Pieza | Para qué sirve | Quién la usa | Dónde vive |
|---|---|---|---|
| **Panel de gestión** (backoffice) | Gestionar webs, albaranes, precios, eventos, proveedores y usuarios | Equipo de las farmacias y administración | Vercel · [larokifarm.vercel.app](https://larokifarm.vercel.app) |
| **Web de Farmacia Torrents** | Web pública de la farmacia | Clientes | Vercel · [farmaciapediatrica.com](https://www.farmaciapediatrica.com) |
| **Web de Farmacia Chamarro** | Web pública de la farmacia | Clientes | Vercel · [farmaciachamarro.es](https://farmaciachamarro.es) |
| **Chat de medicamentos** | Ventana en las webs para consultar medicamentos con la información oficial (CIMA, AEMPS) y si hay existencias | Clientes | Cloudflare |
| **Sincronización de inventario** | Copia el inventario de la farmacia (Excel en SharePoint) para que el chat diga «Disponible» | Nadie: funciona sola | GitHub (cada 6 h) |
| **Aviso de eventos** | Publica en Google Maps los eventos programados a su hora | Nadie: funciona solo | Cloudflare (cada 15 min) |
| **Puente de precios** | Ayuda al comparador de precios con las webs que bloquean al panel | Nadie: funciona solo | Cloudflare |

---

## 3. Cómo se usa el panel de gestión

Se entra en **[larokifarm.vercel.app](https://larokifarm.vercel.app)** con el correo y la contraseña de cada persona. Cada persona ve **solo lo que tiene activado** (lo decide la administración en *Usuarios*).

| Menú | Qué hace | Cómo se usa |
|---|---|---|
| 🏠 **Inicio** | Resumen de lo pendiente | Se abre al entrar. |
| 🏪 **Mi web / Farmacias** | Editar la web de la farmacia: horario, servicios, fotos, preguntas, textos legales, idiomas… | Se edita y se guarda solo. Para que se vea en internet, pulsa **«Publicar cambios»** (azul). En 1–2 min la web se actualiza. |
| 🧾 **Albaranes** | Compara el albarán del proveedor (PDF) con el pedido (Excel) y marca diferencias de unidades y precios | *Nueva conciliación* → sube los PDF y Excel → revisa lo que sale en rojo/amarillo. Todo queda en *Historial*. Usa inteligencia artificial (Gemini). |
| 💶 **Precios** | Compara el precio de un producto en ~10 farmacias online | *Comparar precio*: escribe el código nacional (CN) o el nombre. *Listas*: sube un Excel con muchos productos y se comparan solos. |
| 📅 **Eventos** | Publica eventos (talleres, campañas…) en la ficha de Google Maps y en la web | Crea el evento, elige «Publicar ahora» o programa un día. Los fijos (cada año) se publican solos. |
| ⚖️ **Legalidad proveedores** | Rellena el **Apéndice 12-2** (registro de legalidad de proveedores) | Ver el apartado siguiente. |
| ✨ **Uso de IA** (solo administración) | Cuánto se gasta en inteligencia artificial por farmacia y límite mensual | Revisar una vez al mes. |
| 👥 **Usuarios** (solo administración) | Crear cuentas, elegir farmacias y qué puede usar cada persona | *Nuevo usuario* → la contraseña temporal se ve **una sola vez**: cópiala y pásasela. |

### ⚖️ Legalidad de proveedores (Apéndice 12-2), paso a paso

```mermaid
flowchart LR
    A["📤 Subir el Excel<br/>del Apéndice 12-2"] --> B["🔎 Se comprueba solo<br/>AESAN · AEMPS · BOT PLUS"]
    B --> C{"¿Todo en verde?"}
    C -- "Sí" --> E["📥 Descargar el<br/>Excel relleno"]
    C -- "Amarillo / rojo" --> D["✍️ Revisar esas celdas<br/>(pulsar y elegir)"]
    D --> E
```

1. **Legalidad proveedores → Nueva revisión.** Sube el Excel del año y pulsa **«Subir y comprobar»**.
2. Empieza a comprobar sola (unos **10–15 minutos** para ~125 proveedores). **No cierres la pestaña**; si se recarga, sigue sola, y si se cierra, se pausa y se puede continuar.
3. Cada celda sale de un color:

   | Color | Significa | Qué hacer |
   |---|---|---|
   | 🟢 Verde | Encontrado | Nada: se escribe en el Excel |
   | 🟡 Amarillo | Dudoso (nombre parecido, varios almacenes…) | Pulsar la celda y elegir el correcto |
   | ⚪ Gris «No figura» | No está en ese registro | Normal en muchos casos. Si debería estar, ⋯ → «Buscar con otra palabra» |
   | 🔴 Rojo | La web oficial no respondió | «Reintentar los errores» |

4. El **resumen** de encima de la tabla dice cuántas hay de cada tipo; **pulsar un número filtra** la tabla.
5. **Descargar Excel relleno.** Solo se escriben las celdas verdes; si quedan amarillas o rojas, avisa antes.
6. **El año siguiente** se reutilizan las decisiones tomadas a mano (por ejemplo, qué almacén de un mayorista se eligió).

Cada celda tiene un enlace a la web oficial para comprobarla a mano (AESAN, AEMPS y BOT PLUS).

---

## 4. Lo que funciona solo

No hay que hacer nada; esta tabla es para saber que existe y dónde mirar si falla.

| Tarea | Cada cuánto | Dónde se ve | Si falla… |
|---|---|---|---|
| <img src="docs/assets/icons/githubactions.svg" width="16" alt=""> Copiar el inventario de SharePoint para el chat | Cada 6 horas | GitHub → *Actions* → «inventory-sync» | El chat deja de mostrar «Disponible» actualizado. Ver [apartado 8](#8-problemas-frecuentes). |
| <img src="docs/assets/icons/cloudflareworkers.svg" width="16" alt=""> Publicar en Google los eventos programados | Cada 15 minutos | Panel → *Eventos* (estado de cada evento) | El evento se queda «Programado» sin salir en Google. |
| <img src="docs/assets/icons/vercel.svg" width="16" alt=""> Actualizar las webs al publicar | Al pulsar «Publicar cambios» | Vercel → proyecto de la web → *Deployments* | La web sigue mostrando la versión anterior (no se rompe). |
| <img src="docs/assets/icons/googlemaps.svg" width="16" alt=""> Copiar las reseñas nuevas de Google a las webs | Cada mañana (06:00) | Panel → *Mi web → Reseñas* | Las webs siguen con las reseñas de la víspera. La administración puede pulsar «Traer reseñas de Google ahora». |
| <img src="docs/assets/icons/githubactions.svg" width="16" alt=""> Comparar listas grandes de precios | Al subir una lista grande | GitHub → *Actions* → «precios-lista» | La lista sale «con error» en el panel, con el motivo. |


---

## 5. Servicios externos: qué es cada uno y dónde está

Todos tienen **plan gratuito** y hoy funcionan dentro de él. Las cuentas son de la **empresa** (no personales).

| | Servicio | Para qué se usa | Si deja de funcionar… | Dónde entrar |
|---|---|---|---|---|
| <img src="docs/assets/icons/vercel.svg" width="28" alt="Vercel"> | **Vercel** | Aloja el panel de gestión y las dos webs | No se puede entrar al panel / las webs no cargan | [vercel.com](https://vercel.com) → proyectos `larokifarm`, `larokifarm-torrents`, `larokifarm-chamarro` |
| <img src="docs/assets/icons/neon.svg" width="28" alt="Neon"> | **Neon** | Base de datos: usuarios, contenido de las webs, conciliaciones, precios, eventos, proveedores | **El panel deja de funcionar entero** y las webs no se pueden volver a publicar | [console.neon.tech](https://console.neon.tech) |
| <img src="docs/assets/icons/cloudflare.svg" width="28" alt="Cloudflare"> | **Cloudflare** | **R2**: fotos de las webs y archivos subidos (PDF, Excel). **Workers**: aviso de eventos, puente de precios e inventario del chat. **Pages**: el chat de medicamentos | Sin fotos en las webs, sin chat, sin eventos automáticos | [dash.cloudflare.com](https://dash.cloudflare.com) (cuenta de empresa) |
| <img src="docs/assets/icons/github.svg" width="28" alt="GitHub"> | **GitHub** | Guarda el código y ejecuta las tareas automáticas (*Actions*) | No se actualiza el inventario del chat ni las listas grandes de precios | [github.com/larokifarmdigital/larokifarm](https://github.com/larokifarmdigital/larokifarm) |
| <img src="docs/assets/icons/googlegemini.svg" width="28" alt="Gemini"> | **Google Gemini** (IA) | Lee los PDF de los albaranes | Las conciliaciones fallan | [aistudio.google.com](https://aistudio.google.com) |
| <img src="docs/assets/icons/googlemaps.svg" width="28" alt="Google Business Profile"> | **Google Business Profile** | Publicar eventos en la ficha de Google Maps y copiar sus reseñas a las webs | Los eventos no salen en Google y las reseñas nuevas no llegan a las webs | [console.cloud.google.com](https://console.cloud.google.com) (proyecto `larokifarm-resenas`) |
| <img src="docs/assets/icons/microsoft-excel-logo.svg" width="28" alt="SharePoint"> | **Microsoft SharePoint** | Excel del inventario de la farmacia | El chat no actualiza las existencias | Cuenta Microsoft de la farmacia |
| <img src="docs/assets/icons/envelope-simple.svg" width="28" alt="Web3Forms"> | **Web3Forms** | Envía por correo los mensajes de «Ayuda y soporte» y los errores reportados | Los avisos no llegan al correo (lo demás funciona) | [web3forms.com](https://web3forms.com) |
| <img src="docs/assets/icons/pill.svg" width="28" alt="BOT PLUS"> | **BOT PLUS** (Consejo General de Farmacéuticos) | Columna D del Apéndice 12-2, con la cuenta de la farmacia | La columna BOT PLUS sale en rojo; se puede marcar a mano | [botplusweb.farmaceuticos.com](https://botplusweb.farmaceuticos.com) |
| <img src="docs/assets/icons/bank.svg" width="28" alt="Registros oficiales"> | **AESAN y AEMPS** (registros públicos) | Columnas C, E y F del Apéndice 12-2; CIMA para el chat | Esas columnas salen en rojo un rato; «Reintentar los errores» | Webs públicas, sin cuenta |
| <img src="docs/assets/icons/globe.svg" width="28" alt="Dominios"> | **Dominios** (`farmaciapediatrica.com`, `farmaciachamarro.es`) | La dirección de cada web | **Si caduca el dominio, la web desaparece** | En la empresa donde se compró cada dominio. Comprobad que la renovación anual es automática |

```mermaid
flowchart TB
    subgraph Vercel["Vercel"]
        BO["Panel de gestión"]
        WT["Web Torrents"]
        WC["Web Chamarro"]
    end
    subgraph Cloudflare["Cloudflare"]
        R2[("R2: fotos y archivos")]
        CRON["Aviso de eventos"]
        PUENTE["Puente de precios"]
        CHAT["Chat de medicamentos"]
    end
    subgraph GitHub["GitHub Actions"]
        INV["Inventario cada 6 h"]
        LISTAS["Listas de precios"]
    end
    NEON[("Neon: base de datos")]
    BO --- NEON
    BO --- R2
    BO -- "publicar" --> WT & WC
    CRON -- "cada 15 min" --> BO
    BO --> PUENTE
    BO -- "lanza" --> LISTAS
    LISTAS --- NEON
    INV --> CHAT
    CHAT --> WT & WC
```

---

## 6. Si un servicio pide pago o se acaba el plan gratuito

Los servicios **avisan por correo** al acercarse al límite, al correo de la cuenta. **Revisad ese buzón.** Si llega un aviso, se pasa al plan de pago añadiendo una tarjeta. Los precios cambian; consultadlos en el enlace de cada uno.

> **Cómo saber si es esto:** si algo deja de funcionar de golpe a final o principio de mes, entra en el panel del servicio: suele aparecer un aviso arriba («usage limit», «quota exceeded», «upgrade»).

### <img src="docs/assets/icons/neon.svg" width="20" alt=""> Neon (base de datos) — el más importante

- **Qué se nota:** el panel no carga o da error al entrar; nada se guarda.
- **Cómo pasar a pago:** [console.neon.tech](https://console.neon.tech) → menú **Billing** → **Upgrade** → elegir plan → añadir tarjeta.
- **Precios:** [neon.com/pricing](https://neon.com/pricing)
- Los datos **no se pierden** al pasar de plan.

### <img src="docs/assets/icons/vercel.svg" width="20" alt=""> Vercel (panel y webs)

- **Qué se nota:** las webs o el panel muestran una página de error de Vercel; no se publican cambios.
- **Cómo pasar a pago:** [vercel.com](https://vercel.com) → equipo → **Settings → Billing** → **Upgrade to Pro** → añadir tarjeta. Se paga por equipo, no por web.
- **Importante:** el plan gratuito de Vercel (*Hobby*) es para uso personal. Si Vercel avisa de uso comercial, hay que pasar a **Pro**.
- **Precios:** [vercel.com/pricing](https://vercel.com/pricing)

### <img src="docs/assets/icons/cloudflare.svg" width="20" alt=""> Cloudflare (fotos, chat, eventos automáticos)

- **Qué se nota:** las fotos de las webs no cargan (R2), el chat no responde o los eventos programados no salen.
- **Cómo pasar a pago:** [dash.cloudflare.com](https://dash.cloudflare.com) → **Manage account → Billing** → añadir método de pago. Para los Workers: **Workers & Pages → Plans** → plan de pago. R2 cobra solo lo que pasa del gratuito.
- **Precios:** [cloudflare.com/plans/developer-platform](https://www.cloudflare.com/plans/developer-platform/)

### <img src="docs/assets/icons/github.svg" width="20" alt=""> GitHub (tareas automáticas)

- **Qué se nota:** en *Actions* las tareas salen con error de minutos o *billing*; el inventario del chat deja de actualizarse.
- **Cómo pasar a pago:** [github.com](https://github.com) → organización `larokifarmdigital` → **Settings → Billing and plans** → añadir método de pago o plan.
- **Precios:** [github.com/pricing](https://github.com/pricing)

### <img src="docs/assets/icons/googlegemini.svg" width="20" alt=""> Google Gemini (IA de los albaranes)

- **Qué se nota:** las conciliaciones fallan con un error de cuota o límite.
- **Cómo pasar a pago:** [aistudio.google.com](https://aistudio.google.com) → **Get API key** → en la clave, **Set up billing** (vincula una cuenta de facturación de Google Cloud con tarjeta). La clave no cambia.
- **Control del gasto:** en el panel, **Uso de IA** muestra lo gastado por farmacia y permite poner un límite mensual.
- **Precios:** [ai.google.dev/pricing](https://ai.google.dev/pricing)

### <img src="docs/assets/icons/envelope-simple.svg" width="20" alt=""> Web3Forms (correos de ayuda)

- **Qué se nota:** dejan de llegar los correos de «Ayuda y soporte». El resto funciona.
- **Cómo pasar a pago:** [web3forms.com](https://web3forms.com) → cuenta → plan de pago.

---

## 7. Claves y ajustes: qué cambiar cuando cambia algo

Las claves (contraseñas de servicios) están guardadas **en el panel de cada servicio**, no en el código:

| Dónde se guardan | Cómo llegar |
|---|---|
| **Vercel** (panel y webs) | Proyecto → **Settings → Environment Variables**. Después de cambiar una: **Deployments → ⋯ del último → Redeploy**. |
| **Cloudflare** (Workers) | **Workers & Pages** → el worker → **Settings → Variables and Secrets**. |
| **GitHub** (tareas automáticas) | Repositorio → **Settings → Secrets and variables → Actions**. |

La lista completa de nombres, sin valores, está en [`apps/backoffice/.env.example`](apps/backoffice/.env.example).

### Si cambia algo, qué hay que actualizar

| Si… | Hay que cambiar | Dónde |
|---|---|---|
| Se cambia la **contraseña de BOT PLUS** | `BOTPLUS_CLAVE` (y `BOTPLUS_USUARIO` si cambia el usuario) | Vercel → `larokifarm` → Redeploy |
| Se quiere recibir la **ayuda en otro correo** | Crear una clave nueva en Web3Forms con ese correo → `NEXT_PUBLIC_WEB3FORMS_KEY` | Vercel → `larokifarm` → Redeploy |
| Se cambia la **base de datos** (otra cuenta o proyecto de Neon) | `DATABASE_URL` y `DIRECT_DATABASE_URL` | Vercel → `larokifarm` **y** GitHub → secreto `DATABASE_URL` |
| Se cambia la **clave de Gemini** | `GEMINI_API_KEY` | Vercel → `larokifarm` → Redeploy |
| Caduca el **secreto de Microsoft** (inventario del chat) | Crear uno nuevo en Microsoft Entra → `AZURE_CLIENT_SECRET` | GitHub → secretos de *Actions* |
| Google deja de aceptar el **permiso de la ficha** (eventos y reseñas) | `GOOGLE_REFRESH_TOKEN` (pasos en [`docs/plan-eventos-google.md`](docs/plan-eventos-google.md)) | Vercel → `larokifarm` → Redeploy |
| Se cambia el **secreto del aviso de eventos** | `CRON_SECRET`, **el mismo valor en los dos sitios** | Vercel → `larokifarm` **y** Cloudflare → `larokifarm-eventos-cron` |
| Se cambia la **dirección del panel** (otro dominio) | `AUTH_URL` y `BACKOFFICE_PUBLIC_URL`; en las webs, `BACKOFFICE_URL` | Vercel → los tres proyectos |
| Se añade una **farmacia nueva con web** | Se crea en el panel (*Farmacias → Nueva*). Su web la monta un programador: ver [`docs/DESARROLLO.md`](docs/DESARROLLO.md) | — |

> ⚠️ **No cambies nunca `ENCRYPTION_KEY`** ni **`AUTH_SECRET`**. La primera cifra las claves de IA propias de cada farmacia (se perderían); la segunda cerraría la sesión de todo el mundo.

---

## 8. Problemas frecuentes

| Síntoma | Causa probable | Qué hacer |
|---|---|---|
| No se puede entrar al panel | Neon o Vercel sin cuota, o contraseña | Mirar avisos en Neon y Vercel ([apartado 6](#6-si-un-servicio-pide-pago-o-se-acaba-el-plan-gratuito)). Si es la contraseña, la administración la restablece en *Usuarios*. |
| Publico y la web no cambia | El despliegue tarda o falló | Esperar 2–3 minutos. Si sigue igual: Vercel → proyecto de la web → *Deployments* → ver el error. |
| Las fotos de la web no salen | Cloudflare R2 | Mirar avisos en Cloudflare → R2. |
| El chat no dice «Disponible» o está desactualizado | Falló la copia del inventario | GitHub → *Actions* → «inventory-sync»: si está en rojo, abrirlo. Suele ser el secreto de Microsoft caducado ([apartado 7](#7-claves-y-ajustes-qué-cambiar-cuando-cambia-algo)). |
| Un evento programado no sale en Google | El aviso de eventos o el permiso de Google | Panel → *Eventos* → el estado del evento dice el motivo. |
| Legalidad: muchas celdas en rojo | Una web oficial (AESAN, AEMPS) estaba caída | Esperar y pulsar «Reintentar los errores». |
| Legalidad: BOT PLUS en rojo | Contraseña de BOT PLUS cambiada | Actualizar `BOTPLUS_CLAVE` ([apartado 7](#7-claves-y-ajustes-qué-cambiar-cuando-cambia-algo)). Mientras, se marca a mano en ⋯. |
| Albaranes: error al conciliar | Cuota de Gemini o límite mensual de la farmacia | Panel → *Uso de IA*; si es la cuota de Google, ver Gemini en el [apartado 6](#6-si-un-servicio-pide-pago-o-se-acaba-el-plan-gratuito). |
| La web no muestra una reseña nueva de Google | Se copian una vez al día, por la mañana | Esperar a mañana, o *Mi web → Reseñas* → «Traer reseñas de Google ahora» (administración). Revisar también que esa reseña no esté ocultada y cumpla las reglas de la sección. |
| Los correos de «Ayuda» no llegan | Web3Forms | Revisar la carpeta de spam y la cuenta de Web3Forms. |

---

<sub>Iconos de marcas: [Simple Icons](https://simpleicons.org) (CC0). Iconos genéricos: [Phosphor](https://phosphoricons.com) (MIT).</sub>
