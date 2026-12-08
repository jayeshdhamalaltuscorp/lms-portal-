/**
 * Environment variables, read lazily so a missing variable fails with a
 * clear message at the point of use instead of breaking the whole build.
 *
 * NEXT_PUBLIC_* variables must be referenced literally (process.env.NEXT_PUBLIC_X)
 * so that Next.js can inline them into the browser bundle.
 */

function required(value: string | undefined, name: string): string {
  if (!value) {
    throw new Error(
      `Missing environment variable ${name}. Fill it in in the .env file (see .env.example), then restart the server.`,
    );
  }
  return value;
}

export function supabaseUrl(): string {
  return required(process.env.NEXT_PUBLIC_SUPABASE_URL, "NEXT_PUBLIC_SUPABASE_URL");
}

/** Publishable key (sb_publishable_…) or legacy anon key — either name works. */
export function supabaseAnonKey(): string {
  return required(
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY",
  );
}

/**
 * Secret key (sb_secret_…) or legacy service_role key — either name works.
 * Server only. Bypasses RLS — never expose to the browser.
 */
export function supabaseServiceRoleKey(): string {
  return required(
    process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY,
    "SUPABASE_SECRET_KEY",
  );
}

/**
 * Public base URL of the site, used for auth email links and OAuth redirects.
 * Falls back to the request origin when NEXT_PUBLIC_SITE_URL is not set.
 */
export function siteUrl(requestOrigin?: string): string {
  const fromEnv = process.env.NEXT_PUBLIC_SITE_URL;
  if (fromEnv) return fromEnv.replace(/\/$/, "");
  if (requestOrigin) return requestOrigin;
  if (process.env.VERCEL_URL) return `https://${process.env.VERCEL_URL}`;
  return "http://localhost:3000";
}
