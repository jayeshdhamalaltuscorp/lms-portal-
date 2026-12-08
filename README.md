# LearnPath — level-based LMS

A learning platform where every course is split into **levels**. Students watch a level's video lessons (in any order), pass the level's **test** (3 attempts by default) and only then unlock the next level. Finishing every level issues a verifiable **certificate**.

**Stack:** Next.js 16 (App Router, TypeScript) · Supabase (PostgreSQL, Auth, Storage) · REST route handlers · Tailwind CSS 4 · Vercel.

---

## Features

**Students**
- Sign up / log in with email + password or Google; email confirmation; forgot / reset password; log out of all devices
- Course catalog with search, categories and pagination; course pages with full syllabus and lock states
- Free one-click enrollment
- Video lessons streamed from a private bucket through short-lived signed URLs, with resume-where-you-left-off
- A lesson completes automatically at **90 % actually watched**; skipping ahead doesn't count, and the server caps how fast watch time can grow
- Reading (text-only) lessons with "Mark as complete"
- Level tests: random question selection from a question bank, shuffled options, server-enforced timer, answer auto-save, auto-submit when time runs out, 3 attempts, results with review (correct answers shown after passing or using all attempts)
- Dashboard with progress, recent results and certificates; printable public certificate page with a unique ID

**Admins**
- Overview dashboard (students, active learners, enrollments, pass rate, certificates…)
- Course builder: details, cover image, publish/unpublish, delete
- Levels and lessons: add, edit, reorder, delete; upload videos straight to Supabase Storage with a progress bar
- Test builder per level: pass mark, time limit, max attempts, questions per attempt; question bank with single choice, multiple choice and true/false questions plus explanations
- User management: search, promote to admin, suspend (also bans at Supabase Auth level), view each student's progress per level, **reset a student's test attempts**

**Security**
- Row Level Security on every table. The database only allows **reads**, and all writes go through the API after authorization. Test answers are admin-only at the database level and never sent to students.
- Proxy (`src/proxy.ts`) refreshes sessions and guards pages; every page and API route re-checks the user and role
- Zod validation on every API body, same-origin (CSRF) check on every mutating request, security headers
- Service-role key used only on the server

---

## 1. Create the Supabase project

