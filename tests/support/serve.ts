/** `npm run dev:local`: the app with a throwaway database, no Supabase account needed. */
import { spawn } from "node:child_process";
import { startGateway } from "./gateway.ts";

const { url } = await startGateway(54321);
console.log(`Local database at ${url}. Everything in it is lost when this stops.`);
const next = spawn("npx next dev", {
  shell: true, stdio: "inherit",
  env: { ...process.env, NEXT_PUBLIC_SUPABASE_URL: url, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "local" },
});
next.on("exit", (code) => process.exit(code ?? 0));
