// app/api/rsvp/route.js
//
// El invitado se identifica con el token de su invitación (/i/<token>/...),
// no con guest_id: el id viaja en la respuesta de /api/invite y no es secreto.
import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
export const runtime = "nodejs";

// Lo ve el invitado si su página se cargó antes de que el RSVP pidiera token.
const RELOAD_MSG = "Recarga la invitación e inténtalo de nuevo.";

function supaAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("Faltan env vars");
  return createClient(url, key, { auth: { persistSession: false } });
}

async function guestByToken(supabase, token) {
  const { data, error } = await supabase
    .from("guests")
    .select("id,max_guests")
    .eq("token", token)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

/**
 * GET ?token=... → el RSVP de ese invitado, o null.
 */
export async function GET(req) {
  try {
    const token = (new URL(req.url).searchParams.get("token") || "").trim();
    if (!token) {
      return NextResponse.json({ ok: true, hint: "Use POST to submit RSVP" }, { status: 200 });
    }

    const supabase = supaAdmin();
    const guest = await guestByToken(supabase, token);
    if (!guest) return NextResponse.json({ error: "Invitación no encontrada" }, { status: 404 });

    const { data, error } = await supabase
      .from("rsvps")
      .select("guest_id,attending,party_size,updated_at")
      .eq("guest_id", guest.id)
      .maybeSingle();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    return NextResponse.json({ rsvp: data || null }, { status: 200 });
  } catch (e) {
    return NextResponse.json({ error: e?.message || "Server error" }, { status: 500 });
  }
}

/**
 * POST body: { token: string, attending: boolean, party_size?: number }
 */
export async function POST(req) {
  try {
    const body = await req.json().catch(() => null);

    const token = typeof body?.token === "string" ? body.token.trim() : "";
    const attending = body?.attending;

    if (!token) {
      return NextResponse.json({ error: RELOAD_MSG }, { status: 400 });
    }
    if (typeof attending !== "boolean") {
      return NextResponse.json({ error: "attending debe ser boolean" }, { status: 400 });
    }

    const supabase = supaAdmin();
    const guest = await guestByToken(supabase, token);
    if (!guest) {
      return NextResponse.json({ error: "Invitación no encontrada" }, { status: 404 });
    }

    // Nunca más pases de los que tiene asignados.
    const max = Math.max(1, Number(guest.max_guests) || 1);
    const size = attending ? Math.min(max, Math.max(1, Number(body?.party_size) || 1)) : 0;

    // Upsert por guest_id (un RSVP por invitado)
    const { data, error } = await supabase
      .from("rsvps")
      .upsert(
        {
          guest_id: guest.id,
          attending,
          party_size: size,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "guest_id" }
      )
      .select("guest_id,attending,party_size,updated_at")
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ rsvp: data }, { status: 200 });
  } catch (e) {
    return NextResponse.json({ error: e?.message || "Server error" }, { status: 500 });
  }
}
