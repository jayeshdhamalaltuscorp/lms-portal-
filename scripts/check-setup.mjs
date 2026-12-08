// Checks that .env and the Supabase database are set up correctly.
// Usage: npm run check        (read-only; never prints your keys)
import { existsSync, readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";

const ok = (msg) => console.log(`  ✔ ${msg}`);
const bad = (msg) => console.log(`  ✖ ${msg}`);
let problems = 0;
const fail = (msg, fix) => {
  problems++;
  bad(msg);
  if (fix) console.log(`      → ${fix}`);
};

console.log("\n1. .env file");
if (!existsSync(".env")) {
  fail(".env not found", "Run this from the lms-portal folder, and create .env from .env.example");
  process.exit(1);
}
const env = Object.fromEntries(
  readFileSync(".env", "utf8")
    .split(/\r?\n/)
    .filter((l) => /^\s*[A-Z_]+\s*=/.test(l))
    .map((l) => {
      const i = l.indexOf("=");
      return [l.slice(0, i).trim(), l.slice(i + 1).trim().replace(/^["']|["']$/g, "")];
    }),
);
const url = env.NEXT_PUBLIC_SUPABASE_URL;
const anon = env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const secret = env.SUPABASE_SECRET_KEY || env.SUPABASE_SERVICE_ROLE_KEY;
const check = (cond, good, badMsg) => (cond ? ok(good) : fail(badMsg));
check(url?.startsWith("https://"), "NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_URL missing or invalid");
check(anon, "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY missing");
check(secret, "SUPABASE_SECRET_KEY", "SUPABASE_SECRET_KEY missing");
if (problems) process.exit(1);

console.log("\n2. Database (supabase/migrations)");
const admin = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });
const tables = ["profiles", "courses", "levels", "lessons", "tests", "questions", "question_options",
  "enrollments", "lesson_progress", "test_attempts", "certificates"];
let missingTables = false;
let noGrants = false;
for (const t of tables) {
  const { error } = await admin.from(t).select("*").limit(1);
  if (!error) ok(`table ${t}`);
  else if (/permission denied/i.test(error.message)) { noGrants = true; bad(`table ${t}: ${error.message}`); }
  else { missingTables = true; bad(`table ${t}: ${error.message}`); }
}
if (missingTables) fail("Tables are missing", "Run supabase/migrations/0001_init.sql in Supabase → SQL Editor, then 0002_grants.sql");
else if (noGrants) fail("The API roles have no access to the tables", "Run supabase/migrations/0002_grants.sql in Supabase → SQL Editor (make sure it says Success)");

if (!missingTables && !noGrants) {
  // 0003 adds watched_ranges (real watch time) and tests.question_count.
  const [{ error: rangesError }, { error: countError }] = await Promise.all([
    admin.from("lesson_progress").select("watched_ranges").limit(1),
    admin.from("tests").select("question_count").limit(1),
  ]);
  if (rangesError || countError) {
    fail("Watch time and test rules are not set up", "Run supabase/migrations/0003_watch_time_and_rules.sql in Supabase → SQL Editor");
  } else {
    ok("watch time + test rules (0003)");
  }
}

const anonClient = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false } });
const { error: anonError } = await anonClient.from("courses").select("id").limit(1);
if (!missingTables && !noGrants) {
  if (anonError) fail(`Public (browser) access fails: ${anonError.message}`, "Run supabase/migrations/0002_grants.sql");
  else ok("public read access (RLS)");
}

console.log("\n3. Users");
const { data, error } = await admin.auth.admin.listUsers({ perPage: 200 });
if (error) fail(`Cannot list users: ${error.message}`, "Check SUPABASE_SECRET_KEY is the secret key of THIS project");
else if (!missingTables && !noGrants) {
  const { data: profiles } = await admin.from("profiles").select("id, role");
  const byId = new Map((profiles ?? []).map((p) => [p.id, p.role]));
  if (data.users.length === 0) ok("no users yet: sign up in the app");
  for (const u of data.users) {
    const role = byId.get(u.id);
    const who = `user ${u.id.slice(0, 8)}…`;
    if (!role) fail(`${who} has no profile`, "Run supabase/migrations/0002_grants.sql (it creates missing profiles)");
    else ok(`${who} profile ok, role=${role}${u.email_confirmed_at ? "" : " (email NOT confirmed yet)"}`);
  }
  if (data.users.length && ![...byId.values()].includes("admin")) {
    console.log("      (no admin yet: run  update public.profiles set role = 'admin' where email = 'you@example.com';)");
  }
}

console.log(problems ? `\n${problems} problem(s) found. Fix them, then restart npm run dev.\n` : "\nAll good ✔\n");
process.exit(problems ? 1 : 0);
