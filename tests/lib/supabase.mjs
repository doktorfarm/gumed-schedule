// A small stand-in for the server, so tests need no network. It answers like
// Supabase Auth and runs the real supabase/migrations in a Postgres in memory.
import { randomUUID } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";

const folder = new URL("../../supabase/migrations/", import.meta.url);
export const staffCode = "TEST-CODE",
  plannerCode = "TEST-PLANNER";
const columns = `id, name, role, verified, planner, "group", teacher, photo`;

async function database(now, lessons) {
  const db = new PGlite();
  await db.exec(`
    create role anon;
    create role authenticated;
    create schema auth;
    create table auth.users (
      id uuid primary key, email text, raw_user_meta_data jsonb
    );
    create function auth.uid() returns uuid language sql stable as
      $$ select nullif(current_setting('test.user', true), '')::uuid $$;
    grant usage on schema auth to anon, authenticated;`);
  // The tests stop the clock of the page, so the server follows it.
  const clock =
    "coalesce(nullif(current_setting('test.now', true), '')::timestamptz, pg_catalog.now())";
  for (const file of readdirSync(folder).sort())
    await db.exec(
      readFileSync(new URL(file, folder), "utf8").replaceAll("now()", clock),
    );
  await db.query("select set_config('test.now', $1, false)", [now]);
  await db.query(
    `insert into private.staff_code values
       ('staff', sha256(convert_to($1, 'UTF8'))),
       ('planner', sha256(convert_to($2, 'UTF8')))`,
    [staffCode, plannerCode],
  );
  await db.query(
    `insert into public.lessons
     select (x ->> 'id')::bigint, x from jsonb_array_elements($1::jsonb) x`,
    [JSON.stringify(lessons)],
  );
  return db;
}

export function accountServer({ now = "", lessons = [] } = {}) {
  const users = new Map();
  const tokens = new Map();
  let ready;
  const open = () => (ready ??= database(now, lessons));
  /** Runs a query with the rights of the signed-in person. */
  const as = async (id, sql, values = []) =>
    (await open()).transaction(async (tx) => {
      await tx.query("select set_config('test.user', $1, true)", [id || ""]);
      await tx.exec("set local role " + (id ? "authenticated" : "anon"));
      return (await tx.query(sql, values)).rows;
    });
  const state = { users, offline: false, open, as };
  const token = (id) => {
    const part = (x) => Buffer.from(JSON.stringify(x)).toString("base64url");
    // The test clock is frozen, so the session lasts long.
    const exp = Math.floor(Date.UTC(2030, 0) / 1000);
    const access =
      part({ alg: "HS256", typ: "JWT" }) +
      "." +
      part({ sub: id, exp, jti: randomUUID() }) +
      ".c2ln";
    tokens.set(access, id);
    return {
      access_token: access,
      refresh_token: randomUUID(),
      token_type: "bearer",
      expires_in: 3600,
      expires_at: exp,
      user: user(id),
    };
  };
  const user = (id) => ({
    id,
    aud: "authenticated",
    email: users.get(id).email,
    user_metadata: {},
    app_metadata: {},
    created_at: "2026-12-21T07:15:00Z",
  });
  const find = (email) => [...users.values()].find((u) => u.email === email);
  /** The part of PostgREST that the app uses. */
  async function data(method, path, id, body) {
    const keys = Object.keys(body),
      values = Object.values(body);
    if (path === "profiles" && method === "GET")
      return as(id, `select ${columns} from public.profiles`);
    if (path === "profiles" && method === "PATCH")
      return as(
        id,
        `update public.profiles
         set ${keys.map((k, i) => `"${k}" = $${i + 1}`)}
         where id = $${keys.length + 1} returning ${columns}`,
        [...values, id],
      );
    const name = path.match(/^rpc\/(\w+)$/)[1];
    const [row] = await as(
      id,
      `select public.${name}(${keys.map((k, i) => `${k} => $${i + 1}`)}) as answer`,
      values.map((x) =>
        x && typeof x === "object" && name !== "merge_drafts"
          ? JSON.stringify(x)
          : x,
      ),
    );
    if (name === "delete_own_account") users.delete(id);
    return row.answer === "" ? null : row.answer;
  }
  async function answer(route) {
    if (state.offline) return route.abort("internetdisconnected");
    const request = route.request(),
      url = new URL(request.url()),
      method = request.method(),
      body = request.postData() ? request.postDataJSON() : {};
    const reply = (status, json) =>
      route
        .fulfill({
          status,
          headers: {
            "access-control-allow-origin": "*",
            "access-control-allow-headers": "*",
            "access-control-allow-methods": "*",
            "access-control-expose-headers": "*",
            "x-supabase-api-version": "2024-01-01",
          },
          contentType: "application/json",
          body: json === undefined ? "" : JSON.stringify(json),
        })
        // The page may have closed before the answer.
        .catch(() => {});
    const wrong = (status, code) => reply(status, { code, message: code });
    if (method === "OPTIONS") return reply(204);
    const id = tokens.get(request.headers().authorization?.slice(7));
    const me = users.get(id);
    if (url.pathname.startsWith("/rest/v1/")) {
      if (!me) return wrong(401, "PGRST301");
      try {
        return reply(200, await data(method, url.pathname.slice(9), id, body));
      } catch (error) {
        return reply(error.code === "42501" ? 403 : 400, {
          code: error.code,
          message: error.message,
        });
      }
    }
    switch (method + " " + url.pathname) {
      case "POST /auth/v1/signup": {
        if (find(body.email)) return wrong(422, "user_already_exists");
        const id = randomUUID();
        await (
          await open()
        ).query("insert into auth.users values ($1, $2, $3)", [
          id,
          body.email,
          JSON.stringify(body.data),
        ]);
        users.set(id, { id, email: body.email, password: body.password });
        return reply(200, token(id));
      }
      case "POST /auth/v1/token": {
        const found = find(body.email);
        return found?.password === body.password
          ? reply(200, token(found.id))
          : wrong(400, "invalid_credentials");
      }
      case "POST /auth/v1/logout":
        tokens.delete(request.headers().authorization?.slice(7));
        return reply(204);
      case "PUT /auth/v1/user":
        if (!me) return wrong(401, "bad_jwt");
        if (body.email && find(body.email)) return wrong(422, "email_exists");
        Object.assign(me, body);
        return reply(200, user(id));
    }
    return wrong(404, "unknown " + method + " " + url.pathname);
  }
  state.serve = (context) => context.route("**://*.supabase.co/**", answer);
  return state;
}
