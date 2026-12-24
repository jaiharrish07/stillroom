export function SetupNeeded() {
  return (
    <main className="grid min-h-dvh place-items-center p-5">
      <div className="sheet grain max-w-lg p-8">
        <h1 className="text-2xl font-bold">One step left</h1>
        <p className="mt-3">Stillroom needs to know where your database is. Create a file called <code>.env.local</code> next to <code>package.json</code>:</p>
        <pre className="mt-4 overflow-x-auto rounded-xl bg-paper-dim p-4 text-sm">{`NEXT_PUBLIC_SUPABASE_URL=https://<project>.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...`}</pre>
        <p className="mt-4 text-ink-soft">Then restart the app. The README explains where to find both values.</p>
      </div>
    </main>
  );
}
