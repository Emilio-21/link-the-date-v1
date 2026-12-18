# SQL — Soporte para múltiples plantillas

Corre este SQL una sola vez en el **SQL Editor** de Supabase. Es seguro: usa
`IF NOT EXISTS`, no rompe datos existentes y asigna la plantilla clásica
(`plantilla_v1`) a todos los eventos previos.

```sql
-- Agrega la columna template a events
ALTER TABLE events
  ADD COLUMN IF NOT EXISTS template TEXT NOT NULL DEFAULT 'plantilla_v1';

-- Backfill: cualquier evento existente queda con la plantilla clásica
UPDATE events SET template = 'plantilla_v1' WHERE template IS NULL;

-- Opcional: índice si en algún momento quieres filtrar reportes por plantilla
CREATE INDEX IF NOT EXISTS idx_events_template ON events(template);
```

## Plantillas disponibles

| slug               | nombre  | usar cuando…                                                                 | galería |
| ------------------ | ------- | ---------------------------------------------------------------------------- | ------- |
| `plantilla_v1`     | Clásica | Romántico estilo carta, con mesas de regalos                                   | 3 fotos |
| `plantilla_dusk`   | Dusk    | Otoñal, sobrio, tipografía editorial                                           | 3 fotos |
| `plantilla_olivos` | Olivos  | Editorial moderno, crema y azul empolvado; intro de sobre sellado y una foto a sangre por sección | 10 fotos |

El registro vive en [`lib/templates/index.js`](lib/templates/index.js), y ahí se
declara también cuántas fotos admite cada una y qué bloques opcionales soporta
(`dressCode`, `kidsPolicy`, `gifts`, `bank`, `countdown`).

Para agregar otra plantilla:

1. Crea el archivo en `app/templates/plantilla_<slug>/Plantilla<Nombre>.jsx`
   con el contrato `({ event, guest, rsvp }) => JSX`.
2. Registra el slug en `lib/templates/index.js`.
3. No necesitas migración: el campo `template` ya acepta cualquier string.

Si además quieres que sus textos y tipografías sean editables desde el
dashboard, declara sus slots como hace
[`app/templates/plantilla_olivos/content.js`](app/templates/plantilla_olivos/content.js)
y pásalos como `contentSlots` / `contentSections` en el registro. Eso se guarda
en la columna `customization`, que agrega
[`db/2026-06-25_add_customization.sql`](db/2026-06-25_add_customization.sql).

El slug no se cambia una vez que hay eventos usándolo: es lo que queda guardado
en `events.template`.
