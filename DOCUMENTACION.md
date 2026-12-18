# Link The Date — Documentación del proyecto

Invitaciones digitales de boda, multi-tenant. Cada anfitrión tiene su propio
subdominio y dashboard, crea eventos, carga su lista de invitados y le manda a
cada uno un **link personal** con una invitación diseñada a su nombre, donde
confirma asistencia.

> Documento vivo del estado real del código (revisado el 3 de diciembre de 2026).
> Es la referencia completa; los demás `.md` de la raíz son entradas más cortas
> y apuntan aquí: [`README.md`](README.md) para arrancar,
> [`INSTRUCCIONES.md`](INSTRUCCIONES.md) para instalar desde cero,
> [`RESUMEN.md`](RESUMEN.md) para el estado del proyecto y los `SQL_*.md` para
> el esquema.

---

## 1. Tabla de contenido

- [2. En una frase](#2-en-una-frase)
- [3. Stack](#3-stack)
- [4. Arranque rápido](#4-arranque-rápido)
- [5. Mapa del repositorio](#5-mapa-del-repositorio)
- [6. Modelo de datos](#6-modelo-de-datos)
- [7. Multi-tenant y rutas](#7-multi-tenant-y-rutas)
- [8. Autenticación y autorización](#8-autenticación-y-autorización)
- [9. API HTTP](#9-api-http)
- [10. Flujos principales](#10-flujos-principales)
- [11. Plantillas de invitación](#11-plantillas-de-invitación)
- [12. Personalización de textos y fuentes](#12-personalización-de-textos-y-fuentes)
- [13. Imágenes y Storage](#13-imágenes-y-storage)
- [14. Códigos QR](#14-códigos-qr)
- [15. Convenciones que importan](#15-convenciones-que-importan)
- [16. Tareas comunes](#16-tareas-comunes)
- [17. Estado del repositorio y deuda técnica](#17-estado-del-repositorio-y-deuda-técnica)

---

## 2. En una frase

Tres audiencias, tres superficies:

| Quién | Dónde entra | Qué hace |
| --- | --- | --- |
| **Anfitrión** | `/u/<tenant>/dashboard` | Crea eventos, edita la invitación, administra invitados, imprime QR |
| **Invitado** | `/i/<token>/<nombre>` | Ve *su* invitación personalizada y confirma asistencia |
| **Público** | `/events/<slug>` | Ve el evento sin link personal (sin RSVP individual) |

---

## 3. Stack

| Capa | Tecnología |
| --- | --- |
| Framework | Next.js 14.2 (App Router, JavaScript, `output: 'standalone'`) |
| UI | React 18, Tailwind CSS 3.4, shadcn/ui sobre Radix (27 paquetes) |
| Backend | Route Handlers de Next (`runtime = "nodejs"`) |
| Base de datos / Auth / Storage | Supabase (Postgres + RLS, Auth por email+contraseña, bucket público) |
| Clientes Supabase | `@supabase/ssr` 0.8 (navegador y servidor con cookies), `@supabase/supabase-js` 2.90 (service role) |
| QR | `qrcode` 1.5 |
| Iconos | `lucide-react` |

No hay tests automatizados. `tests/` sólo contiene un `__init__.py` vacío, resto
de la plantilla original.

### Alias de imports

`jsconfig.json` mapea `@/*` a la raíz del proyecto. Se usa en todo el código:
`@/lib/...`, `@/components/...`, `@/app/...`.

---

## 4. Arranque rápido

```bash
cp .env.example .env    # y llena los valores reales
npm install
npm run dev             # http://localhost:3000
```

### Variables de entorno

| Variable | Para qué | Secreta |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Proyecto de Supabase | no |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Cliente de navegador y de sesión (respeta RLS) | no |
| `SUPABASE_SERVICE_ROLE_KEY` | Route handlers; **ignora RLS por completo** | **sí** |
| `NEXT_PUBLIC_BASE_URL` / `NEXT_PUBLIC_SITE_URL` | URL pública del sitio, sin slash final | no |
| `NEXT_PUBLIC_ROOT_DOMAIN` | Dominio raíz para los subdominios | no |
| `CORS_ORIGINS` | Opcional; si falta, los headers abren CORS a `*` | no |

> La `SUPABASE_SERVICE_ROLE_KEY` salta todas las políticas RLS. Cualquier route
> handler que la use tiene que verificar sesión y propiedad **a mano** — ver
> [§8](#8-autenticación-y-autorización).

### Scripts

| Script | Qué hace |
| --- | --- |
| `npm run dev` | Dev server en `0.0.0.0:3000`, con `--max-old-space-size=512` |
| `npm run build` | Build de producción |
| `npm start` | Sirve el build |

`.claude/launch.json` define el mismo dev server para que las herramientas del
editor lo levanten solas.

### Configuración de Supabase

1. Corre el SQL base de [`SQL_SETUP.md`](SQL_SETUP.md) (tablas, RLS, índices).
2. Corre las migraciones de columnas: [`SQL_TEMPLATES.md`](SQL_TEMPLATES.md),
   [`SQL_IMAGES.md`](SQL_IMAGES.md) y los archivos de [`db/`](db).
3. Configura las URLs de redirección de Auth: [`SUPABASE_AUTH_CONFIG.md`](SUPABASE_AUTH_CONFIG.md).

Las migraciones están repartidas entre archivos `.md` en la raíz y `.sql` en
`db/`, y no hay historial de migraciones versionado: el esquema real manda.

---

## 5. Mapa del repositorio

```
app/
  api/
    events/[slug]/route.js   GET evento público por slug
    guests/route.js          CRUD de invitados (privado)
    invite/route.js          GET invitación por token (público)
    rsvp/route.js            GET/POST confirmación (público, con token)
    tenants/route.js         disponibilidad de subdominio + alta de tenant
  auth/callback/             verificación de email tras el registro
  auth/reset-password/       debería recuperar la contraseña; hoy es copia de register/
  login/  register/          entrada y alta de anfitriones
  dashboard/page.js          dashboard real (orquestador)
  u/[tenant]/
    dashboard/page.js        wrapper que reexporta el dashboard
    dashboard/qr/[eventId]/  hojas de QR para imprimir
    events/[slug]/page.js    evento público bajo el tenant
  events/[slug]/page.js      evento público (legado)
  i/[token]/[[...slug]]/     INVITACIÓN PERSONAL — la pantalla principal del invitado
  guests/                    página suelta, legado (ver §17)
  templates/
    plantilla_v1/            "Clásica"
    plantilla_dusk/          "Dusk"
    plantilla_olivos/        "Olivos" (+ content.js con sus slots editables)

components/
  dashboard/                 Sidebar, EventsSection, GuestsSection, EventForm,
                             ImageUploader, primitives, theme, useDashboard
  ui/                        shadcn/ui (~50 componentes)

lib/
  auth/guards.js             sesión + propiedad para route handlers
  dashboard/utils.js         slugs, fechas "de pared", EVENT_COLUMNS
  features.js                interruptores de funciones provisionales
  qr/inviteQr.js             link del invitado y su QR
  supabase/                  client (navegador), server (cookies), admin, middleware
  templates/index.js         registro de plantillas
  templates/fonts.js         catálogo de fuentes
  upload/uploadImage.js      subida a Storage

db/                          migraciones SQL sueltas
middleware.js                protección de rutas y resolución de tenant
public/fonts/                fuentes propias (Ancora, Tokyo Dreams, Romance Dream)
public/template/             imágenes de las plantillas
```

---

## 6. Modelo de datos

Seis tablas en `public`. Las columnas de abajo son las que existen de verdad en
el proyecto de Supabase.

```
auth.users
   │
   ├──< organizations (created_by)
   │        │
   │        ├──< organization_members (org_id, user_id, role)
   │        ├──< tenants (org_id, owner_id, subdomain)
   │        └──< events (org_id)
   │                 │
   │                 └──< guests (event_id, token)
   │                          │
   │                          └──< rsvps (guest_id)
```

### `organizations`
`id`, `name`, `slug`, `subdomain`, `created_by`, `created_at`

### `organization_members`
`id`, `org_id`, `user_id`, `role` (`owner` | `member`), `created_at`
Único por `(org_id, user_id)`.

### `tenants`
`id`, `subdomain`, `org_id`, `owner_id`, `display_name`, `status`, `created_at`

El subdominio es la identidad pública del anfitrión. **Ojo:** no todas las
organizaciones tienen tenant — hay orgs creadas desde el dashboard que sólo
tienen fila en `organization_members`.

### `events`
Es la tabla gorda (~38 columnas). Agrupadas:

| Grupo | Columnas |
| --- | --- |
| Identidad | `id`, `org_id`, `name`, `slug`, `created_at`, `updated_at` |
| Fecha | `event_date` (DATE), `event_datetime` (hora de pared, ver [§15](#15-convenciones-que-importan)) |
| Lugar | `location`, `venue_name`, `location_url` |
| Contenido | `description`, `couple_name`, `main_message`, `dress_code_text`, `kids_policy_text` |
| Regalos | `gift_url_1`, `gift_url_2`, `gift_label_1`, `gift_label_2`, `gifts_message` |
| Banco | `bank_account`, `bank_name`, `bank_holder`, `bank_account_holder` |
| Interruptores | `show_dress_code`, `show_kids_policy`, `show_gifts`, `show_bank`, `show_table` |
| Diseño | `template` (slug de plantilla), `template_id`, `customization` (JSONB) |
| Imágenes | `cover_url`, `gallery_urls` (TEXT[]) |
| RSVP | `rsvp_deadline` (DATE), `rsvp_deadline_label` |
| Idioma | `language` (`es` por defecto) |

`lib/dashboard/utils.js` exporta `EVENT_COLUMNS`, la lista que el dashboard pide
a Supabase. Si agregas una columna que el dashboard deba leer, va ahí también.

### `guests`
`id`, `event_id`, `name`, `email`, `phone`, `max_guests` (pases), `token`,
`table_assignment`, `created_at`, `updated_at`

**`token` es el secreto de la invitación**: un UUID que da acceso a
`/i/<token>/<nombre>` y permite confirmar en nombre de esa persona. No debe
salir de la API sin verificar propiedad.

### `rsvps`
`id`, `guest_id` (único), `attending` (boolean), `party_size`, `note`, `updated_at`

Un RSVP por invitado, por `upsert` con `onConflict: "guest_id"`. La columna
`note` existe en la base pero el código no la lee ni la escribe.

### RPC

`create_tenant(p_user_id, p_subdomain, p_org_name, p_display_name)` crea
organización + miembro + tenant en una sola transacción. La llama
`POST /api/tenants`.

---

## 7. Multi-tenant y rutas

Hay **dos** formas de llegar al mismo contenido:

- **Por path:** `/u/<subdominio>/dashboard` — lo que se usa hoy.
- **Por subdominio:** `<subdominio>.linkthedate.mx` — `next.config.js` tiene un
  rewrite `beforeFiles` que hace que cualquier subdominio sirva las mismas rutas.

### [`middleware.js`](middleware.js)

Corre en todas las rutas salvo estáticos. Resuelve el usuario con
`createServerClient` leyendo cookies y después:

| Ruta | Comportamiento |
| --- | --- |
| `/u/<tenant>/dashboard*` | Sin sesión → `/login`. Con sesión que no es dueña de ese tenant (`tenants.owner_id`) → redirige a *su* dashboard, o a `/login` si no tiene tenant |
| `/login`, `/register` | Con sesión → redirige a su dashboard |
| `/dashboard*` (legado) | Redirige a `/u/<tenant>/dashboard` |

El middleware protege **páginas**, no rutas de API: `/api/*` no pasa por ninguna
de estas comprobaciones.

### Rutas públicas (sin sesión)

`/`, `/login`, `/register`, `/auth/*`, `/events/<slug>`, `/i/<token>/<nombre>`,
y las APIs `invite`, `rsvp`, `events/[slug]`, `GET /api/tenants`.

---

## 8. Autenticación y autorización

**Auth: email + contraseña** (`signUp` / `signInWithPassword`), con verificación
por email que aterriza en `/auth/callback`. No es magic link, aunque alguna
pantalla de Supabase lo nombre así.

Hay tres clientes de Supabase y cada uno tiene su lugar:

| Archivo | Llave | Dónde se usa | RLS |
| --- | --- | --- | --- |
| [`lib/supabase/client.js`](lib/supabase/client.js) | anon | Componentes de navegador | sí |
| [`lib/supabase/server.js`](lib/supabase/server.js) | anon + cookies | Resolver la sesión en el servidor | sí |
| [`lib/supabase/admin.js`](lib/supabase/admin.js) y los `supaAdmin()` locales | **service role** | Route handlers | **no** |

### Las dos capas de defensa

1. **RLS**, para todo lo que el navegador consulta directo con la llave anon
   (el dashboard lee `organizations` y `events` así). Las políticas están en
   [`SQL_SETUP.md`](SQL_SETUP.md).
2. **Guardias explícitas**, para lo que pasa por un route handler con la llave
   de servicio. Sin ellas el endpoint queda abierto a internet.

### [`lib/auth/guards.js`](lib/auth/guards.js)

Resuelve la sesión por cookies y verifica propiedad siguiendo el camino
`guests.event_id → events.org_id → organización`. Acepta como dueño a quien
cumpla **cualquiera** de estas tres, porque no todas las orgs tienen tenant:

1. fila en `organization_members` — el camino normal del dashboard
2. `tenants(org_id).owner_id` — el mismo patrón del middleware
3. `organizations.created_by` — respaldo para orgs antiguas

```js
const supabase = supaAdmin();
const guard = await requireEventOwner(supabase, event_id);  // o requireGuestOwner(supabase, guestId)
if (guard.error) return guard.error;   // 401 sin sesión · 403 ajeno · 404 inexistente
```

Exporta además `getSessionUser()`, `userOwnsOrg()` y los helpers
`unauthorized()` / `forbidden()` / `notFound()`.

---

## 9. API HTTP

| Método y ruta | Acceso | Qué hace |
| --- | --- | --- |
| `GET /api/guests?event_id=` | **Dueño del evento** | Lista invitados con su RSVP y su `token` |
| `POST /api/guests` | **Dueño del evento** | Alta de invitado; genera el `token` |
| `PATCH /api/guests` | **Dueño del invitado** | Edita nombre, email, teléfono, pases, mesa |
| `DELETE /api/guests?id=` | **Dueño del invitado** | Borra el RSVP y luego el invitado |
| `GET /api/invite?token=` | Público *con token* | Invitación completa: `{ guest, event, rsvp }` |
| `GET /api/rsvp?token=` | Público *con token* | RSVP de un invitado |
| `POST /api/rsvp` | Público *con token* | Upsert de `{ token, attending, party_size }`; acota `party_size` a `max_guests` |
| `GET /api/events/<slug>` | Público | Evento por slug |
| `GET /api/tenants?subdomain=` | Público | ¿Está libre el subdominio? |
| `POST /api/tenants` | **Sesión** | Crea org + miembro + tenant para el usuario de la sesión (RPC `create_tenant`); uno por cuenta |

Notas:

- Todos corren en `runtime = "nodejs"` y responden errores como `{ error: "..." }`.
- `/api/guests` y `POST /api/tenants` exigen sesión. `invite` y `rsvp` son
  públicos a propósito: el token *es* la credencial del invitado. `guest_id` ya
  no basta para confirmar, porque viaja en la respuesta de `/api/invite` y no es
  secreto. `GET /api/events/<slug>` sigue abierto: ver
  [§17](#17-estado-del-repositorio-y-deuda-técnica).
- `/api/invite` responde con `Cache-Control: no-store`.
- `POST /api/tenants` depende de que Supabase confirme el email solo
  (`mailer_autoconfirm`): así `signUp` deja la sesión en cookies. Si se activa la
  confirmación por email, el registro dejará de crear el tenant.

---

## 10. Flujos principales

### Registro de un anfitrión

1. `/register` pide nombre, subdominio, email y contraseña (mínimo 8).
2. Valida el subdominio contra `GET /api/tenants?subdomain=` mientras escribe.
3. `supabase.auth.signUp` con `emailRedirectTo` a `/auth/callback`.
4. `POST /api/tenants` → RPC `create_tenant` → organización + miembro `owner` + tenant.
5. Pantalla de "revisa tu email" con su URL de dashboard.

### Crear y editar un evento

`EventForm` escribe directo a Supabase con la llave anon (RLS lo acota a su org).
El formulario cubre datos del evento, textos, interruptores de secciones,
plantilla, imágenes, fecha límite de RSVP y la personalización de textos/fuentes.

### Invitar

1. En `GuestsSection` el anfitrión agrega invitados (nombre, pases, email,
   teléfono, mesa). `POST /api/guests` genera el `token`.
2. "Copiar" pone en el portapapeles `/i/<token>/<nombre-slug>`.
3. Ese link se manda por WhatsApp/email, o se imprime como QR.

### Confirmar asistencia (invitado)

1. Abre `/i/<token>/<nombre>` — una página de cliente.
2. Pide `GET /api/invite?token=` y recibe `{ guest, event, rsvp }`.
3. `getTemplate(event.template)` elige el componente de plantilla y lo renderiza
   con el contrato `({ event, guest, rsvp })`.
4. Al confirmar, la plantilla manda `POST /api/rsvp` con `guest.token`; la API
   resuelve el invitado por token y hace upsert. El dashboard lo ve en el acto.

### Estadísticas

`useDashboard` calcula `rsvpStats`: `yes`, `no`, `pending` y `confirmed`
(la suma de `party_size` de quienes dijeron que sí).

---

## 11. Plantillas de invitación

Registradas en [`lib/templates/index.js`](lib/templates/index.js). La columna
`events.template` guarda el slug; si está vacío o no existe, cae a
`DEFAULT_TEMPLATE` (`plantilla_v1`).

| Slug | Nombre | Estilo | Galería |
| --- | --- | --- | --- |
| `plantilla_v1` | Clásica | Romántico estilo carta, con mesas de regalos | 3 |
| `plantilla_dusk` | Dusk | Otoñal, sobrio, tipografía editorial | 3 |
| `plantilla_olivos` | Olivos | Editorial moderno, crema y azul empolvado; cada sección encabezada por una foto a sangre; intro de sobre sellado | 10 |

### Agregar una plantilla

1. Crea `app/templates/plantilla_<slug>/Plantilla<Nombre>.jsx` con el contrato
   `({ event, guest, rsvp }) => JSX`.
2. Añade la entrada en `TEMPLATES` con `slug`, `name`, `description`,
   `component`, `gallerySize` y `supports` (`dressCode`, `kidsPolicy`, `gifts`,
   `bank`, `countdown`).
3. Si quieres textos/fuentes editables, exporta sus slots y pásalos como
   `contentSlots` / `contentSections` (ver [§12](#12-personalización-de-textos-y-fuentes)).

El slug no se cambia una vez que hay eventos usándolo.

---

## 12. Personalización de textos y fuentes

La columna JSONB `events.customization` guarda los overrides por "slot":

```json
{ "cover_intro": { "text": "¡Nos casamos!", "font": "playfair" } }
```

Hoy sólo **Olivos** declara slots, en
[`app/templates/plantilla_olivos/content.js`](app/templates/plantilla_olivos/content.js):
nueve secciones (Sobre, Portada, Saludo, Cuenta regresiva, Celebración,
Vestimenta, Mesa de regalos, Galería, RSVP) con sus textos por defecto.

Cada slot declara `key`, `section`, `label`, `default`, `font`, `multiline` y
`textEditable`. Con `textEditable: false` el contenido viene de otro campo del
evento (nombres de los novios, nombre del invitado, mensaje principal) y en el
dashboard sólo se personaliza la **fuente**.

### Catálogo de fuentes

[`lib/templates/fonts.js`](lib/templates/fonts.js) — serif, script, sans y mono.
Las de Google traen un fragmento `g` para armar la URL; las propias del estudio
(**Ancora**, **Tokyo Dreams**, **Romance Dream**) traen `src` y se emiten como
`@font-face` desde `public/fonts/`.

> Tokyo Dreams no trae mayúsculas acentuadas (Á É Í Ó Ú Ñ): evítala en textos en
> versales que puedan llevar acento.

Las claves (`playfair`, `pinyon`, `ancora`…) son lo que se guarda en la base: no
se cambian una vez en uso.

---

## 13. Imágenes y Storage

[`lib/upload/uploadImage.js`](lib/upload/uploadImage.js), bucket público
`event-images`.

- Formatos: JPG, PNG, WEBP, GIF. Máximo 5 MB.
- Path: `{user_id}/{event_id}/{slot}-{timestamp}.{ext}`, donde `slot` es `cover`
  o `gallery-<n>`. **El primer segmento es lo que verifican las políticas RLS**
  del bucket, así que no cambies el formato del path a la ligera.
- `deleteEventImageByUrl(url)` deduce el path desde la URL pública y borra.
- La portada vive en `events.cover_url` y la galería en `events.gallery_urls`
  (array), con tope según el `gallerySize` de la plantilla.

El SQL del bucket y sus políticas está en [`SQL_IMAGES.md`](SQL_IMAGES.md).

---

## 14. Códigos QR

Función provisional, detrás de `FEATURE_QR` en
[`lib/features.js`](lib/features.js). Pon la bandera en `false` y desaparece de
la interfaz sin tocar nada más.

- [`lib/qr/inviteQr.js`](lib/qr/inviteQr.js) arma el mismo link que el botón
  "Copiar" y lo codifica como SVG (vectorial, para imprimir) o PNG.
- Un QR suelto por invitado, desde `GuestsSection`.
- Hojas A4 para recortar en
  [`app/u/[tenant]/dashboard/qr/[eventId]/page.js`](app/u/[tenant]/dashboard/qr/[eventId]/page.js):
  tres tamaños (30/38/46 mm), guías de corte punteadas y estilos de impresión.

El QR vive **sólo en el dashboard**: la invitación que ve el invitado nunca
muestra uno.

---

## 15. Convenciones que importan

### La hora es "de pared", nunca UTC

La fecha y hora del evento es un valor **fijo**: la hora que escribe el anfitrión
es la que ve todo el mundo, sin convertirse a la zona horaria de quien abre la
invitación. Para lograrlo el código **nunca** pasa el valor por `new Date(iso)`;
lee los componentes literales del string con las utilidades de
[`lib/dashboard/utils.js`](lib/dashboard/utils.js):

`wallClockParts()`, `wallClockISO()`, `eventTimeText()`, `toIsoOrNull()`,
`dateOnly()`, `isoToDateTimeLocal()`.

Si tocas fechas, úsalas. Un `new Date()` suelto rompe el countdown para quien
abra la invitación desde otra zona.

### Slugs

`slugify()` (máx. 60 caracteres, para eventos) y `slugifyName()` (sin tope, para
el nombre en el link del invitado). Ambos quitan acentos y normalizan.

### Idioma

`events.language` (`es` | `en`) decide el locale de las fechas vía `localeOf()`.
`rsvpDeadlineText()` arma la frase de fecha límite, y respeta
`rsvp_deadline_label` si el anfitrión escribió la suya — con `{fecha}` como token
sustituible.

### Interruptores de secciones

Las columnas `show_*` de `events` encienden y apagan bloques de la invitación.
Lo que la plantilla declara en `supports` acota cuáles tienen efecto.

---

## 16. Tareas comunes

**Agregar un campo al evento**
1. `ALTER TABLE` en un archivo nuevo de `db/`.
2. Agrégalo a `EVENT_COLUMNS` en `lib/dashboard/utils.js`.
3. Agrégalo al `select` de `app/api/invite/route.js` y `app/api/events/[slug]/route.js`.
4. Agrégalo al `insert`/`update` de `useDashboard.js` y al formulario `EventForm.jsx`.
5. Úsalo en la plantilla.

**Proteger un endpoint nuevo que use la llave de servicio**
Importa `requireEventOwner` o `requireGuestOwner` de `@/lib/auth/guards` y
devuelve `guard.error` antes de tocar datos. Ver `app/api/guests/route.js`.

**Quitar una función provisional**
Pon su bandera en `false` en `lib/features.js`; para borrarla del todo, busca el
nombre de la bandera con grep y elimina los bloques que la usan.

---

## 17. Estado del repositorio y deuda técnica

### Despliegue

Los proyectos de Vercel `link-the-date-v1` (`link-the-date-v1.vercel.app`) y
`andy_y_emi` (`andy-y-emilio.vercel.app`) salen del mismo repo y se despliegan
solos con cada push a `main`. Cada rama genera un preview protegido con Vercel
Authentication.

### Endpoints con llave de servicio sin verificación

- **`GET /api/events/<slug>`** — devuelve el evento completo a quien tenga el
  slug. Los slugs son adivinables (`boda-2`, `nuestra-boda`). Los datos
  bancarios que incluye los muestra la propia invitación cuando
  `show_bank = true`, que es el caso de todos los eventos hoy; el problema es que
  se exponen igual con `show_bank = false`. Y no hace falta este endpoint: la
  política `USING (true)` de `events` deja a la llave anónima listar todos los
  eventos directamente contra la API REST de Supabase.

Y por el lado de RLS: **`tenants`** es legible completa con la llave anónima,
`owner_id` y `org_id` incluidos, al contrario de lo que recomienda
[`SQL_SETUP.md`](SQL_SETUP.md).

### Dependencias vulnerables (revisado el 18 de diciembre de 2026)

Hasta el 18 de diciembre de 2026, producción corría `next@14.2.3`, con 5 avisos
críticos y 28 altos. El que
aplicaba de lleno era el bypass de middleware (CVE-2025-29927): con
`x-middleware-subrequest: middleware:middleware:middleware:middleware:middleware`
el middleware no corría y `/u/<tenant>/dashboard` sin sesión respondía 200. No
filtraba datos, porque el dashboard se alimenta de RLS y de `/api/guests`, que
verifica la sesión por su cuenta.

Ese día se subió a `next@14.2.35` y quita `mongodb`,
`axios`, `uuid` y `zod`, que no se importaban. Queda en 3 críticos y 9 altos,
casi ninguno aplicable:

| Aviso que queda | ¿Aplica? |
| --- | --- |
| RCE en el optimizador de imágenes (AVIF y SVG) | No: `images.unoptimized: true`, y `/_next/image` responde 404 |
| RCE en servidores Windows | No |
| Server Actions, servidor propio, Pages Router con i18n, WebSockets | No: la app no usa ninguno |
| SSRF en rewrites con destino controlado por el atacante | No: el destino es una ruta relativa |
| **DoS en Server Components** | **Sí** |

Los DoS sólo se cierran en Next 15.5. Esa migración es grande —React 19,
`params` y `cookies` asíncronos— y conviene hacerla cuando no haya bodas
encima.

### Restablecer contraseña

[`app/auth/reset-password/page.js`](app/auth/reset-password/page.js) es una
copia exacta de [`app/register/page.js`](app/register/page.js): quien entra a
restablecer su contraseña ve el formulario de registro. Además, la pantalla de
éxito del registro dice «¡Revisa tu email!», cuando con `mailer_autoconfirm` no
se manda ningún correo.

### Página legado `/guests`

[`app/guests/GuestsClient.jsx`](app/guests/GuestsClient.jsx) lee
`/api/guests?event_id=` sin estar bajo `/u/<tenant>/dashboard`, así que el
middleware nunca la protegió. Desde que la API exige sesión, a un visitante
anónimo le muestra "Sin invitados todavía". Parece huérfana: borrarla sería más
limpio que dejarla mostrando una lista vacía.

### Duplicación de dashboards y páginas de evento

`app/u/[tenant]/dashboard/page.js` es un wrapper de catorce líneas sobre
`app/dashboard/page.js`. Y hay tres páginas de evento: `/events/[slug]`,
`/u/[tenant]/events/[slug]` (que ignora `event.template` y siempre renderiza
`plantilla_v1`) y la real, `/i/[token]`. También `app/page.js` es una pantalla
antigua de "crear organización".

### Dependencias sin usar

`package.json` todavía se llama `nextjs-mongo-template`. Sin una sola referencia
en el código queda `@tanstack/react-table`.

### Hora desfasada en el dashboard

La tarjeta de evento del dashboard muestra la hora en la zona del anfitrión:
un evento a las 17:30 aparece como 11:30 en México. `fmtCompact` en
[`components/dashboard/theme.js`](components/dashboard/theme.js) hace
`new Date(datetime)`, justo lo que prohíbe la convención de
[§15](#15-convenciones-que-importan). La invitación usa `wallClockParts()` y
muestra la hora bien; sólo se equivoca la vista del anfitrión.

### Documentación

`README.md`, `INSTRUCCIONES.md`, `RESUMEN.md`, `SQL_SETUP.md`,
`SQL_TEMPLATES.md`, `SQL_IMAGES.md` y `SUPABASE_AUTH_CONFIG.md` se reescribieron
el 3 de diciembre de 2026 y concuerdan con este documento. Antes describían la
primera versión del proyecto: magic link, una API unificada que ya no existe y
un dominio de preview abandonado.

Dos cosas que salieron de esa revisión:

- **`SQL_SETUP.md` no creaba `tenants`, `guests` ni `rsvps`**, ni la función
  `create_tenant`. Una instalación desde cero siguiendo la documentación
  fallaba en el registro. Ya está completo, pero las partes nuevas están
  **reconstruidas** a partir del esquema real y del código que las consume, no
  copiadas del SQL original — que no existe. Antes de correrlas sobre una base
  que ya funciona, compáralas con lo que hay.
- **`test_result.md`** y `tests/` son andamiaje de la plantilla original. El
  archivo lleva una nota al inicio diciéndolo; se puede borrar.

### Otros detalles

- `events` tiene `bank_account_holder` y `bank_holder`, y `template` y
  `template_id`: pares que parecen duplicados, sólo uno de cada se usa.
- La página de hojas de QR tiene un error de hidratación en consola, por las
  comillas escapadas dentro de su `<style>` en línea. Es cosmético.
- `next.config.js` abre CORS a `*` y `X-Frame-Options: ALLOWALL` si no hay
  `CORS_ORIGINS`: la app se puede embeber en cualquier iframe.
