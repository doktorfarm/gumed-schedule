/* Accounts live in Supabase, so they work on every device. The key below is
   public by design: row-level security lets a person reach only their own
   profile, and the shared timetable (cloud.ts) changes only through functions
   that check who is asking (supabase/migrations). */
import { AuthClient, isAuthRetryableFetchError } from "@supabase/auth-js";

const server = "https://wjvopvryjdkxgvmpujig.supabase.co",
  apikey = "sb_publishable_35eusZ3uS3ycL9SQ8x8wJA_15XfkojE";

export interface Account {
  id: string;
  name: string;
  email: string;
  /** 2 is set by hand in the database; nobody can choose it. */
  role: 0 | 1 | 2;
  /** Gave the staff code, so may change classes. */
  verified?: boolean;
  /** Gave the planner code, so arranges and publishes the whole timetable. */
  planner?: boolean;
  group: string;
  teacher: string;
  photo?: string;
}
export type NewAccount = Pick<
  Account,
  "name" | "email" | "role" | "group" | "teacher"
> & { password: string };
/** The message is a text key that the form shows. */
export class AuthError extends Error {}

/* The session and a copy of the profile live in the tab, or in the browser when
   the person chose to stay signed in. The copy opens the app without waiting. */
const session = "gumed-session",
  profile = "gumed-profile";
/** Where this page load signed in; otherwise the session stays where it is. */
let chosen: Storage | undefined;
const box = {
  getItem: (key: string) =>
    sessionStorage.getItem(key) ?? localStorage.getItem(key),
  setItem(key: string, value: string) {
    const place =
      chosen ||
      (sessionStorage.getItem(session) === null &&
      localStorage.getItem(session) !== null
        ? localStorage
        : sessionStorage);
    place.setItem(key, value);
    if (chosen === localStorage) sessionStorage.removeItem(key);
  },
  removeItem(key: string) {
    sessionStorage.removeItem(key);
    localStorage.removeItem(key);
  },
};
const forget = () => [session, profile].forEach(box.removeItem);
const auth = new AuthClient({
  url: server + "/auth/v1",
  headers: { apikey },
  storageKey: session,
  storage: box,
  autoRefreshToken: false,
  detectSessionInUrl: false,
});

const answers: Record<string, string> = {
  user_already_exists: "Email taken",
  email_exists: "Email taken",
  invalid_credentials: "Wrong sign in",
  email_not_confirmed: "Confirm first",
  email_address_invalid: "Email invalid",
  validation_failed: "Email invalid",
  email_address_not_authorized: "Mail unavailable",
  over_email_send_rate_limit: "Mail unavailable",
  over_request_rate_limit: "Too many attempts",
  weak_password: "Password hint",
  same_password: "Same password",
};
function explain(error: unknown) {
  if (error instanceof AuthError) return error;
  if (isAuthRetryableFetchError(error) || error instanceof TypeError)
    return new AuthError("No connection");
  const code = (error as { code?: string } | null)?.code || "";
  return new AuthError(answers[code] || "Server error");
}
/** Unpacks an answer, or throws what the form can show. */
async function ask<T extends { data: unknown; error: unknown }>(
  work: Promise<T>,
): Promise<T["data"]> {
  const { data, error } = await work.catch((error) => {
    throw explain(error);
  });
  if (error) throw explain(error);
  return data;
}

type Row = Omit<Account, "email" | "photo"> & { photo: string | null };
export async function rest(path: string, method = "GET", body?: object) {
  const { session } = await ask(auth.getSession());
  if (!session) throw new AuthError("Session ended");
  const answer = await fetch(server + "/rest/v1/" + path, {
    method,
    headers: {
      apikey,
      Authorization: "Bearer " + session.access_token,
      "Content-Type": "application/json",
      Prefer: "return=representation",
    },
    body: body && JSON.stringify(body),
  }).catch((error) => {
    throw explain(error);
  });
  if (answer.status === 401) throw new AuthError("Session ended");
  if (!answer.ok) {
    // P0001 is our own refusal, and its message is a text key.
    const refusal = await answer.json().catch(() => null);
    throw new AuthError(
      refusal?.code === "P0001" ? refusal.message : "Server error",
    );
  }
  const text = await answer.text();
  return { email: session.user.email || "", data: text && JSON.parse(text) };
}
const columns = "select=id,name,role,verified,planner,group,teacher,photo";
function keep(rows: Row[], email: string): Account {
  if (!rows[0]) throw new AuthError("Session ended");
  const account = { ...rows[0], photo: rows[0].photo || undefined, email };
  box.setItem(profile, JSON.stringify(account));
  return account;
}
async function load() {
  const { data, email } = await rest("profiles?" + columns);
  return keep(data, email);
}

/* Accounts from before the server were kept in this browser. Signing in with
   the same e-mail and password creates them on the server. */
