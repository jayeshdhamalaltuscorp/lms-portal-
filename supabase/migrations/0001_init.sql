-- =====================================================================
-- LMS Portal — initial schema
--
-- Security model
--   * Every table has Row Level Security (RLS) enabled.
--   * RLS policies only grant READ access. Students can read published
--     course content and their own progress; admins can read everything.
--   * ALL writes go through the Next.js API (route handlers), which
--     authorises the request and then uses the service-role key.
--     The anon / authenticated roles have no INSERT/UPDATE/DELETE policies,
--     so a user calling Supabase directly from the browser cannot change data.
--   * Test questions & answers are admin-only at the database level.
--     Students only ever receive questions through the API, without answers.
-- =====================================================================

create schema if not exists extensions;
create extension if not exists pg_trgm with schema extensions;

-- ---------------------------------------------------------------------
-- Types
-- ---------------------------------------------------------------------
create type public.user_role as enum ('student', 'admin');
create type public.question_type as enum ('single', 'multiple', 'true_false');
create type public.course_difficulty as enum ('beginner', 'intermediate', 'advanced');

-- ---------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- profiles (1:1 with auth.users)
-- ---------------------------------------------------------------------
create table public.profiles (
  id           uuid primary key references auth.users (id) on delete cascade,
  email        text not null default '',
  full_name    text not null default '' check (char_length(full_name) <= 100),
  avatar_url   text,
  role         public.user_role not null default 'student',
  is_suspended boolean not null default false,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create index profiles_role_idx on public.profiles (role);
create index profiles_created_at_idx on public.profiles (created_at desc);
create index profiles_email_trgm_idx on public.profiles using gin (email extensions.gin_trgm_ops);
create index profiles_full_name_trgm_idx on public.profiles using gin (full_name extensions.gin_trgm_ops);

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- Create a profile automatically whenever someone signs up (email or Google).
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, full_name, avatar_url)
  values (
    new.id,
    coalesce(new.email, ''),
    left(coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', ''), 100),
    new.raw_user_meta_data ->> 'avatar_url'
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Keep profiles.email in sync when a user changes their email.
create or replace function public.handle_user_email_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.profiles set email = coalesce(new.email, '') where id = new.id;
  return new;
end;
$$;

create trigger on_auth_user_email_changed
  after update of email on auth.users
  for each row
  when (old.email is distinct from new.email)
  execute function public.handle_user_email_change();

-- Is the current request made by an active admin?
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.profiles
    where id = (select auth.uid())
      and role = 'admin'
      and not is_suspended
  );
$$;

-- ---------------------------------------------------------------------
-- courses → levels → lessons
-- ---------------------------------------------------------------------
create table public.courses (
  id                uuid primary key default gen_random_uuid(),
  slug              text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 120),
  title             text not null check (char_length(title) between 3 and 150),
  short_description text not null default '' check (char_length(short_description) <= 300),
  description       text not null default '' check (char_length(description) <= 10000),
  thumbnail_path    text,
  category          text not null default 'General' check (char_length(category) between 1 and 50),
  difficulty        public.course_difficulty not null default 'beginner',
  is_published      boolean not null default false,
  created_by        uuid references public.profiles (id) on delete set null,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now()
);

create index courses_published_idx on public.courses (is_published, created_at desc);
create index courses_category_idx on public.courses (category);

create trigger courses_set_updated_at
  before update on public.courses
  for each row execute function public.set_updated_at();