1. Create a project at [supabase.com](https://supabase.com) (the free plan is fine).
2. **SQL Editor → New query**: run each file in [`supabase/migrations/`](supabase/migrations/) **in order**, pasting each one into a new query:
   - [`0001_init.sql`](supabase/migrations/0001_init.sql) creates all tables, RLS policies, functions and the `videos` (private) and `thumbnails` (public) storage buckets.
   - [`0002_grants.sql`](supabase/migrations/0002_grants.sql) gives the API roles access to the tables. New Supabase projects don't do this automatically, and without it every query fails with *permission denied*.
   - [`0003_watch_time_and_rules.sql`](supabase/migrations/0003_watch_time_and_rules.sql) records which parts of each video a student actually watched (so rewatching or skipping ahead is not counted twice), keeps each test's question count up to date, and adds total watch time to the admin stats.
3. **Authentication → URL Configuration**
   - Site URL: `http://localhost:3000` (change to your Vercel URL later)
   - Redirect URLs: add `http://localhost:3000/**` and `https://<your-app>.vercel.app/**`
4. *(Optional)* **Authentication → Providers → Google**: enable it with a Google OAuth client ID/secret. In Google Cloud, set the authorized redirect URI to `https://<project-ref>.supabase.co/auth/v1/callback`.
5. *(Recommended)* **Authentication → Email Templates**, so links work even when opened on another device:
   - Confirm signup: `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email&next=/dashboard`
   - Reset password: `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery&next=/reset-password`

   (The default templates also work, via `/auth/callback`, as long as the link is opened in the same browser.)
6. The built-in email sender is rate-limited to a few emails per hour. For real users, set up custom SMTP (e.g. Resend) under **Authentication → SMTP Settings**.

## 2. Run locally

Fill in the 3 Supabase values in the `.env` file at the project root (see `.env.example`; `.env` is git-ignored). Then run:

```bash
npm install
npm run dev                  # http://localhost:3000
```

`NEXT_PUBLIC_*` values are baked in when the app starts or builds, so **restart `npm run dev` after editing `.env`**, and redeploy on Vercel after changing variables there.

## 3. Make yourself an admin

Sign up in the app, confirm your email, then run this in the Supabase SQL Editor:

```sql
update public.profiles set role = 'admin' where email = 'you@example.com';
```

Log out and back in. The **Admin** link appears in the header, and from then on you can promote other users in **Admin → Users**.

## 4. Deploy to Vercel

1. Push the repo to GitHub and import it in Vercel.
2. Add the same 4 environment variables (set `NEXT_PUBLIC_SITE_URL` to the production URL).
3. In Supabase, update the **Site URL** and **Redirect URLs** to the Vercel domain.

---

## Supabase free plan limits (important)

| Limit | Value | What it means here |
|---|---|---|
| Max file size | **50 MB per file** | Each lesson video must be ≤ 50 MB. Compress it (e.g. HandBrake, 720p H.264, about 1–1.5 Mbps fits about 5 minutes) or split long lessons. |
| Storage | 1 GB | Roughly 20–40 compressed lesson videos in total |
| Bandwidth (egress) | 5 GB / month | Every video view downloads the file, so this is the first limit you'll hit as students grow |
| Inactivity | Free projects pause after 7 days without activity | Use the Pro plan in production |

When you outgrow these, the code is ready for a move to a video host like Mux or Bunny Stream. Only `getLessonVideoUrl` and the upload route need to change.

---

## Project structure

```
lms-portal/
├── app/                      Pages and API (Next.js App Router)
│   ├── login/
│   │   ├── page.tsx          SSR: server-rendered page (auth checks, data loading)
│   │   └── login.tsx         CSR: "use client" form, state and events
│   ├── signup/               page.tsx + signup.tsx
│   ├── forgot-password/      page.tsx + forgot-password.tsx
│   ├── reset-password/       page.tsx
│   ├── profile/              page.tsx + profile.tsx
│   ├── dashboard/            page.tsx
│   ├── courses/              page.tsx (catalog) · [slug]/page.tsx + course.tsx
│   ├── learn/[slug]/
│   │   ├── lessons/[lessonId]/   page.tsx + lesson.tsx (video player)
│   │   └── levels/[levelId]/test/ page.tsx + test.tsx (test runner)
│   ├── certificates/[code]/  page.tsx + certificate.tsx
│   ├── admin/                layout.tsx + admin-nav.tsx, overview, courses/, users/
│   ├── api/                  REST API route handlers (see below)
│   └── auth/                 OAuth / email-link callbacks
├── components/               Shared components used by several pages
│   ├── ui/                   Buttons, inputs, cards, badges…
│   ├── layout/               Header, footer
│   ├── auth/                 AuthCard, NewPasswordForm
│   ├── course/               CourseCard, Syllabus
│   └── admin/                CourseForm
├── lib/                      Server logic and helpers
│   ├── auth.ts               getCurrentUser / requireUser / requireAdmin
│   ├── api.ts                Route-handler helpers: errors, zod, CSRF, auth guards
│   ├── validation.ts         All request schemas (zod)
│   ├── types.ts              Database row types
│   ├── services/             course-state (unlock rules), learning, tests, questions, storage
│   ├── supabase/             Supabase clients (server, admin, proxy)
│   └── client/               Browser helpers (fetch wrapper, uploads)
├── supabase/migrations/      Database schema, RLS, functions, storage buckets
├── proxy.ts                  Session refresh + page protection (Next 16 "proxy")
└── .env                      Your keys (git-ignored); template in .env.example
```

**SSR / CSR rule:** each `page.tsx` is a Server Component. It runs on the server, verifies the user and loads data, so secrets and the database never reach the browser. The file next to it (for example `login.tsx`) starts with `"use client"` and holds only the interactive parts. Components shared by several pages live in `components/`.

### REST API

| Method & path | Who | Purpose |
|---|---|---|
| `POST /api/auth/signup` · `login` · `logout` · `forgot-password` · `update-password` | public / user | Authentication |
| `GET /api/auth/google` | public | Start Google sign-in |
| `POST /api/courses/:id/enroll` | user | Free enrollment |
| `GET /api/lessons/:id/video` | user | Signed video URL (only if the level is unlocked) |
| `POST /api/lessons/:id/progress` | user | Report watched seconds / position |
| `POST /api/tests/:id/attempts` | user | Start or resume a test attempt |
| `GET`, `PATCH /api/attempts/:id` | user | Read attempt / auto-save answers |
| `POST /api/attempts/:id/submit` | user | Submit and grade |
| `PATCH /api/profile` | user | Update name |
| `POST /api/admin/courses`, `PATCH`/`DELETE /api/admin/courses/:id` | admin | Courses |
| `POST /api/admin/courses/:id/levels`, `PUT …/levels/order` | admin | Levels |
| `PATCH`/`DELETE /api/admin/levels/:id`, `POST …/lessons`, `PUT …/lessons/order`, `PUT …/test` | admin | Levels, lessons, test settings |
| `PATCH`/`DELETE /api/admin/lessons/:id` | admin | Lessons and videos |
| `POST /api/admin/tests/:id/questions`, `PATCH`/`DELETE /api/admin/questions/:id` | admin | Question bank |
| `POST /api/admin/uploads` | admin | Signed upload URL (browser uploads directly to Storage) |
| `PATCH /api/admin/users/:id`, `POST …/reset-attempts` | admin | Roles, suspension, attempt resets |

Errors always come back as `{ "error": { "message", "code", "details?" } }`.

## Scripts

```bash
npm run dev     # development server
npm run build   # production build
npm run lint    # ESLint
npm run check   # checks .env + database setup and tells you what to fix (read-only)
npx tsc --noEmit
```
