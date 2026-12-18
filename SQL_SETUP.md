# Esquema base de la base de datos

SQL para dejar un proyecto de Supabase listo desde cero: las seis tablas, RLS,
índices y la función `create_tenant`.

> **Si ya tienes el proyecto en marcha, no corras este archivo completo.**
> Está pensado para una instalación nueva. En un proyecto existente, las
> políticas de abajo podrían no ser las que tienes y sobrescribirlas cambiaría
> quién ve qué. Compara antes.
>
> Las secciones 3 a 5 (`tenants`, `guests`, `rsvps` y `create_tenant`) se
> reconstruyeron a partir del esquema real y del código que las consume: no
> venían documentadas. Revísalas contra tu base antes de aplicarlas.

Después de este archivo van, en orden: [SQL_TEMPLATES.md](SQL_TEMPLATES.md),
[SQL_IMAGES.md](SQL_IMAGES.md) y los archivos de [db/](db).

Todo corre en el **SQL Editor** de Supabase.

---

## 1. Organizaciones y miembros

```sql
CREATE TABLE IF NOT EXISTS organizations (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name       TEXT NOT NULL,
  slug       TEXT UNIQUE NOT NULL,
  subdomain  TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  created_by UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS organization_members (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id     UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  user_id    UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role       TEXT NOT NULL DEFAULT 'member',
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(org_id, user_id)
);
```

---

## 2. Eventos

Esta es la tabla base. Las columnas de plantillas, imágenes, personalización y
datos bancarios las agregan las migraciones posteriores.

```sql
CREATE TABLE IF NOT EXISTS events (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id      UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name        TEXT NOT NULL,
  event_date  DATE NOT NULL,
  slug        TEXT UNIQUE NOT NULL,
  description TEXT,
  location    TEXT,
  created_at  TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at  TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Campos de contenido de la invitación
ALTER TABLE events
  ADD COLUMN IF NOT EXISTS event_datetime      TIMESTAMP WITH TIME ZONE,
  ADD COLUMN IF NOT EXISTS venue_name          TEXT,
  ADD COLUMN IF NOT EXISTS location_url        TEXT,
  ADD COLUMN IF NOT EXISTS couple_name         TEXT,
  ADD COLUMN IF NOT EXISTS main_message        TEXT,
  ADD COLUMN IF NOT EXISTS dress_code_text     TEXT,
  ADD COLUMN IF NOT EXISTS kids_policy_text    TEXT,
  ADD COLUMN IF NOT EXISTS gift_url_1          TEXT,
  ADD COLUMN IF NOT EXISTS gift_url_2          TEXT,
  ADD COLUMN IF NOT EXISTS gift_label_1        TEXT,
  ADD COLUMN IF NOT EXISTS gift_label_2        TEXT,
  ADD COLUMN IF NOT EXISTS bank_account        TEXT,
  ADD COLUMN IF NOT EXISTS bank_name           TEXT,
  ADD COLUMN IF NOT EXISTS show_dress_code     BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS show_kids_policy    BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS show_gifts          BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS show_bank           BOOLEAN NOT NULL DEFAULT false;
```

