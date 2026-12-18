# Link The Date

Invitaciones digitales de boda, multi-tenant. Cada anfitrión tiene su propio
subdominio y su dashboard, crea eventos, carga su lista de invitados y le manda
a cada uno un **link personal** con una invitación diseñada a su nombre, donde
confirma asistencia.

```
Anfitrión   /u/<subdominio>/dashboard   crea el evento, administra invitados
Invitado    /i/<token>/<nombre>         ve SU invitación y confirma
Público     /events/<slug>              ve el evento, sin RSVP personal
```

## Arranque

```bash
cp .env.example .env    # llena los valores de tu proyecto de Supabase
npm install
npm run dev             # http://localhost:3000
```

Si es una instalación desde cero, la base de datos necesita configurarse antes
de que la app sirva de algo: sigue [INSTRUCCIONES.md](INSTRUCCIONES.md) de
principio a fin.

### Variables de entorno

| Variable | Para qué |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Proyecto de Supabase |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Cliente de navegador y sesión (respeta RLS) |
| `SUPABASE_SERVICE_ROLE_KEY` | Route handlers. **Secreta: ignora RLS por completo** |
| `NEXT_PUBLIC_BASE_URL`, `NEXT_PUBLIC_SITE_URL` | URL pública del sitio, sin slash final |
| `NEXT_PUBLIC_ROOT_DOMAIN` | Dominio raíz de los subdominios |
| `CORS_ORIGINS` | Opcional; si falta, los headers abren CORS a `*` |

## Qué hay

- **Next.js 14** (App Router, JavaScript) + Tailwind + shadcn/ui
- **Supabase** para base de datos, autenticación (email + contraseña) y Storage
- **Tres plantillas** de invitación: Clásica, Dusk y Olivos
- **Personalización** de textos y tipografía por sección, guardada en JSON
- **QR por invitado** y hojas A4 para imprimir y recortar

## Documentación

| Archivo | Para qué |
| --- | --- |
| **[DOCUMENTACION.md](DOCUMENTACION.md)** | **Referencia completa.** Arquitectura, modelo de datos, API, plantillas, convenciones y deuda técnica |
| [INSTRUCCIONES.md](INSTRUCCIONES.md) | Puesta en marcha paso a paso, de cero a funcionando |
| [RESUMEN.md](RESUMEN.md) | Estado del proyecto: qué funciona y qué falta |
| [SQL_SETUP.md](SQL_SETUP.md) | Esquema base: tablas, RLS, índices, RPC |
| [SQL_TEMPLATES.md](SQL_TEMPLATES.md) | Migración de la columna `template` |
| [SQL_IMAGES.md](SQL_IMAGES.md) | Bucket de Storage y sus políticas |
| [SUPABASE_AUTH_CONFIG.md](SUPABASE_AUTH_CONFIG.md) | URLs de redirección de Auth |
| [db/](db) | Migraciones sueltas posteriores |

## Dos cosas antes de tocar el código

**La hora del evento es "de pared", nunca UTC.** La hora que escribe el anfitrión
es la que ve todo el mundo, sin convertirse a la zona de quien abre la
invitación. El código evita `new Date(iso)` a propósito y usa las utilidades de
`lib/dashboard/utils.js`. Un `new Date()` suelto rompe el countdown.

**La llave de servicio ignora RLS.** Cualquier route handler que la use tiene
que verificar sesión y propiedad a mano, con `lib/auth/guards.js`. Hay endpoints
que todavía no lo hacen: están listados en la deuda técnica de
[DOCUMENTACION.md](DOCUMENTACION.md#17-estado-del-repositorio-y-deuda-técnica).
