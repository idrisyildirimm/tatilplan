import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { adminClient, fail, requireUser } from "@/lib/supabase/server";

const Body = z.object({ kind: z.enum(["trip", "group"]), id: z.uuid() });
/** Deletes a trip or group with the caller's own rights (RLS decides), then removes the uploaded files that belonged to it. */
export async function POST(req: NextRequest) {
  const auth = await requireUser();
  if ("error" in auth) return auth.error;
  const p = Body.safeParse(await req.json().catch(() => null));
  if (!p.success) return fail("bad_request");
  const { kind, id } = p.data, admin = adminClient(), col = kind === "trip" ? "trip_id" : "group_id";
  const { data: docs } = await admin.from("documents").select("path").eq(col, id);
  const { data: mem } = kind === "trip" ? await admin.from("memories").select("path").eq("trip_id", id) : await admin.from("memories").select("path,trips!inner(group_id)").eq("trips.group_id", id);
  const { data, error } = await auth.db.from(kind === "trip" ? "trips" : "groups").delete().eq("id", id).select("id");
  if (error) return fail(error.message, 400);
  if (!data?.length) return fail("not_allowed", 403);
  if (docs?.length) await admin.storage.from("documents").remove(docs.map((d) => d.path));
  if (mem?.length) await admin.storage.from("memories").remove(mem.map((d) => d.path));
  return NextResponse.json({ ok: true });
}
