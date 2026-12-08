-- =====================================================================
-- 0003: real watch time + question counts for tests.
--
-- 1. Watch time: we now store WHICH parts of each video a student has
--    watched (as ranges of seconds). Re-watching the same minute three
--    times still counts as one minute, and skipping ahead counts nothing.
--    lesson_progress.watched_seconds = total length of the watched ranges.
--
-- 2. tests.question_count is kept up to date by a trigger. Students only
--    see a level test once it has at least one question, so an admin who
--    is still writing questions never blocks students.
--
-- Run after 0001_init.sql and 0002_grants.sql.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Watched ranges
-- ---------------------------------------------------------------------
alter table public.lesson_progress
  add column if not exists watched_ranges int4multirange not null default '{}';

-- Rows saved by the old function only know a total; treat it as watched from the start.
update public.lesson_progress
  set watched_ranges = int4multirange(int4range(0, watched_seconds))
  where watched_seconds > 0 and isempty(watched_ranges);

drop function if exists public.record_lesson_progress(uuid, uuid, uuid, integer, integer, integer, integer, boolean);

-- p_starts[i] .. p_ends[i] are the seconds of the video the student played
-- since the last report. Called by the API (service role) only.
create or replace function public.record_watch_progress(
  p_user_id          uuid,
  p_lesson_id        uuid,
  p_course_id        uuid,
  p_starts           integer[],
  p_ends             integer[],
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
  v_row      public.lesson_progress;
  v_reported int4multirange := '{}';
  v_new      int4multirange;
  v_accepted int4multirange := '{}';
  v_budget   integer;
  v_range    int4range;
  v_len      integer;
  v_lo       integer;
  v_hi       integer;
  i          integer;
begin
  -- Create the row on the first report, otherwise lock it.
  insert into public.lesson_progress (user_id, lesson_id, course_id)
  values (p_user_id, p_lesson_id, p_course_id)
  on conflict (user_id, lesson_id) do nothing
  returning * into v_row;

  if found then
    v_budget := 60; -- first report for this lesson
  else
    select * into v_row
      from public.lesson_progress
      where user_id = p_user_id and lesson_id = p_lesson_id
      for update;
    -- New seconds can only grow as fast as real time allows (2.5x covers
    -- 2x playback speed), so a modified client cannot claim a whole video.
    v_budget := ceil(extract(epoch from (now() - v_row.updated_at)) * 2.5)::integer + 2;
  end if;

  -- The reported ranges, clipped to the video.
  for i in 1 .. coalesce(array_length(p_starts, 1), 0) loop
    v_lo := greatest(coalesce(p_starts[i], 0), 0);
    v_hi := least(coalesce(p_ends[i], 0), greatest(p_duration, 0));
    if v_hi > v_lo then
      v_reported := v_reported + int4multirange(int4range(v_lo, v_hi));
    end if;
  end loop;

  -- Only parts that were not watched before are new.
  v_new := v_reported - v_row.watched_ranges;

  for v_range in select r from unnest(v_new) as r order by r loop
    exit when v_budget <= 0;
    v_len := upper(v_range) - lower(v_range);
    if v_len > v_budget then
      v_range := int4range(lower(v_range), lower(v_range) + v_budget);
      v_len := v_budget;
    end if;
    v_accepted := v_accepted + int4multirange(v_range);
    v_budget := v_budget - v_len;
  end loop;

  update public.lesson_progress lp
    set watched_ranges  = lp.watched_ranges + v_accepted,
        watched_seconds = (
          select coalesce(sum(upper(r) - lower(r)), 0)::integer
          from unnest(lp.watched_ranges + v_accepted) as r
        ),
        last_position   = greatest(coalesce(p_position, 0), 0),
        updated_at      = now()
    where lp.user_id = p_user_id and lp.lesson_id = p_lesson_id
    returning * into v_row;

  -- Complete once enough has been watched (or for reading lessons on request). Never un-complete.
  if v_row.completed_at is null
     and (p_force_complete or (p_duration > 0 and v_row.watched_seconds >= p_required_seconds)) then
    update public.lesson_progress
      set completed_at = now()
      where user_id = p_user_id and lesson_id = p_lesson_id
      returning * into v_row;
  end if;

  return v_row;
end;
$$;

revoke all on function public.record_watch_progress(uuid, uuid, uuid, integer[], integer[], integer, integer, integer, boolean)
  from public, anon, authenticated;
grant execute on function public.record_watch_progress(uuid, uuid, uuid, integer[], integer[], integer, integer, integer, boolean)
  to service_role;

-- ---------------------------------------------------------------------
-- 2. Question count per test
-- ---------------------------------------------------------------------
alter table public.tests
  add column if not exists question_count integer not null default 0 check (question_count >= 0);

update public.tests t
  set question_count = (select count(*) from public.questions q where q.test_id = t.id);

create or replace function public.sync_test_question_count()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op in ('INSERT', 'UPDATE') then
    update public.tests
      set question_count = (select count(*) from public.questions where test_id = new.test_id)
      where id = new.test_id;
  end if;
  if tg_op in ('DELETE', 'UPDATE') then
    update public.tests
      set question_count = (select count(*) from public.questions where test_id = old.test_id)
      where id = old.test_id;
  end if;
  return null;
end;
$$;

revoke all on function public.sync_test_question_count() from public, anon, authenticated;

drop trigger if exists questions_sync_test_count on public.questions;
create trigger questions_sync_test_count
  after insert or delete or update of test_id on public.questions
  for each row execute function public.sync_test_question_count();

-- ---------------------------------------------------------------------
-- 3. Admin statistics: add total watch time
-- ---------------------------------------------------------------------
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
    'active_learners_7d', (select count(distinct user_id) from public.lesson_progress where updated_at > now() - interval '7 days'),
    'watched_seconds',    (select coalesce(sum(watched_seconds), 0) from public.lesson_progress)
  );
$$;

revoke all on function public.admin_stats() from public, anon, authenticated;
grant execute on function public.admin_stats() to service_role;
