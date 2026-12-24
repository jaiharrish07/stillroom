# Stillroom

A quiet study room for your tasks, notes and focus. It works offline, syncs between your laptop and phone,
and installs like an app.

- **Desk**: a To Do notepad, a Pending folder and a Completed tray, with sticky notes around the edges
- **Week**: Monday to Sunday lists with progress; swipe between days on a phone
- **Calendar**: a month of tasks, with multi-day tasks drawn as one bar
- **Focus**: one task, a candle, a Pomodoro timer
- **History**: statistics, a heatmap, a searchable archive, pending and focus logs

How it works inside: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md). How it looks: [docs/DESIGN.md](docs/DESIGN.md).

## Try it without an account

Needs Node.js 22.18 or newer.

```powershell
npm install
npm run dev:local
```

Open <http://localhost:3000> and create any account. The database is temporary and disappears when you stop the command.
To fill it with sample data, run `node tests/support/seed.ts <email> <password>` in a second terminal.

## Set up the real thing

### 1. Database (Supabase, free tier)

1. Create a project at [supabase.com](https://supabase.com/dashboard).
2. Open **SQL Editor**, paste all of [`supabase/migrations/20261224000000_stillroom.sql`](supabase/migrations/20261224000000_stillroom.sql) and run it once.
3. In **Authentication > Sign In / Providers > Email**, set the minimum password length to 8.

### 2. Keys

Copy `.env.example` to `.env.local` and fill in the two values from **Project Settings > API Keys**:

| Variable | Value |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | `https://<project>.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | the key starting with `sb_publishable_` |

Both are meant to be public: row level security is what protects your data. **Never** put a `sb_secret_` or
`service_role` key in this project. `.env.local` is ignored by git.

```powershell
npm run dev
```

### 3. Deploy (Vercel, free tier)

Once the repository is connected to Vercel (**Settings > Git**), every push to `main` publishes the site, and other branches get a
preview that uses the same database. Run the tests before pushing. To set up a new site:

Your phone needs an `https://` address, because installing and offline use don't work over plain `http://`.

1. From this folder, run `npx vercel` and accept the defaults. (Or push to GitHub and import the repository at [vercel.com/new](https://vercel.com/new).)
2. In the Vercel project, open **Settings > Environment Variables** and add the two variables above.
3. Run `npx vercel --prod`. The variables are built into the app, so redeploy after changing them.
4. In Supabase, open **Authentication > URL Configuration**. Set **Site URL** to your Vercel address and add
   `http://localhost:3000` to **Redirect URLs**. Without this, confirmation and password-reset emails lead to the wrong place.

### 4. Your devices

1. Open the Vercel address on your laptop, create your account and confirm the email.
2. Open the same address on your phone and sign in.
3. Install it: on iPhone, **Share > Add to Home Screen**; on Android or a laptop, **Install** in the browser menu or in Stillroom's Settings.
4. Optional: once your account exists, turn off **Allow new users to sign up** in Supabase to keep the room to yourself.

## Good to know

- **Free Supabase projects pause after about a week without use.** Daily use keeps it awake. If it does pause, press *Restore* in the
  dashboard. Your devices keep working offline meanwhile.
- **Backups**: Settings > Download backup saves everything as JSON. The free tier has no automatic backups, so do this now and then.
- **Overdue counts from the end date**, when you planned to finish. A deadline is optional, separate, and flagged on its own.
- **Signing out** removes the local copy from that device and warns you if anything hasn't been uploaded.
- **The running timer stays on the device that started it.** Finished sessions sync.
- Break reminders appear as notifications if you allow them. Phones may delay them while the app is in the background.

## Development

| Command | What it does |
|---|---|
| `npm run dev:local` | App with a temporary database |
| `npm test` | Unit tests, plus the real migration, access policies and merge trigger on embedded Postgres |
| `npm run test:e2e` | Production build in Chrome: two devices, offline, midnight carryover, drag and drop, touch |
| `npm run lint`, `npm run typecheck` | Static checks |

To change the schema, add a new file to `supabase/migrations`; don't edit one that has already been run.
If a new column should sync, add it to `FIELD_GROUPS` in `src/lib/sync/merge.ts` **and** to that table's trigger. The integration tests compare the two.
