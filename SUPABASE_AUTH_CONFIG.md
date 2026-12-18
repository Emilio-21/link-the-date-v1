# Configuración de Supabase Auth

La app usa **email + contraseña** con verificación por correo. El registro
(`app/register/page.js`) llama a `signUp` con `emailRedirectTo` apuntando a
`/auth/callback`, así que Supabase tiene que tener esa URL en su lista blanca o
el link del correo no regresa a la aplicación.

> Esta app **no** usa magic link, aunque algunas pantallas de Supabase lo
> nombren así por defecto.

---

## Paso 1 — Site URL

**Authentication → URL Configuration → Site URL**

La URL pública del sitio, sin slash final. En producción:

```
https://linkthedate.mx
```

Para trabajar en local puedes dejar `http://localhost:3000`, pero entonces los
correos de producción apuntarán ahí: mejor usar la de producción y agregar
localhost como redirect (paso 2).

---

## Paso 2 — Redirect URLs

**Authentication → URL Configuration → Redirect URLs**, una por línea:

```
https://linkthedate.mx/auth/callback
https://linkthedate.mx/**
http://localhost:3000/auth/callback
http://localhost:3000/**
```

Las dos rutas que la app usa de vuelta son:

| Ruta | Cuándo |
| --- | --- |
| `/auth/callback` | Verificación del correo tras el registro |
| `/auth/reset-password` | Recuperación de contraseña |

Si sirves los dashboards por subdominio (`<tenant>.linkthedate.mx`), agrega
también el comodín:

```
https://*.linkthedate.mx/**
```

---

## Paso 3 — Proveedor de email

**Authentication → Providers → Email**

- **Enable Email provider**: encendido
- **Confirm email**: encendido — el flujo de registro cuenta con la pantalla de
  "revisa tu email"
- **Minimum password length**: 8 o menos. El formulario de registro ya exige 8;
  si Supabase pide más, el usuario verá el error hasta después de enviar

---

## Paso 4 — Plantillas de correo (opcional)

**Authentication → Email Templates**. Las que importan son **Confirm signup** y
**Reset password**. Las predeterminadas funcionan; vale la pena cambiarles el
remitente y el texto para que no desentonen con la marca.

---

## Paso 5 — Guardar y probar

Guarda, y comprueba el circuito completo:

1. Regístrate con un correo real en `/register`.
2. Abre el link del correo: debe dejarte en `/auth/callback` y de ahí a tu
   dashboard.
3. Prueba "olvidé mi contraseña" desde `/login`.

Si el link del correo te manda a `localhost` estando en producción, o a una
pantalla de error de Supabase, es que la **Site URL** o las **Redirect URLs** no
coinciden con el dominio desde el que te registraste.