create table public.levels (
  id          uuid primary key default gen_random_uuid(),
  course_id   uuid not null references public.courses (id) on delete cascade,
  title       text not null check (char_length(title) between 1 and 150),
  description text not null default '' check (char_length(description) <= 2000),
  position    integer not null check (position >= 0),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index levels_course_position_idx on public.levels (course_id, position);

create trigger levels_set_updated_at
  before update on public.levels
  for each row execute function public.set_updated_at();

create table public.lessons (
  id               uuid primary key default gen_random_uuid(),
  level_id         uuid not null references public.levels (id) on delete cascade,
  -- Denormalised from levels.course_id (kept correct by trigger) so that
  -- per-course queries and RLS checks need no extra join.
  course_id        uuid not null references public.courses (id) on delete cascade,
  title            text not null check (char_length(title) between 1 and 150),
  content          text not null default '' check (char_length(content) <= 20000),
  video_path       text,
  duration_seconds integer not null default 0 check (duration_seconds >= 0),
  position         integer not null check (position >= 0),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);

create index lessons_level_position_idx on public.lessons (level_id, position);
create index lessons_course_idx on public.lessons (course_id);

create trigger lessons_set_updated_at
  before update on public.lessons
  for each row execute function public.set_updated_at();

-- Fill course_id from the parent level (used by lessons and tests).
create or replace function public.set_course_id_from_level()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  select l.course_id into new.course_id from public.levels l where l.id = new.level_id;
  if new.course_id is null then
    raise exception 'Level % does not exist', new.level_id;
  end if;
  return new;
end;
$$;

create trigger lessons_set_course_id
  before insert or update of level_id on public.lessons
  for each row execute function public.set_course_id_from_level();

-- ---------------------------------------------------------------------
-- Tests (one per level) → questions → options
-- ---------------------------------------------------------------------
create table public.tests (
  id                    uuid primary key default gen_random_uuid(),
  level_id              uuid not null unique references public.levels (id) on delete cascade,
  course_id             uuid not null references public.courses (id) on delete cascade,
  title                 text not null check (char_length(title) between 1 and 150),
  description           text not null default '' check (char_length(description) <= 2000),
  pass_percentage       integer not null default 70 check (pass_percentage between 1 and 100),
  time_limit_minutes    integer not null default 20 check (time_limit_minutes between 1 and 300),
  max_attempts          integer not null default 3 check (max_attempts between 1 and 20),
  -- null = every question in the bank, otherwise a random subset of this size
  questions_per_attempt integer check (questions_per_attempt is null or questions_per_attempt > 0),
  created_at            timestamptz not null default now(),
  updated_at            timestamptz not null default now()
);

create index tests_course_idx on public.tests (course_id);

create trigger tests_set_updated_at
  before update on public.tests
  for each row execute function public.set_updated_at();

create trigger tests_set_course_id
  before insert or update of level_id on public.tests
  for each row execute function public.set_course_id_from_level();

create table public.questions (
  id          uuid primary key default gen_random_uuid(),
  test_id     uuid not null references public.tests (id) on delete cascade,
  type        public.question_type not null default 'single',
  prompt      text not null check (char_length(prompt) between 1 and 2000),
  explanation text not null default '' check (char_length(explanation) <= 2000),
  position    integer not null check (position >= 0),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index questions_test_position_idx on public.questions (test_id, position);

create trigger questions_set_updated_at
  before update on public.questions
  for each row execute function public.set_updated_at();

create table public.question_options (
  id          uuid primary key default gen_random_uuid(),
  question_id uuid not null references public.questions (id) on delete cascade,
  label       text not null check (char_length(label) between 1 and 500),
  is_correct  boolean not null default false,
  position    integer not null check (position >= 0)
);

create index question_options_question_idx on public.question_options (question_id, position);

-- ---------------------------------------------------------------------
-- Student activity
-- ---------------------------------------------------------------------
create table public.enrollments (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references public.profiles (id) on delete cascade,
  course_id    uuid not null references public.courses (id) on delete cascade,
  enrolled_at  timestamptz not null default now(),
  completed_at timestamptz,
  unique (user_id, course_id)
);

create index enrollments_course_idx on public.enrollments (course_id);
create index enrollments_enrolled_at_idx on public.enrollments (enrolled_at desc);

create table public.lesson_progress (
  user_id         uuid not null references public.profiles (id) on delete cascade,
  lesson_id       uuid not null references public.lessons (id) on delete cascade,
  course_id       uuid not null references public.courses (id) on delete cascade,
  watched_seconds integer not null default 0 check (watched_seconds >= 0),
  last_position   integer not null default 0 check (last_position >= 0),
  completed_at    timestamptz,
  updated_at      timestamptz not null default now(),
  primary key (user_id, lesson_id)
);

create index lesson_progress_user_course_idx on public.lesson_progress (user_id, course_id);
create index lesson_progress_lesson_idx on public.lesson_progress (lesson_id);

create table public.test_attempts (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references public.profiles (id) on delete cascade,
  test_id        uuid not null references public.tests (id) on delete cascade,
  course_id      uuid not null references public.courses (id) on delete cascade,
  attempt_number integer not null check (attempt_number > 0),
  -- Questions drawn for this attempt, in the order they are shown.
  question_ids   uuid[] not null,
  -- { "<question_id>": ["<option_id>", ...] }
  answers        jsonb,
  score          integer,
  total          integer,
  percentage     numeric(5, 2),
  passed         boolean,
  started_at     timestamptz not null default now(),
  expires_at     timestamptz not null,
  submitted_at   timestamptz,
  -- Set when an admin resets a student's attempts. Voided attempts do not
  -- count towards the attempt limit but stay for the audit trail.
  voided_at      timestamptz,
  unique (user_id, test_id, attempt_number)
);

create index test_attempts_user_course_idx on public.test_attempts (user_id, course_id);
create index test_attempts_test_idx on public.test_attempts (test_id);
create index test_attempts_submitted_idx on public.test_attempts (submitted_at desc) where submitted_at is not null;

-- At most one in-progress attempt per user per test (protects against
-- double-clicks and parallel requests).
create unique index test_attempts_one_open_idx
  on public.test_attempts (user_id, test_id)
  where submitted_at is null and voided_at is null;

create table public.certificates (
  id        uuid primary key default gen_random_uuid(),
  code      text not null unique default upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12)),
  user_id   uuid not null references public.profiles (id) on delete cascade,
  course_id uuid not null references public.courses (id) on delete cascade,
  issued_at timestamptz not null default now(),
  unique (user_id, course_id)
);

