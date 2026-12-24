export default function NotFound() {
  return (
    <main className="grid min-h-dvh place-items-center p-6 text-center">
      <div>
        <h1 className="text-3xl">There&rsquo;s no room here</h1>
        <p className="mt-2 text-ink-soft">That page doesn&rsquo;t exist.</p>
        {/* A full page load, so the app shell starts fresh. */}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <a href="/" className="mt-6 inline-block rounded-xl bg-plum px-5 py-2.5 font-semibold text-on-plum">Back to your desk</a>
      </div>
    </main>
  );
}
