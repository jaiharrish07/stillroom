# Stillroom: architecture

## The short version

Stillroom is an **offline-first single-page app**. Every screen reads from and writes to a
database on the device (IndexedDB). A sync engine copies changes to and from Supabase
Postgres in the background. The network is never in the path of a click.

```
 ┌──────────────────────── device (laptop or phone) ───────────────────────┐
 │                                                                         │
 │  Views ──reads──▶ RoomProvider ──live query──▶ IndexedDB (Dexie)         │
 │    │                                              ▲        │            │
 │    └──────writes──▶ repo.ts (validate + stamp) ───┘        │ dirty rows │
 │                                                            ▼            │
 │  Service worker (app shell cache)                    SyncEngine         │
 └────────────────────────────────────────────────────────────┼────────────┘
                                         push: upsert rows    │   pull: rev > cursor
                                         ▼                    ▼   + realtime nudge
 ┌──────────────────────────── Supabase ──────────────────────────────────┐
 │  Auth (email + password)  ·  PostgREST  ·  Realtime                     │
 │  Postgres: RLS on every table · merge trigger · per-user revision clock │
 └────────────────────────────────────────────────────────────────────────┘
```

## Stack decisions

The recommended stack is used as given: Next.js, TypeScript, Tailwind, Motion, Supabase,
IndexedDB and a PWA. Four choices inside it are worth explaining.

| Choice | Why |
|---|---|
| **All pages are static; there is no server code** | Data lives on the device and syncs directly to Supabase, so a server would only add latency and secrets. It also means any free host will do. |
| **Client-side auth, not cookie/SSR auth** | Server-rendered auth cannot work offline. Access control is enforced in Postgres by row level security, not by the web server. |
| **A hand-written service worker (about 100 lines)** | The app shell is one static page, so a PWA framework would be more code than it saves. |
| **Overdue is calculated, never stored** | See "Task lifecycle". This is what makes carryover duplicate-free. |

Runtime dependencies: `next`, `react`, `@supabase/supabase-js`, `dexie`, `motion`,
`@dnd-kit/core`, `zod`, `lucide-react`.

## Task lifecycle

A task is **one row**. It stores facts, and everything else is worked out from those facts plus today's
local date:

| Stored | Derived |
|---|---|
| `start_date`, `end_date` | which days it appears on |
| `completed_at`, `completed_on` | whether it is in **Completed** |
| `set_aside` | whether you moved it to **Pending** by hand |
| | **overdue** = not completed and `end_date < today` |
| | **days overdue** = `today − end_date` |

```
             drag / "set aside"
   ┌───────┐ ─────────────────▶ ┌─────────┐
   │ To Do │ ◀───────────────── │ Pending │
   └───────┘  pick up/reschedule└─────────┘
       │   ╲                      ▲   │
       │    ╲__ end_date passes __╱   │
       │ tick    (automatic)          │ tick
       ▼                              ▼
   ┌──────────────────────────────────────┐
   │ Completed (only ever set by you)     │── restore ──▶ To Do, or Pending if overdue
   └──────────────────────────────────────┘
```

Consequences:

- **Multi-day tasks** appear on every day of their range because each day asks "does this row cover me?".
  There are no copies, so completing it anywhere completes it everywhere.
- **Carryover** needs no scheduled job. When the local date changes, the same row starts
  answering "yes, I'm pending" and "yes, I'm on today's list". It cannot be missed because
  the laptop was asleep, and it cannot run twice.
- The original dates are never touched unless you reschedule. Rescheduling writes a
  `rescheduled` event holding the old dates.
- Dates are plain `YYYY-MM-DD` values and never UTC timestamps, so a task on the 4th stays on the 4th
  across time zones and daylight-saving changes.
- A **deadline** is separate from the end date: the end date is when you plan to finish, the deadline is when
  it is really due. Overdue counts from the end date; a passed deadline is flagged separately.
- Priority is an independent column. No status change touches it.

## Database schema

Six tables, all with primary key `(user_id, id)`, ids generated on the device:

| Table | Purpose |
|---|---|
| `tasks` | One row per task |
| `subtasks` | Steps, foreign key to `tasks` |
| `sticky_notes` | Text, colour, edge and position |
| `focus_sessions` | Pomodoro history, with a snapshot of the task title |
| `task_events` | Append-style log: created, completed, restored, rescheduled, set aside, resumed, deleted |
| `preferences` | One row per user |

Shared bookkeeping columns: `stamps` (edit time per field group), `rev` (server revision),
`deleted_at` (tombstone), `created_at`, `updated_at`.

Source of truth: [`supabase/migrations`](../supabase/migrations).

## Sync and conflict resolution

**Push.** Rows changed on the device are flagged dirty and upserted whole. Upserts are idempotent, so
a request that times out can simply be retried.

**Merge.** Conflicts are resolved per *field group*, not per row. If the laptop renames a task offline
while the phone changes its priority, both edits survive. If both change the same group, the later edit wins.
Fields that only make sense together, such as start and end date, form one group so a merge can never
produce an invalid combination.

The merge runs in a Postgres trigger (authoritative) and in `src/lib/sync/merge.ts` (same rule, so the
device can fold in remote changes while it still has unsent ones).

**Clocks.** Each stamp is `max(now, previous stamp + 1)`, so an edit made after seeing another always beats it,
even on a device with a slow clock. The server caps stamps that are far in the future.

**Pull.** Every write gets a `rev` from a sequence. The device asks for rows with `rev` above its cursor. Writes are
serialised per user with an advisory lock so revisions become visible in order and a pull cannot skip one.

**Deletes** are tombstones, so a device that was offline learns about them. Editing a task on one device never
resurrects it after deletion on another.

**Triggers for sync:** after a local change, on a realtime notification, when the tab becomes visible, when
the network returns, and once a minute.

## Security

- Row level security on every table: `user_id = (select auth.uid())` for read and write. No access for `anon`.
- `user_id` is set by the database from the session, never trusted from the client.
- Lengths, enums and date ranges are checked twice: zod on the device, `CHECK` constraints in Postgres.
- The browser only gets the project URL and the *publishable* key, which are designed to be public.
  No service-role key exists anywhere in this project.
- A Content Security Policy limits scripts to this origin and connections to your Supabase project.
- Each account has its own IndexedDB database. Signing out removes it.

## Code map

```
src/
  app/            one static page for every view, manifest, global styles
  lib/domain/     pure rules: dates, task lifecycle, stats, pomodoro, validation
  lib/db/         IndexedDB schema, all mutations (repo.ts), backup
  lib/sync/       merge rule, sync engine, Supabase adapter
  state/          React providers: auth, room (data), toasts, today's date
  components/     reusable UI, task cards and editor, notes, window scene
  features/       one folder per view
supabase/         migrations and local config
tests/            unit, integration (real Postgres) and end-to-end
```
