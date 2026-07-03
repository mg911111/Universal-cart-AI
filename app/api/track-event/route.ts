import type { TrackEventPayload } from "@/lib/api-client";
import { getSupabaseSecretKey, getSupabaseUrl } from "@/lib/server-env";
import { behaviorEventTypes } from "@/lib/types";

export async function POST(request: Request) {
  let payload: TrackEventPayload;
  try {
    payload = await request.json() as TrackEventPayload;
  } catch {
    return Response.json({ message: "Invalid JSON body." }, { status: 400 });
  }

  if (!behaviorEventTypes.includes(payload.eventType as (typeof behaviorEventTypes)[number])) {
    return Response.json({ message: "eventType is required." }, { status: 400 });
  }

  if (!getSupabaseUrl() || !getSupabaseSecretKey()) {
    return Response.json({ source: "local-only", saved: false });
  }

  try {
    const response = await fetch(`${getSupabaseUrl()}/rest/v1/cartai_events`, {
      method: "POST",
      headers: {
        apikey: getSupabaseSecretKey()!, Authorization: `Bearer ${getSupabaseSecretKey()!}`,
        "Content-Type": "application/json", Prefer: "return=minimal",
      },
      body: JSON.stringify({
        id: payload.metadata?.eventId ?? undefined,
        session_id: payload.sessionId ?? payload.anonymousUserId ?? "anonymous",
        event_type: payload.eventType,
        product_id: payload.productId ?? payload.product?.id ?? null,
        product: payload.product ?? null,
        brief: payload.brief ?? null,
        metadata: payload.metadata ?? {},
        created_at: payload.createdAt ?? new Date().toISOString(),
      }),
      signal: AbortSignal.timeout(2500),
    });
    if (!response.ok) return Response.json({ source: "supabase-unavailable", saved: false });
    return Response.json({ source: "supabase", saved: true });
  } catch {
    return Response.json({ source: "supabase-unavailable", saved: false });
  }
}
