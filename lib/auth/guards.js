// lib/auth/guards.js
// Verificación de sesión y de propiedad para los route handlers que usan la
// llave de servicio (service role). La llave de servicio ignora RLS, así que
// la autorización tiene que hacerse aquí a mano.
//
// Camino de propiedad: guests.event_id → events.org_id → organización.
// Se considera dueño al usuario que cumpla cualquiera de estas (en la práctica
// las tres apuntan al mismo usuario, pero no todas las orgs tienen tenant):
//   1. organization_members(org_id, user_id)   ← el camino normal del dashboard
//   2. tenants(org_id).owner_id                ← el mismo patrón del middleware
//   3. organizations.created_by                ← respaldo para orgs antiguas
import { NextResponse } from "next/server";
import { createClient as createServerSupabase } from "@/lib/supabase/server";

// Usuario de la sesión (cookies), con la llave anónima — nunca la de servicio.
export async function getSessionUser() {
  try {
    const supabase = await createServerSupabase();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    return user || null;
  } catch {
    return null;
  }
}

export function unauthorized() {
  return NextResponse.json({ error: "No autenticado" }, { status: 401 });
}

export function forbidden() {
  return NextResponse.json({ error: "Sin permiso" }, { status: 403 });
}

export function notFound(what = "Recurso") {
  return NextResponse.json({ error: `${what} no encontrado` }, { status: 404 });
}

// ¿El usuario es dueño de esta organización?
export async function userOwnsOrg(admin, orgId, userId) {
  if (!orgId || !userId) return false;

  const { data: member } = await admin
    .from("organization_members")
    .select("user_id")
    .eq("org_id", orgId)
    .eq("user_id", userId)
    .maybeSingle();
  if (member) return true;

  const { data: tenant } = await admin
    .from("tenants")
    .select("owner_id")
    .eq("org_id", orgId)
    .eq("owner_id", userId)
    .maybeSingle();
  if (tenant) return true;

  const { data: org } = await admin
    .from("organizations")
    .select("created_by")
    .eq("id", orgId)
    .maybeSingle();
  return !!org && org.created_by === userId;
}

// Propiedad del evento para un usuario ya resuelto.
// Devuelve { error: NextResponse } o { event: { id, org_id } }.
async function checkEventOwner(admin, eventId, user) {
  const { data: event, error } = await admin
    .from("events")
    .select("id, org_id")
    .eq("id", eventId)
    .maybeSingle();

  // Un id inexistente o mal formado se responde igual: 404, sin filtrar nada.
  if (error || !event) return { error: notFound("Evento") };

  if (!(await userOwnsOrg(admin, event.org_id, user.id))) {
    return { error: forbidden() };
  }

  return { event };
}

// Exige sesión + propiedad del evento.
// Devuelve { error: NextResponse } o { user, event: { id, org_id } }.
export async function requireEventOwner(admin, eventId) {
  const user = await getSessionUser();
  if (!user) return { error: unauthorized() };

  const owner = await checkEventOwner(admin, eventId, user);
  if (owner.error) return { error: owner.error };

  return { user, event: owner.event };
}

// Igual que requireEventOwner, pero partiendo del id de un invitado.
// Devuelve { error } o { user, guest: { id, event_id }, event }.
export async function requireGuestOwner(admin, guestId) {
  const user = await getSessionUser();
  if (!user) return { error: unauthorized() };

  const { data: guest, error } = await admin
    .from("guests")
    .select("id, event_id")
    .eq("id", guestId)
    .maybeSingle();

  if (error || !guest) return { error: notFound("Invitado") };

  const owner = await checkEventOwner(admin, guest.event_id, user);
  if (owner.error) return { error: owner.error };

  return { user, guest, event: owner.event };
}
