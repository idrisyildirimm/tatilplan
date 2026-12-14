import { NextResponse } from "next/server";
import { adminClient, fail, requireUser } from "@/lib/supabase/server";

/** Deletes the caller's own account. Refused while they are the only admin of a group that still has other members. */
export async function DELETE() {
  const auth = await requireUser();
  if ("error" in auth) return auth.error;
  const db = adminClient(), id = auth.user.id;
  const { data: mine } = await db.from("group_members").select("group_id,role").eq("user_id", id);
  for (const m of mine ?? []) if (m.role === "admin") {
    const { data: rest } = await db.from("group_members").select("role").eq("group_id", m.group_id).neq("user_id", id);
    if (rest?.length && !rest.some((r) => r.role === "admin")) return fail("last_admin", 409);
  }
  const { data: docs } = await db.from("documents").select("path").eq("owner_id", id);
  if (docs?.length) await db.storage.from("documents").remove(docs.map((d) => d.path));
  const { data: mem } = await db.from("memories").select("path").eq("user_id", id);
  if (mem?.length) await db.storage.from("memories").remove(mem.map((d) => d.path));
  const { error } = await db.auth.admin.deleteUser(id);
  return error ? fail(error.message, 500) : NextResponse.json({ ok: true });
}