> `event_datetime` es `timestamptz` por historia, pero la app **no** lo trata
> como instante universal: guarda y lee la hora literal que escribió el
> anfitrión ("hora de pared"). Ver la sección de convenciones en
> [DOCUMENTACION.md](DOCUMENTACION.md#15-convenciones-que-importan).

---

## 3. Tenants

El subdominio de cada anfitrión. Es lo que el middleware consulta para decidir
si alguien puede entrar a `/u/<subdominio>/dashboard`.

```sql
CREATE TABLE IF NOT EXISTS tenants (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  subdomain    TEXT UNIQUE NOT NULL,
  org_id       UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  owner_id     UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name TEXT,
  status       TEXT NOT NULL DEFAULT 'active',
  created_at   TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);
```

---

## 4. Invitados y confirmaciones

```sql
CREATE TABLE IF NOT EXISTS guests (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id         UUID NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  name             TEXT NOT NULL,
  email            TEXT,
  phone            TEXT,
  max_guests       INTEGER NOT NULL DEFAULT 1,
  token            TEXT UNIQUE NOT NULL,
  table_assignment TEXT,
  created_at       TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  updated_at       TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS rsvps (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  guest_id   UUID NOT NULL UNIQUE REFERENCES guests(id) ON DELETE CASCADE,
  attending  BOOLEAN NOT NULL,
  party_size INTEGER NOT NULL DEFAULT 0,
  note       TEXT,
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);
```

`guests.token` es **el secreto de la invitación**: da acceso a
`/i/<token>/<nombre>` y permite confirmar en nombre de esa persona. El `UNIQUE`
es necesario: `/api/invite` busca por token.

El `UNIQUE` en `rsvps.guest_id` también: `POST /api/rsvp` hace `upsert` con
`onConflict: "guest_id"` y sin él insertaría duplicados.

---

## 5. Función `create_tenant`

La llama `POST /api/tenants` al terminar el registro. Crea organización,
membresía de dueño y tenant en una sola transacción: si algo falla, no queda
una cuenta a medias.

```sql
CREATE OR REPLACE FUNCTION create_tenant(
  p_user_id      UUID,
  p_subdomain    TEXT,
  p_org_name     TEXT,
  p_display_name TEXT
)
RETURNS TABLE (id UUID, subdomain TEXT, org_id UUID, owner_id UUID)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_org_id    UUID;
  v_tenant_id UUID;
BEGIN
  INSERT INTO organizations (name, slug, subdomain, created_by)
  VALUES (p_org_name, p_subdomain, p_subdomain, p_user_id)
  RETURNING organizations.id INTO v_org_id;

  INSERT INTO organization_members (org_id, user_id, role)
  VALUES (v_org_id, p_user_id, 'owner');

  INSERT INTO tenants (subdomain, org_id, owner_id, display_name, status)
  VALUES (p_subdomain, v_org_id, p_user_id, COALESCE(p_display_name, p_org_name), 'active')
  RETURNING tenants.id INTO v_tenant_id;

  RETURN QUERY
    SELECT t.id, t.subdomain, t.org_id, t.owner_id
    FROM tenants t
    WHERE t.id = v_tenant_id;
END;
$$;
```

Sin esta función el registro falla justo después de crear el usuario en Auth, y
la cuenta queda sin organización ni subdominio.

---

## 6. Row Level Security

RLS protege lo que el **navegador** consulta con la llave anónima. No protege
nada de lo que pasa por un route handler con la llave de servicio: eso se
verifica en el código, con `lib/auth/guards.js`.

```sql
ALTER TABLE organizations        ENABLE ROW LEVEL SECURITY;
ALTER TABLE organization_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE events               ENABLE ROW LEVEL SECURITY;
ALTER TABLE tenants              ENABLE ROW LEVEL SECURITY;
ALTER TABLE guests               ENABLE ROW LEVEL SECURITY;
ALTER TABLE rsvps                ENABLE ROW LEVEL SECURITY;
```

### organizations

```sql
CREATE POLICY "Users can view their organizations"
  ON organizations FOR SELECT
  USING (id IN (SELECT org_id FROM organization_members WHERE user_id = auth.uid()));

CREATE POLICY "Users can create organizations"
  ON organizations FOR INSERT
  WITH CHECK (created_by = auth.uid());

CREATE POLICY "Owners can update organizations"
  ON organizations FOR UPDATE
  USING (id IN (SELECT org_id FROM organization_members WHERE user_id = auth.uid() AND role = 'owner'));
```

### organization_members

```sql
CREATE POLICY "Users can view members of their organizations"
  ON organization_members FOR SELECT
  USING (org_id IN (SELECT org_id FROM organization_members WHERE user_id = auth.uid()));

CREATE POLICY "Service role can insert members"
  ON organization_members FOR INSERT
  WITH CHECK (true);

CREATE POLICY "Owners can manage members"
  ON organization_members FOR ALL
  USING (org_id IN (SELECT org_id FROM organization_members WHERE user_id = auth.uid() AND role = 'owner'));
```

### events

```sql
-- La invitación y la página pública leen el evento sin sesión
CREATE POLICY "Anyone can view events by slug"
  ON events FOR SELECT
  USING (true);

CREATE POLICY "Members can view organization events"
  ON events FOR SELECT
  USING (org_id IN (SELECT org_id FROM organization_members WHERE user_id = auth.uid()));

CREATE POLICY "Service role can create events"
  ON events FOR INSERT
  WITH CHECK (true);

CREATE POLICY "Members can update events"
  ON events FOR UPDATE
  USING (org_id IN (SELECT org_id FROM organization_members WHERE user_id = auth.uid()));
```

> La política de lectura pública es a propósito — la invitación tiene que verse
> sin login — pero abre la tabla **entera** a la llave anónima, que va en el
> navegador: cualquiera lista todos los eventos con una petición a la API REST,
> datos bancarios incluidos aunque el evento tenga `show_bank = false`. Está
> anotado en la deuda técnica.

### tenants

El dueño lee el suyo; el middleware se apoya en eso.

```sql
CREATE POLICY "Owners can view their tenant"
  ON tenants FOR SELECT
  USING (owner_id = auth.uid());

CREATE POLICY "Owners can update their tenant"
  ON tenants FOR UPDATE
  USING (owner_id = auth.uid());
```

El alta de tenants pasa siempre por `create_tenant`, así que no hace falta una
política de `INSERT`.

> **La base actual no está así.** Verificado el 18 de diciembre de 2026: con la
> llave anónima y sin sesión se leen las cuatro filas de `tenants` completas,
> incluidos `owner_id` y `org_id`. O RLS está apagado en esa tabla o tiene una
> política abierta. Lo de arriba es lo recomendado, no un reflejo del proyecto.

### guests y rsvps

Sin políticas, a propósito: **nadie** llega a estas tablas con la llave
anónima. Todo acceso pasa por los route handlers, que usan la llave de servicio
y verifican sesión y propiedad en el código. Con RLS activo y cero políticas, un
cliente anónimo o autenticado no lee ni escribe nada aquí.

---

## 7. Índices

```sql
CREATE INDEX IF NOT EXISTS idx_organizations_slug      ON organizations(slug);
CREATE INDEX IF NOT EXISTS idx_org_members_user        ON organization_members(user_id);
CREATE INDEX IF NOT EXISTS idx_org_members_org         ON organization_members(org_id);
CREATE INDEX IF NOT EXISTS idx_events_slug             ON events(slug);
CREATE INDEX IF NOT EXISTS idx_events_org              ON events(org_id);
CREATE INDEX IF NOT EXISTS idx_events_date             ON events(event_date);
CREATE INDEX IF NOT EXISTS idx_tenants_subdomain       ON tenants(subdomain);
CREATE INDEX IF NOT EXISTS idx_tenants_owner           ON tenants(owner_id);
CREATE INDEX IF NOT EXISTS idx_tenants_org             ON tenants(org_id);
CREATE INDEX IF NOT EXISTS idx_guests_event            ON guests(event_id);
CREATE INDEX IF NOT EXISTS idx_guests_token            ON guests(token);
CREATE INDEX IF NOT EXISTS idx_rsvps_guest             ON rsvps(guest_id);
```

---

## 8. Trigger de `updated_at`

```sql
CREATE OR REPLACE FUNCTION update_events_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS update_events_timestamp ON events;
CREATE TRIGGER update_events_timestamp
  BEFORE UPDATE ON events
  FOR EACH ROW
  EXECUTE FUNCTION update_events_updated_at();
```

---

## 9. Verificar

En **Table Editor** deben aparecer las seis tablas: `organizations`,
`organization_members`, `tenants`, `events`, `guests` y `rsvps`.

En **Database → Functions**, `create_tenant`.

Sigue con [SQL_TEMPLATES.md](SQL_TEMPLATES.md).
