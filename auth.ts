/* Accounts kept in this browser. The site has no server, so this file is the
   only place to replace when a real identity service is added. */
export interface Account {
  id: string;
  name: string;
  email: string;
  role: 0 | 1;
  group: string;
  teacher: string;
  photo?: string;
  created: number;
  salt: string;
  hash: string;
}
export type NewAccount = Pick<
  Account,
  "name" | "email" | "role" | "group" | "teacher"
> & { password: string };
/** The message is a text key that the form shows. */
export class AuthError extends Error {}

const read = (): Account[] => {
  try {
    const list = JSON.parse(localStorage.accounts || "[]");
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
};
const write = (list: Account[]) => {
  try {
    localStorage.accounts = JSON.stringify(list);
  } catch {
    throw new AuthError("Storage error");
  }
};
const hex = (bytes: Uint8Array) =>
  Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
async function derive(password: string, salt: string) {
  if (!globalThis.crypto?.subtle) throw new AuthError("Secure page needed");
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      hash: "SHA-256",
      salt: encoder.encode(salt),
      iterations: 600000,
    },
    key,
    256,
  );
  return hex(new Uint8Array(bits));
}
async function secret(password: string) {
  const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
  return { salt, hash: await derive(password, salt) };
}
const normal = (email: string) => email.trim().toLowerCase();
const taken = (email: string, id?: string) =>
  read().some((a) => a.email === normal(email) && a.id !== id);

export async function signUp({ password, ...details }: NewAccount) {
  if (taken(details.email)) throw new AuthError("Email taken");
  const account: Account = {
    ...details,
    ...(await secret(password)),
    name: details.name.trim(),
    email: normal(details.email),
    id: hex(crypto.getRandomValues(new Uint8Array(8))),
    created: Date.now(),
  };
  write([...read(), account]);
  return account;
}
export async function signIn(email: string, password: string) {
  const account = read().find((a) => a.email === normal(email));
  // The same answer for both mistakes.
  const hash = await derive(password, account?.salt || "none");
  if (!account || account.hash !== hash) throw new AuthError("Wrong sign in");
  return account;
}
export async function changePassword(id: string, old: string, next: string) {
  const account = read().find((a) => a.id === id);
  if (!account || account.hash !== (await derive(old, account.salt)))
    throw new AuthError("Wrong password");
  return update(id, await secret(next));
}
export function update(id: string, changes: Partial<Account>) {
  if (changes.email !== undefined) {
    changes = { ...changes, email: normal(changes.email) };
    if (taken(changes.email!, id)) throw new AuthError("Email taken");
  }
  const list = read().map((a) => (a.id === id ? { ...a, ...changes } : a));
  write(list);
  return list.find((a) => a.id === id)!;
}
export const remove = (id: string) => write(read().filter((a) => a.id !== id));

/* A demo role lives in the tab. An account does too, unless the person chose
   to stay signed in. */
const isDemo = () => ["0", "1", "2"].includes(sessionStorage.demo);
export function current(): Account | null {
  if (isDemo()) return null;
  const id = sessionStorage.account || localStorage.account;
  return (id && read().find((a) => a.id === id)) || null;
}
export const signedIn = () => isDemo() || !!current();
export function openSession(account: Account, stay: boolean) {
  sessionStorage.removeItem("demo");
  sessionStorage.account = account.id;
  if (stay) localStorage.account = account.id;
  else localStorage.removeItem("account");
}
export function openDemo(role: number) {
  sessionStorage.demo = String(role);
}
export function closeSession() {
  localStorage.removeItem("account");
  sessionStorage.removeItem("demo");
  sessionStorage.removeItem("account");
  for (const key of Object.keys(sessionStorage))
    if (key.startsWith("campus-chat-")) sessionStorage.removeItem(key);
}
