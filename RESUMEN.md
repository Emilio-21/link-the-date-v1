# Estado del proyecto

Foto de dónde está Link The Date hoy: qué funciona, qué falta y qué hay que
arreglar. Revisado el 18 de diciembre de 2026.

Para cómo funciona cada cosa, ver [DOCUMENTACION.md](DOCUMENTACION.md).

---

## Funcionando

### Anfitrión

- Registro con subdominio propio, validado en vivo contra los ya tomados
- Email + contraseña, con verificación por correo y recuperación
- Dashboard en `/u/<subdominio>/dashboard`, protegido por el middleware
- Organizaciones y eventos: alta y edición
- Editor completo de la invitación: textos, lugar, mesas de regalos, datos
  bancarios, dress code, política de niños, fecha límite de RSVP e idioma
- Interruptores por sección para mostrar u ocultar bloques
- Portada y galería de imágenes, con subida directa a Storage
- Invitados: alta, edición, borrado, pases por invitado y asignación de mesa
- Buscador de invitados por nombre o por mesa, y agrupación por mesa
- Conteo de confirmados, rechazados y pendientes, sumando pases
- Link personal por invitado, copiable con un clic
- QR por invitado y hojas A4 para imprimir y recortar, en tres tamaños

### Invitado

- Invitación personal en `/i/<token>/<nombre>`, a su nombre y con sus pases
- Tres plantillas: Clásica, Dusk y Olivos
- Cuenta regresiva en hora de pared, igual para todas las zonas horarias
- Confirmación de asistencia con número de acompañantes
- Español e inglés según el idioma del evento

### Diseño

- Personalización de textos y tipografía por sección (hoy sólo en Olivos),
  guardada en la columna JSON `customization`
- Catálogo de fuentes de Google más tres propias del estudio: Ancora,
  Tokyo Dreams y Romance Dream

---

## Pendiente

### Seguridad — lo primero

**Desplegar la rama `fix/seguridad-next-14.2.35`.** Producción corre
`next@14.2.3`, que tiene un bypass de middleware explotable (CVE-2025-29927,
GHSA-f82v-jwr5-mffw, crítico): con la cabecera
`x-middleware-subrequest: middleware:middleware:middleware:middleware:middleware`
el middleware no corre y `/u/<tenant-ajeno>/dashboard` sin sesión responde 200.
No filtra datos, porque el dashboard se alimenta de RLS y de `/api/guests`, que
verifica la sesión por su cuenta. La rama lo corrige:

- `next@14.2.35`, el último de la rama 14. Verificado en el build de
  producción local: el bypass ya redirige a `/login` en todas sus variantes.
- Fuera `mongodb`, `axios`, `uuid` y `zod`, que no se importaban.
- Avisos de 5 críticos y 28 altos a 3 y 9. Los críticos que quedan no aplican:
  dos son del optimizador de imágenes, que está apagado (`/_next/image` responde
  404), y el otro es de servidores Windows. De los altos, el único que aplica es
  la familia de DoS en Server Components, que sólo se cierra en Next 15.5. Esa
  migración es grande: después del 15 de enero.

**Datos bancarios.** Las siete parejas que capturaron cuenta tienen
`show_bank = true`: la mostraron en su invitación a propósito. Lo que sí pasa es
que la llave anónima, que va pública en el navegador, permite listar **todos**
los eventos de una sola petición a la API REST de Supabase, sin pasar por la
app. Si una pareja apaga `show_bank`, su cuenta sigue siendo pública. Hoy no hay
ninguna en ese caso.

Tres endpoints usan la llave de servicio, que ignora RLS, sin verificar sesión:

| Endpoint | Qué expone |
| --- | --- |
| `GET /api/events/<slug>` | El evento completo a quien tenga el slug. Los slugs son adivinables: `boda-2`, `nuestra-boda` |
| `POST /api/rsvp` | Confirma por cualquier `guest_id` que exista, sin el token. Los `guest_id` vienen en la respuesta de `/api/invite` |
| `POST /api/tenants` | Crea un tenant con el `user_id` que venga en el cuerpo |

`/api/guests` ya quedó cerrado: exige sesión y propiedad del evento en sus
cuatro métodos, vía `lib/auth/guards.js`. Ese es el patrón a repetir.

Además, `next.config.js` abre CORS a `*` y `X-Frame-Options: ALLOWALL` cuando no
hay `CORS_ORIGINS`, así que la app se puede embeber en cualquier iframe.

### Limpieza

- Tres páginas de evento: `/events/[slug]`, `/u/[tenant]/events/[slug]` (que
  ignora la plantilla del evento y siempre pinta la Clásica) y la buena,
  `/i/[token]`
- `app/guests/` es una página huérfana que desde el cierre de la API sólo
  muestra una lista vacía
- `app/page.js` es una pantalla vieja de "crear organización"
- `package.json` todavía se llama `nextjs-mongo-template` y arrastra
  `@tanstack/react-table` sin usar
- La tarjeta de evento del dashboard muestra la hora desfasada a la zona del
  anfitrión (17:30 se ve como 11:30 en México): `fmtCompact` en
  `components/dashboard/theme.js` usa `new Date()` en vez de las utilidades de
  hora de pared. La invitación está bien; sólo afecta al anfitrión
- `events` tiene los pares `bank_account_holder`/`bank_holder` y
  `template_id`/`template`; sólo uno de cada se usa
- `test_result.md` y `tests/` son andamiaje de la plantilla original
- La página de hojas de QR tiene un error de hidratación en consola, cosmético

### Funcionalidad

- Sin tests automatizados
- La personalización de textos y fuentes sólo está declarada en Olivos; Clásica
  y Dusk no tienen slots
- Las migraciones viven repartidas entre `.md` en la raíz y `.sql` en `db/`, sin
  historial versionado
- Un solo rol efectivo: `organization_members.role` existe pero no hay
  invitación de colaboradores a una organización

---

## Decisiones ya tomadas

Cosas que parecen raras hasta que se sabe por qué:

- **La hora del evento no se convierte a UTC.** Es "hora de pared": la que
  escribe el anfitrión es la que ve todo el mundo. Por eso el código nunca pasa
  el valor por `new Date(iso)`.
- **La propiedad se verifica por tres caminos** (`organization_members`,
  `tenants.owner_id`, `organizations.created_by`) porque no todas las
  organizaciones tienen tenant.
- **El QR vive sólo en el dashboard.** La invitación del invitado nunca muestra
  uno. Es una función provisional detrás de `FEATURE_QR`.