type Old = Account & { salt: string; hash: string };
const olds = (): Old[] => {
  try {
    const list = JSON.parse(localStorage.accounts || "[]");
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
};
export const waiting = () => olds().length > 0;
const normal = (email: string) => email.trim().toLowerCase();
async function opens(old: Old, password: string) {
  const bytes = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    bytes.encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      hash: "SHA-256",
      salt: bytes.encode(old.salt),
      iterations: 600000,
    },
    key,
    256,
  );
  const hash = Array.from(new Uint8Array(bits), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
  return hash === old.hash;
}
/** Hands the picture, electives and requests of an old account to the new one. */
async function adopt(account: Account) {
  const old = olds().find((a) => a.email === normal(account.email));
  if (!old) return account;
  try {
    if (old.photo && !account.photo)
      account = await update(account.id, { photo: old.photo });
    const campus = JSON.parse(localStorage.campus || "null");
    if (campus?.people?.[old.id]) {
      campus.people[account.id] = campus.people[old.id];
      delete campus.people[old.id];
    }
    for (const job of campus?.jobs || [])
      if (job.by === old.id) job.by = account.id;
    if (campus) localStorage.campus = JSON.stringify(campus);
    const rest = olds().filter((a) => a.id !== old.id);
    if (rest.length) localStorage.accounts = JSON.stringify(rest);
    else localStorage.removeItem("accounts");
  } catch {
    // Everything old stays in place and the next sign-in tries again.
  }
  return account;
}

export async function signUp(
  { password, email, ...details }: NewAccount,
  stay: boolean,
) {
  chosen = stay ? localStorage : sessionStorage;
  const { session } = await ask(
    auth.signUp({
      email: normal(email),
      password,
      options: { data: { ...details, name: details.name.trim() } },
    }),
  );
  // Without a session the server waits for the address to be confirmed.
  if (!session) throw new AuthError("Confirm first");
  return adopt(await load());
}
export async function signIn(
  email: string,
  password: string,
  stay: boolean,
): Promise<Account> {
  chosen = stay ? localStorage : sessionStorage;
  try {
    await ask(auth.signInWithPassword({ email: normal(email), password }));
  } catch (error) {
    const old = olds().find((a) => a.email === normal(email));
    if (
      (error as Error).message === "Wrong sign in" &&
      old &&
      (await opens(old, password))
    ) {
      const { name, role, group, teacher } = old;
      return signUp({ name, role, group, teacher, email, password }, stay);
    }
    throw error;
  }
  return adopt(await load());
}
export async function changePassword(email: string, old: string, next: string) {
  try {
    await ask(auth.signInWithPassword({ email, password: old }));
  } catch (error) {
    throw (error as Error).message === "Wrong sign in"
      ? new AuthError("Wrong password")
      : error;
  }
  await ask(auth.updateUser({ password: next }));
}
export async function update(
  id: string,
  { email, ...changes }: Partial<Omit<Account, "id" | "role">>,
) {
  if (email !== undefined && normal(email) !== current()?.email) {
    const { user } = await ask(auth.updateUser({ email: normal(email) }));
    if (user?.email !== normal(email)) throw new AuthError("Confirm first");
  }
  const { data, email: now } = await rest(
    "profiles?id=eq." + id + "&" + columns,
    "PATCH",
    "photo" in changes ? { ...changes, photo: changes.photo ?? null } : changes,
  );
  return keep(data, now);
}
/** Removes the account from the server; the session ends with it. */
export async function remove() {
  await rest("rpc/delete_own_account", "POST", {});
}
/** The profile as the server has it now; null when the session has ended. */
export async function refresh(): Promise<Account | null> {
  try {
    return await load();
  } catch (error) {
    // Without a connection the copy from the last visit is good enough.
    return (error as Error).message === "Session ended" ||
      box.getItem(session) === null
      ? null
      : current();
  }
}

const isDemo = () => ["0", "1", "2"].includes(sessionStorage.demo);
export function current(): Account | null {
  if (isDemo() || box.getItem(session) === null) return null;
  try {
    return JSON.parse(box.getItem(profile) || "null");
  } catch {
    return null;
  }
}
export const signedIn = () => isDemo() || !!current();
/** Leaves the demo; the account signed in before this. */
export function openSession() {
  sessionStorage.removeItem("demo");
}
export function openDemo(role: number) {
  sessionStorage.demo = String(role);
}
export function closeSession() {
  // A demo tab must not sign out the account that stays in this browser.
  if (isDemo()) sessionStorage.removeItem("demo");
  else {
    let token: string | undefined;
    try {
      token = JSON.parse(box.getItem(session) || "null")?.access_token;
    } catch {
      // There is nothing to end on the server.
    }
    if (token)
      void fetch(server + "/auth/v1/logout?scope=local", {
        method: "POST",
        headers: { apikey, Authorization: "Bearer " + token },
        keepalive: true,
      }).catch(() => {});
    forget();
  }
  for (const key of Object.keys(sessionStorage))
    if (key.startsWith("campus-chat-")) sessionStorage.removeItem(key);
}
