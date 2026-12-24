-- Stillroom schema.
-- Every table: primary key (user_id, id), row level security, per-group merge, server revision.

-- ---------------------------------------------------------------------------
-- Internal schema: not exposed through the API
-- ---------------------------------------------------------------------------
create schema if not exists stillroom_private;
revoke all on schema stillroom_private from public;
grant usage on schema stillroom_private to authenticated;

create sequence stillroom_private.rev_seq as bigint;
grant usage on sequence stillroom_private.rev_seq to authenticated;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------
create table public.tasks (
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id            uuid not null,
  title         text not null check (char_length(btrim(title)) between 1 and 200),
  description   text not null default '' check (char_length(description) <= 5000),
  priority      text not null default 'medium' check (priority in ('urgent', 'high', 'medium', 'low')),
  start_date    date not null,
  end_date      date not null,
  start_time    time,
  end_time      time,
  deadline_date date,
  deadline_time time,
  completed_at  timestamptz,
  completed_on  date,
  set_aside     boolean not null default false,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  deleted_at    timestamptz,
  stamps        jsonb not null default '{}'::jsonb check (jsonb_typeof(stamps) = 'object'),
  rev           bigint not null default 0,
  primary key (user_id, id),
  constraint tasks_range_valid check (end_date >= start_date),
  constraint tasks_slot_valid check (end_time is null or (start_time is not null and end_time > start_time)),
  constraint tasks_deadline_valid check (deadline_time is null or deadline_date is not null),
  constraint tasks_completion_valid check ((completed_at is null) = (completed_on is null))
);

create table public.subtasks (
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id         uuid not null,
  task_id    uuid not null,
  title      text not null check (char_length(btrim(title)) between 1 and 200),
  done       boolean not null default false,
  position   double precision not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  stamps     jsonb not null default '{}'::jsonb check (jsonb_typeof(stamps) = 'object'),
  rev        bigint not null default 0,
  primary key (user_id, id),
  foreign key (user_id, task_id) references public.tasks (user_id, id) on delete cascade
);

