import { apiAdmin, assertDb, handler, json, parseBody, uuidParam } from "@/lib/api";
import { createAdminClient } from "@/lib/supabase/admin";
import { reorderSchema } from "@/lib/validation";

/** PUT /api/admin/levels/:levelId/lessons/order — body: { ids: [lessonId, ...] } in the new order. */
export const PUT = handler(async (request, ctx: RouteContext<"/api/admin/levels/[levelId]/lessons/order">) => {
  await apiAdmin();
  const levelId = uuidParam((await ctx.params).levelId, "level id");
  const { ids } = await parseBody(request, reorderSchema);
  assertDb(await createAdminClient().rpc("reorder_lessons", { p_level_id: levelId, p_ids: ids }), "reorder lessons");
  return json({ ok: true });
});
