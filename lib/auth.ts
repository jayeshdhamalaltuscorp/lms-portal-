import "server-only";
import { cache } from "react";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import type { UserRole } from "@/lib/types";

/**
 * Data Access Layer for the current user.
 * Every page and API route gets the user from here, so the session is
 * verified the same way everywhere.
 */

export interface SessionUser {
  id: string;
  email: string;
  fullName: string;
  avatarUrl: string | null;
  role: UserRole;
  isSuspended: boolean;
}

/** The verified current user, or null. Cached for the duration of one request. */
export const getCurrentUser = cache(async (): Promise<SessionUser | null> => {
  const supabase = await createClient();

  // getClaims() verifies the JWT signature, unlike getSession().
  const { data, error } = await supabase.auth.getClaims();
  const claims = data?.claims;
  const userId = claims?.sub as string | undefined;
  if (error || !claims || !userId) return null;

  const { data: found, error: profileError } = await supabase
    .from("profiles")
    .select(PROFILE_COLUMNS)
    .eq("id", userId)
    .maybeSingle<ProfileRow>();

  // Never return null here: the user IS signed in, so null would send them
  // to /login, which the proxy bounces back to /dashboard, an endless loop.
  if (profileError) throw databaseSetupError(profileError.message);

  const profile = found ?? (await createMissingProfile(userId, claims));

  return {
    id: profile.id,
    email: profile.email,
    fullName: profile.full_name,
    avatarUrl: profile.avatar_url,
    role: profile.role,
    isSuspended: profile.is_suspended,
  };
});

const PROFILE_COLUMNS = "id, email, full_name, avatar_url, role, is_suspended";

interface ProfileRow {
  id: string;
  email: string;
  full_name: string;
  avatar_url: string | null;
  role: UserRole;
  is_suspended: boolean;
}

function databaseSetupError(detail: string): Error {
  return new Error(
    `Could not load your profile: ${detail}. Make sure every file in supabase/migrations has been run in the Supabase SQL Editor (in order).`,
  );
}

/**
 * Self-heal: the signup trigger normally creates the profile, but a user who
 * signed up before the database was set up has none. Create it now.
 */
async function createMissingProfile(
  userId: string,
  claims: Record<string, unknown>,
): Promise<ProfileRow> {
  const meta = (claims.user_metadata ?? {}) as Record<string, unknown>;
  const name = typeof meta.full_name === "string" ? meta.full_name : typeof meta.name === "string" ? meta.name : "";

  const { data, error } = await createAdminClient()
    .from("profiles")
    .upsert(
      {
        id: userId,
        email: typeof claims.email === "string" ? claims.email : "",
        full_name: name.slice(0, 100),
        avatar_url: typeof meta.avatar_url === "string" ? meta.avatar_url : null,
      },
      { onConflict: "id", ignoreDuplicates: true },
    )
    .select(PROFILE_COLUMNS)
    .maybeSingle<ProfileRow>();

  if (error) throw databaseSetupError(error.message);
  if (data) return data;

  // ignoreDuplicates returns nothing when the row already existed, so read it.
  const { data: existing, error: readError } = await createAdminClient()
    .from("profiles")
    .select(PROFILE_COLUMNS)
    .eq("id", userId)
    .single<ProfileRow>();
  if (readError || !existing) throw databaseSetupError(readError?.message ?? "profile not found");
  return existing;
}

export function displayName(user: Pick<SessionUser, "fullName" | "email">): string {
  return user.fullName.trim() || user.email.split("@")[0] || "Learner";
}

/** For pages: redirect to login if signed out, or to /suspended if blocked. */
export async function requireUser(nextPath?: string): Promise<SessionUser> {
  const user = await getCurrentUser();
  if (!user) {
    redirect(nextPath ? `/login?next=${encodeURIComponent(nextPath)}` : "/login");
  }
  if (user.isSuspended) redirect("/suspended");
  return user;
}

/** For admin pages: non-admins get a 404 so the admin area is not advertised. */
export async function requireAdmin(): Promise<SessionUser> {
  const user = await requireUser("/admin");
  if (user.role !== "admin") notFound();
  return user;
}