create table public.sticky_notes (
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id         uuid not null,
  body       text not null default '' check (char_length(body) <= 1000),
  color      text not null default 'butter' check (color in ('butter', 'blush', 'sage', 'sky', 'lilac')),
  side       text not null default 'left' check (side in ('left', 'right')),
  x          double precision not null default 0.5 check (x between 0 and 1),
  y          double precision not null default 0 check (y between 0 and 20000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  stamps     jsonb not null default '{}'::jsonb check (jsonb_typeof(stamps) = 'object'),
  rev        bigint not null default 0,
  primary key (user_id, id)
);

create table public.focus_sessions (
  user_id         uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id              uuid not null,
  task_id         uuid,
  task_title      text not null default '' check (char_length(task_title) <= 200),
  started_at      timestamptz not null,
  ended_at        timestamptz not null,
  local_date      date not null,
  planned_seconds integer not null check (planned_seconds between 1 and 14400),
  focused_seconds integer not null check (focused_seconds between 0 and 14400),
  finished        boolean not null default false,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  deleted_at      timestamptz,
  stamps          jsonb not null default '{}'::jsonb check (jsonb_typeof(stamps) = 'object'),
  rev             bigint not null default 0,
  primary key (user_id, id),
  constraint focus_sessions_order check (ended_at >= started_at)
);

create table public.task_events (
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id         uuid not null,
  task_id    uuid not null,
  type       text not null check (type in ('created', 'completed', 'restored', 'rescheduled', 'set_aside', 'resumed', 'deleted')),
  task_title text not null default '' check (char_length(task_title) <= 200),
  local_date date not null,
  detail     jsonb not null default '{}'::jsonb check (pg_column_size(detail) <= 2000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  stamps     jsonb not null default '{}'::jsonb check (jsonb_typeof(stamps) = 'object'),
  rev        bigint not null default 0,
  primary key (user_id, id)
);

create table public.preferences (
  user_id             uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id                  uuid not null,
  display_name        text not null default '' check (char_length(display_name) <= 60),
  theme               text not null default 'system' check (theme in ('system', 'light', 'dark')),
  focus_minutes       smallint not null default 25 check (focus_minutes between 1 and 180),
  short_break_minutes smallint not null default 5 check (short_break_minutes between 1 and 60),
  long_break_minutes  smallint not null default 15 check (long_break_minutes between 1 and 120),
  long_break_every    smallint not null default 4 check (long_break_every between 2 and 12),
  auto_start_breaks   boolean not null default true,
  chime               boolean not null default true,
  ambience            text not null default 'rain' check (ambience in ('none', 'rain', 'fireflies', 'snow')),
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  deleted_at          timestamptz,
  stamps              jsonb not null default '{}'::jsonb check (jsonb_typeof(stamps) = 'object'),
  rev                 bigint not null default 0,
  primary key (user_id, id),
  constraint preferences_one_per_user check (id = user_id)
);

-- ---------------------------------------------------------------------------
-- Merge trigger
--
-- Arguments: "group=col,col" strings. Each group is a last-write-wins register whose
-- clock is stamps->>group (milliseconds). Columns not listed keep their first value.
-- ---------------------------------------------------------------------------
create or replace function stillroom_private.merge_row()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  now_ms   constant bigint := (extract(epoch from clock_timestamp()) * 1000)::bigint;
  max_ms   constant bigint := now_ms + 120000; -- tolerate two minutes of clock drift
  incoming jsonb;
  merged   jsonb;
  stamps   jsonb := '{}'::jsonb;
  arg      text;
  grp      text;
  col      text;
  new_ms   bigint;
  old_ms   bigint;
begin
  if auth.uid() is not null then
    new.user_id := auth.uid();
  end if;

  -- One writer at a time per user, so revisions commit in the order they are issued
  -- and a pull using "rev > cursor" can never skip a row.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(new.user_id::text, 0));

  incoming := to_jsonb(new);
  merged := case when tg_op = 'UPDATE' then to_jsonb(old) else incoming end;

  foreach arg in array tg_argv loop
    grp := split_part(arg, '=', 1);
    new_ms := least(coalesce((new.stamps ->> grp)::bigint, 0), max_ms);

    if tg_op = 'UPDATE' then
      old_ms := coalesce((old.stamps ->> grp)::bigint, 0);
      if new_ms >= old_ms then
        foreach col in array string_to_array(split_part(arg, '=', 2), ',') loop
          merged := jsonb_set(merged, array[col], coalesce(incoming -> col, 'null'::jsonb));
        end loop;
      end if;
      new_ms := greatest(new_ms, old_ms);
    end if;

    stamps := stamps || jsonb_build_object(grp, new_ms);
  end loop;

  merged := merged || jsonb_build_object(
    'stamps', stamps,
    'updated_at', clock_timestamp(),
    'rev', nextval('stillroom_private.rev_seq')
  );

  new := jsonb_populate_record(new, merged);
  return new;
end;
$$;

create trigger merge_tasks before insert or update on public.tasks
  for each row execute function stillroom_private.merge_row(
    'title=title', 'description=description', 'priority=priority',
    'schedule=start_date,end_date,start_time,end_time,deadline_date,deadline_time',
    'progress=completed_at,completed_on,set_aside', 'deleted=deleted_at');

create trigger merge_subtasks before insert or update on public.subtasks
  for each row execute function stillroom_private.merge_row(
    'title=title', 'done=done', 'position=position', 'deleted=deleted_at');

create trigger merge_sticky_notes before insert or update on public.sticky_notes
  for each row execute function stillroom_private.merge_row(
    'body=body', 'color=color', 'place=side,x,y', 'deleted=deleted_at');

create trigger merge_focus_sessions before insert or update on public.focus_sessions
  for each row execute function stillroom_private.merge_row('deleted=deleted_at');

create trigger merge_task_events before insert or update on public.task_events
  for each row execute function stillroom_private.merge_row('deleted=deleted_at');

create trigger merge_preferences before insert or update on public.preferences
  for each row execute function stillroom_private.merge_row(
    'display_name=display_name', 'theme=theme',
    'timer=focus_minutes,short_break_minutes,long_break_minutes,long_break_every',
    'auto_start_breaks=auto_start_breaks', 'chime=chime', 'ambience=ambience');

-- ---------------------------------------------------------------------------
-- Indexes, row level security, grants, realtime
-- ---------------------------------------------------------------------------
create index subtasks_task_idx on public.subtasks (user_id, task_id);

do $$
declare
  t text;
begin
  foreach t in array array['tasks', 'subtasks', 'sticky_notes', 'focus_sessions', 'task_events', 'preferences'] loop
    execute format('create index %I on public.%I (user_id, rev)', t || '_rev_idx', t);
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);

    execute format('create policy "read own" on public.%I for select to authenticated using (user_id = (select auth.uid()))', t);
    execute format('create policy "add own" on public.%I for insert to authenticated with check (user_id = (select auth.uid()))', t);
    execute format('create policy "change own" on public.%I for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', t);

    -- No delete policy: the app deletes with tombstones so other devices find out.
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select, insert, update on public.%I to authenticated', t);

    execute format('alter publication supabase_realtime add table public.%I', t);
  end loop;
end;
$$;
