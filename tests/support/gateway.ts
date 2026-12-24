/**
 * A stand-in for Supabase's HTTP API, for tests only. It speaks just enough of GoTrue and
 * PostgREST for the real supabase-js client, in front of a real Postgres running the real
 * migrations and policies. Realtime is not provided; the app falls back to polling.
 */
import { createHash, randomUUID } from "node:crypto";
import { createServer, type IncomingMessage, type Server } from "node:http";
import type { PGlite } from "@electric-sql/pglite";
import { asUser, createDatabase } from "./database.ts";

const TABLES = new Set(["tasks", "subtasks", "sticky_notes", "focus_sessions", "task_events", "preferences"]);
const hash = (text: string) => createHash("sha256").update(text).digest("hex");

class HttpError extends Error {
  readonly status: number;
  readonly body: unknown;
  constructor(status: number, body: unknown) {
    super();
    this.status = status;
    this.body = body;
  }
}

interface User { id: string; email: string }

export async function startGateway(port: number): Promise<{ server: Server; db: PGlite; url: string }> {
  const db = await createDatabase();
  const refreshTokens = new Map<string, User>();

  const session = (user: User) => {
    const part = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
    const expires_in = 3600;
    const exp = Math.floor(Date.now() / 1000) + expires_in;
    const refresh_token = randomUUID();
    refreshTokens.set(refresh_token, user);
    return {
      access_token: `${part({ alg: "none", typ: "JWT" })}.${part({ sub: user.id, email: user.email, exp, role: "authenticated" })}.test`,
      token_type: "bearer", expires_in, expires_at: exp, refresh_token,
      user: { ...user, aud: "authenticated", role: "authenticated", app_metadata: {}, user_metadata: {}, identities: [], created_at: new Date().toISOString() },
    };
  };

  const callerOf = (req: IncomingMessage): User | null => {
    const payload = req.headers.authorization?.split(".")[1];
    if (!payload) return null;
    const { sub, email } = JSON.parse(Buffer.from(payload, "base64url").toString());
    return sub ? { id: sub, email } : null;
  };

  async function auth(path: string, url: URL, body: Record<string, string>, req: IncomingMessage): Promise<unknown> {
    if (path === "signup") {
      const rows = (await db.query<User>(
        "insert into auth.users (email, password_hash) values ($1, $2) on conflict do nothing returning id, email",
        [body.email, hash(body.password)])).rows;
      if (!rows[0]) throw new HttpError(422, { code: "user_already_exists", message: "User already registered" });
      return session(rows[0]);
    }
    if (path === "token" && url.searchParams.get("grant_type") === "password") {
      const rows = (await db.query<User>("select id, email from auth.users where email = $1 and password_hash = $2", [body.email, hash(body.password)])).rows;
      if (!rows[0]) throw new HttpError(400, { code: "invalid_credentials", message: "Invalid login credentials" });
      return session(rows[0]);
    }
    if (path === "token") {
      const user = refreshTokens.get(body.refresh_token);
      if (!user) throw new HttpError(400, { code: "refresh_token_not_found", message: "Invalid Refresh Token" });
      refreshTokens.delete(body.refresh_token);
      return session(user);
    }
    if (path === "user") return session(callerOf(req)!).user;
    if (path === "logout") return null;
    throw new HttpError(404, { message: "Not found" });
  }

  async function rest(table: string, url: URL, body: unknown, req: IncomingMessage): Promise<unknown> {
    if (!TABLES.has(table)) throw new HttpError(404, { code: "42P01", message: "Unknown table" });
    const userId = callerOf(req)?.id ?? null;
    try {
      if (req.method === "GET") {
        const cursor = Number(url.searchParams.get("rev")?.replace("gt.", "") ?? 0);
        const limit = Number(url.searchParams.get("limit") ?? 1000);
        const rows = await asUser<{ row: unknown }>(db, userId,
          `select to_jsonb(t) as row from public.${table} t where rev > $1 order by rev limit $2`, [cursor, limit]);
        return rows.map((r) => r.row);
      }
      const rows = body as Record<string, unknown>[];
      const columns = [...new Set(rows.flatMap(Object.keys))].filter((c) => /^[a-z_]+$/.test(c));
      const updates = columns.map((c) => `${c} = excluded.${c}`).join(", ");
      const result = await asUser<{ row: unknown }>(db, userId,
        `insert into public.${table} as t (${columns.join(", ")})
         select ${columns.join(", ")} from jsonb_populate_recordset(null::public.${table}, $1::jsonb)
         on conflict (user_id, id) do update set ${updates} returning to_jsonb(t) as row`, [JSON.stringify(rows)]);
      return result.map((r) => r.row);
    } catch (error) {
      const { code, message } = error as { code?: string; message: string };
      throw new HttpError(code === "42501" ? 403 : 400, { code, message });
    }
  }

  const server = createServer(async (req, res) => {
    const headers = {
      "access-control-allow-origin": "*", "access-control-allow-headers": "*",
      "access-control-allow-methods": "*", "content-type": "application/json",
      // Real Supabase sends these; without them auth-js ignores error codes.
      "x-supabase-api-version": "2024-01-01", "access-control-expose-headers": "x-supabase-api-version",
    };
    if (req.method === "OPTIONS") return void res.writeHead(204, { ...headers, "access-control-allow-headers": req.headers["access-control-request-headers"] ?? "*" }).end();
    try {
      const url = new URL(req.url!, "http://localhost");
      const chunks: Buffer[] = [];
      for await (const chunk of req) chunks.push(chunk as Buffer);
      const body = chunks.length ? JSON.parse(Buffer.concat(chunks).toString()) : {};
      const [, api, , name] = url.pathname.split("/");
      if (api !== "auth" && api !== "rest") throw new HttpError(404, { message: "Not found" });
      const result = api === "auth" ? await auth(name, url, body, req) : await rest(name, url, body, req);
      res.writeHead(200, headers).end(JSON.stringify(result));
    } catch (error) {
      const known = error instanceof HttpError;
      if (!known) console.error(error);
      res.writeHead(known ? error.status : 500, headers).end(JSON.stringify(known ? error.body : { message: "Gateway error" }));
    }
  });
  await new Promise<void>((resolve) => server.listen(port, "127.0.0.1", resolve));
  const address = server.address() as { port: number };
  return { server, db, url: `http://127.0.0.1:${address.port}` };
}