create index certificates_course_idx on public.certificates (course_id);

-- ---------------------------------------------------------------------
-- Atomic lesson-progress update (called by the API with the service role)
--
-- Watched time can only grow as fast as real time allows (max 2.5x, which
-- covers 2x playback speed), so a modified client cannot fake watching a
-- whole video in one request.
-- ---------------------------------------------------------------------
create or replace function public.record_lesson_progress(
  p_user_id          uuid,
  p_lesson_id        uuid,
  p_course_id        uuid,
  p_delta_seconds    integer,
  p_position         integer,
  p_duration         integer,
  p_required_seconds integer,
  p_force_complete   boolean default false
)
returns public.lesson_progress
language plpgsql
set search_path = ''
as $$
declare
  v_delta  integer := least(greatest(coalesce(p_delta_seconds, 0), 0), 60);
  v_result public.lesson_progress;
begin
  insert into public.lesson_progress as lp
    (user_id, lesson_id, course_id, watched_seconds, last_position, completed_at, updated_at)
  values (
    p_user_id,
    p_lesson_id,
    p_course_id,
    least(v_delta, greatest(p_duration, 0)),
    greatest(coalesce(p_position, 0), 0),
    case
      when p_force_complete then now()
      when p_duration > 0 and least(v_delta, p_duration) >= p_required_seconds then now()
    end,
    now()
  )
  on conflict (user_id, lesson_id) do update
    set watched_seconds = least(
          greatest(p_duration, lp.watched_seconds),
          lp.watched_seconds + least(
            v_delta,
            ceil(extract(epoch from (now() - lp.updated_at)) * 2.5)::integer + 2
          )
        ),
        last_position = greatest(coalesce(p_position, 0), 0),
        updated_at = now()
  returning * into v_result;

  -- Mark complete once enough has been watched (never un-complete).
  if v_result.completed_at is null
     and (p_force_complete or (p_duration > 0 and v_result.watched_seconds >= p_required_seconds)) then
    update public.lesson_progress
      set completed_at = now()
      where user_id = p_user_id and lesson_id = p_lesson_id
      returning * into v_result;
  end if;

  return v_result;
end;
$$;

revoke all on function public.record_lesson_progress(uuid, uuid, uuid, integer, integer, integer, integer, boolean) from public, anon, authenticated;
grant execute on function public.record_lesson_progress(uuid, uuid, uuid, integer, integer, integer, integer, boolean) to service_role;

-- Reorder rows in one statement (positions = index in the given array).
create or replace function public.reorder_levels(p_course_id uuid, p_ids uuid[])
returns void
language sql
set search_path = ''
as $$
  update public.levels l
     set position = o.idx - 1
    from unnest(p_ids) with ordinality as o(id, idx)
   where l.id = o.id and l.course_id = p_course_id;
$$;

