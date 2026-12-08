import { handler, json } from "@/lib/api";
import { createClient } from "@/lib/supabase/server";

export const POST = handler(async (request) => {
  const supabase = await createClient();
  const everywhere = request.nextUrl.searchParams.get("scope") === "global";
  await supabase.auth.signOut({ scope: everywhere ? "global" : "local" });
  return json({ ok: true });
});
