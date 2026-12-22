// A small stand-in for the account server, so tests need no network. It keeps
// to the answers of Supabase Auth and to the rules in supabase/migrations.
import { randomUUID } from "node:crypto";
export function accountServer() {
  const users = new Map();
  const tokens = new Map();
  const state = { users, offline: false };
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
  async function answer(route) {
    if (state.offline) return route.abort("internetdisconnected");
    const request = route.request(),
      url = new URL(request.url()),
      method = request.method(),
      body = request.postData() ? request.postDataJSON() : {};
    const reply = (status, json) =>
      route.fulfill({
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
      });
    const wrong = (status, code) => reply(status, { code, message: code });
    if (method === "OPTIONS") return reply(204);
    const id = tokens.get(request.headers().authorization?.slice(7));
    const me = users.get(id);
    switch (method + " " + url.pathname) {
      case "POST /auth/v1/signup": {
        if (find(body.email)) return wrong(422, "user_already_exists");
        const { name, role, group, teacher } = body.data;
        const id = randomUUID();
        users.set(id, {
          email: body.email,
          password: body.password,
          profile: { id, name, role, group, teacher, photo: null },
        });
        return reply(200, token(id));
      }
      case "POST /auth/v1/token": {
        const found = find(body.email);
        return found?.password === body.password
          ? reply(200, token(found.profile.id))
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
      case "GET /rest/v1/profiles":
        return reply(200, me ? [me.profile] : []);
      case "PATCH /rest/v1/profiles":
        if (!me || "role" in body) return wrong(403, "42501");
        Object.assign(me.profile, body);
        return reply(200, [me.profile]);
      case "POST /rest/v1/rpc/delete_own_account":
        users.delete(id);
        return reply(204);
    }
    return wrong(404, "unknown " + method + " " + url.pathname);
  }
  state.serve = (context) => context.route("**://*.supabase.co/**", answer);
  return state;
}
