# Puesta en marcha

De cero a una instalación funcionando. Si ya tienes el proyecto corriendo y sólo
quieres entender el código, ve a [DOCUMENTACION.md](DOCUMENTACION.md).

El orden importa: cada paso depende del anterior.

---

## Paso 1 — Proyecto de Supabase

1. Crea un proyecto en [supabase.com/dashboard](https://supabase.com/dashboard).
2. Ve a **Project Settings → API** y copia tres valores:
   - **Project URL**
   - **anon public** key
   - **service_role** key (secreta)

---

## Paso 2 — Esquema de la base de datos

En **SQL Editor**, corre en este orden:

1. Todo el SQL de **[SQL_SETUP.md](SQL_SETUP.md)** — crea las seis tablas, las
   políticas RLS, los índices y la función `create_tenant`.
2. **[SQL_TEMPLATES.md](SQL_TEMPLATES.md)** — columna `template`.
3. **[SQL_IMAGES.md](SQL_IMAGES.md)** — columnas de imágenes, bucket y políticas
   de Storage.
4. Los archivos de **[db/](db)**, por fecha:
   - `2026-06-25_add_customization.sql`
   - `2026-06-29_add_bank_holder.sql`

Todos los scripts usan `IF NOT EXISTS` o `CREATE OR REPLACE`: se pueden correr
dos veces sin romper nada.

**Verifica:** en **Table Editor** deben aparecer `organizations`,
`organization_members`, `tenants`, `events`, `guests` y `rsvps`.

---

## Paso 3 — Storage

El paso 2.3 ya creó el bucket. Confírmalo:

1. **Storage** → debe existir `event-images` con la etiqueta **Public**.
2. **Authentication → Policies** → sobre `storage.objects` deben estar las
   cuatro políticas `event_images_*`.

Las imágenes se guardan en `{user_id}/{event_id}/{slot}-{timestamp}.{ext}`, y el
primer segmento del path es lo que verifican esas políticas.

---

## Paso 4 — Autenticación

La app usa **email + contraseña** con verificación por correo.

1. **Authentication → URL Configuration**, pon tu **Site URL** y agrega a
   **Redirect URLs** tanto la de producción como `http://localhost:3000/auth/callback`.
2. Detalle completo en [SUPABASE_AUTH_CONFIG.md](SUPABASE_AUTH_CONFIG.md).

Si las redirect URLs no están, el registro parece funcionar pero el link del
correo de verificación no regresa a la app.

---

## Paso 5 — Variables de entorno

```bash
cp .env.example .env
```

Llena con los valores del paso 1:

```
NEXT_PUBLIC_SUPABASE_URL=https://xxxxx.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=...
SUPABASE_SERVICE_ROLE_KEY=...

NEXT_PUBLIC_BASE_URL=http://localhost:3000
NEXT_PUBLIC_SITE_URL=http://localhost:3000
NEXT_PUBLIC_ROOT_DOMAIN=localhost:3000
```

`.env` está en `.gitignore`. La `service_role` nunca va al navegador ni al
repositorio.

---

## Paso 6 — Levantar la app

```bash
npm install
npm run dev
```

En http://localhost:3000.

---

## Paso 7 — Probar el circuito completo

1. **Regístrate** en `/register`: nombre, subdominio, email y contraseña (mínimo
   8 caracteres). El subdominio se valida mientras escribes.
2. **Verifica** el correo. El link te deja en `/auth/callback`.
3. **Entra** en `/login` → caes en `/u/<tu-subdominio>/dashboard`.
4. **Crea un evento**: nombre, fecha y hora, lugar.
5. **Edita la invitación**: elige plantilla, sube portada y galería, escribe los
   textos, enciende o apaga las secciones.
6. **Agrega un invitado** con nombre y número de pases.
7. **Copia su link** y ábrelo en una ventana privada: debe verse la invitación a
   su nombre.
8. **Confirma asistencia** ahí y vuelve al dashboard: el conteo cambia.

Si los ocho pasos pasan, la instalación está completa.

---

## Problemas frecuentes

| Síntoma | Causa probable |
| --- | --- |
| "Faltan env vars" en las APIs | El `.env` no tiene `SUPABASE_SERVICE_ROLE_KEY`, o no reiniciaste el dev server |
| El registro falla al crear el tenant | Falta la función `create_tenant` (paso 2.1) |
| El correo de verificación no regresa a la app | Faltan las Redirect URLs (paso 4) |
| El dashboard se ve vacío aunque hay datos | RLS: el usuario no tiene fila en `organization_members` |
| No puedo subir imágenes | Falta el bucket o sus políticas (paso 3) |
| La invitación da 404 | El `token` del invitado no existe, o el link se copió incompleto |
| `/u/<otro>/dashboard` me rebota | Correcto: el middleware verifica `tenants.owner_id` |

Hay un `verify-setup.sh` en la raíz que revisa lo básico, pero es anterior a
buena parte de esto y no cubre los pasos 2 a 4.