create or replace function public.reorder_lessons(p_level_id uuid, p_ids uuid[])
returns void
language sql
set search_path = ''
as $$
  update public.lessons l
     set position = o.idx - 1
    from unnest(p_ids) with ordinality as o(id, idx)
   where l.id = o.id and l.level_id = p_level_id;
$$;

revoke all on function public.reorder_levels(uuid, uuid[]) from public, anon, authenticated;
revoke all on function public.reorder_lessons(uuid, uuid[]) from public, anon, authenticated;
grant execute on function public.reorder_levels(uuid, uuid[]) to service_role;
grant execute on function public.reorder_lessons(uuid, uuid[]) to service_role;

-- Platform statistics for the admin dashboard.
create or replace function public.admin_stats()
returns json
language sql
stable
set search_path = ''
as $$
  select json_build_object(
    'total_students',     (select count(*) from public.profiles where role = 'student'),
    'new_students_7d',    (select count(*) from public.profiles where role = 'student' and created_at > now() - interval '7 days'),
    'total_courses',      (select count(*) from public.courses),
    'published_courses',  (select count(*) from public.courses where is_published),
    'total_enrollments',  (select count(*) from public.enrollments),
    'completed_courses',  (select count(*) from public.enrollments where completed_at is not null),
    'tests_taken',        (select count(*) from public.test_attempts where submitted_at is not null),
    'tests_passed',       (select count(*) from public.test_attempts where passed),
    'certificates',       (select count(*) from public.certificates),
    'active_learners_7d', (select count(distinct user_id) from public.lesson_progress where updated_at > now() - interval '7 days')
  );
$$;

revoke all on function public.admin_stats() from public, anon, authenticated;
grant execute on function public.admin_stats() to service_role;

-- ---------------------------------------------------------------------
-- Row Level Security (read-only policies — see header)
-- ---------------------------------------------------------------------
alter table public.profiles         enable row level security;
alter table public.courses          enable row level security;
alter table public.levels           enable row level security;
alter table public.lessons          enable row level security;
alter table public.tests            enable row level security;
alter table public.questions        enable row level security;
alter table public.question_options enable row level security;
alter table public.enrollments      enable row level security;
alter table public.lesson_progress  enable row level security;
alter table public.test_attempts    enable row level security;
alter table public.certificates     enable row level security;

create policy "profiles: read own or admin" on public.profiles
  for select to authenticated
  using (id = (select auth.uid()) or (select public.is_admin()));

create policy "courses: read published or admin" on public.courses
  for select to anon, authenticated
  using (is_published or (select public.is_admin()));

create policy "levels: read if course visible" on public.levels
  for select to anon, authenticated
  using (exists (
    select 1 from public.courses c
    where c.id = levels.course_id and (c.is_published or (select public.is_admin()))
  ));

create policy "lessons: read if course visible" on public.lessons
  for select to anon, authenticated
  using (exists (
    select 1 from public.courses c
    where c.id = lessons.course_id and (c.is_published or (select public.is_admin()))
  ));

create policy "tests: read if course visible" on public.tests
  for select to anon, authenticated
  using (exists (
    select 1 from public.courses c
    where c.id = tests.course_id and (c.is_published or (select public.is_admin()))
  ));

create policy "questions: admin only" on public.questions
  for select to authenticated
  using ((select public.is_admin()));

create policy "question_options: admin only" on public.question_options
  for select to authenticated
  using ((select public.is_admin()));

create policy "enrollments: read own or admin" on public.enrollments
  for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));

create policy "lesson_progress: read own or admin" on public.lesson_progress
  for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));

create policy "test_attempts: read own or admin" on public.test_attempts
  for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));

create policy "certificates: read own or admin" on public.certificates
  for select to authenticated
  using (user_id = (select auth.uid()) or (select public.is_admin()));

-- ---------------------------------------------------------------------
-- Storage buckets
--   videos      private — only reachable through short-lived signed URLs
--               that the API creates after checking the level is unlocked.
--   thumbnails  public  — course cover images.
-- No storage.objects policies are created: only the service role (API)
-- can upload or sign URLs. 50 MB is the Supabase free-plan file limit.
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('videos', 'videos', false, 52428800, array['video/mp4', 'video/webm', 'video/quicktime']),
  ('thumbnails', 'thumbnails', true, 5242880, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do nothing;
