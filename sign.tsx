import { gsap } from "gsap";
import React from "react";
import { AuthError, signIn, signUp, waiting, type Account } from "./auth";
import { groups, names, roles, teachers } from "./demo";
import { translate, translateName } from "./lang";
import { lively } from "./transitions";

type Props = {
  mode: "signin" | "signup";
  lang: number;
  done: (account: Account) => void;
  demo: (role: number) => void;
};
/** Signing in and creating an account share one card. */
export function Sign({ mode, lang, done, demo }: Props) {
  const t = translate(lang),
    tn = translateName(lang);
  const fresh = mode === "signup";
  const card = React.useRef<HTMLDivElement>(null);
  const [role, setRole] = React.useState<0 | 1>(0);
  const [shown, show] = React.useState(false);
  const [busy, work] = React.useState(false);
  const [problem, tell] = React.useState("");
  React.useLayoutEffect(() => {
    tell("");
    card.current?.querySelector("input")?.focus({ preventScroll: true });
    if (!lively()) return;
    const move = gsap.from(card.current, {
      y: 80,
      opacity: 0,
      duration: 0.5,
      ease: "power3.out",
      clearProps: "transform,opacity",
    });
    return () => void move.progress(1).kill();
  }, [mode]);
  async function submit(ev: React.FormEvent<HTMLFormElement>) {
    ev.preventDefault();
    if (busy) return;
    const v = Object.fromEntries(new FormData(ev.currentTarget)) as Record<
      string,
      string
    >;
    work(true);
    tell("");
    try {
      const account = fresh
        ? await signUp(
            {
              name: v.name,
              email: v.email,
              password: v.password,
              role,
              group: v.group || "M2/A/1",
              teacher: v.teacher ?? teachers[0],
            },
            !!v.stay,
          )
        : await signIn(v.email, v.password, !!v.stay);
      done(account);
    } catch (error) {
      tell(error instanceof AuthError ? error.message : "Server error");
    } finally {
      work(false);
    }
  }
  return (
    <div className="entryCard" ref={card}>
      <h1>{t(fresh ? "Create an account" : "Sign in")}</h1>
      <p>
        {t(fresh ? "Already have an account?" : "No account yet?")}{" "}
        <a href={fresh ? "#signin" : "#signup"}>
          {t(fresh ? "Sign in" : "Create an account")}
        </a>
      </p>
      {!fresh && waiting() && <p className="moving">{t("Move hint")}</p>}
      <form onSubmit={submit}>
        {fresh && (
          <label>
            {t("Full name")}
            <input
              name="name"
              autoComplete="name"
              pattern=".*\S.*"
              maxLength={80}
              required
            />
          </label>
        )}
        <label>
          {t("E-mail")}
          <input
            name="email"
            type="email"
            autoComplete={fresh ? "email" : "username"}
            aria-invalid={!!problem || undefined}
            required
          />
        </label>
        {fresh && (
          <>
            <fieldset>
              <legend>{t("I am a")}</legend>
              {([0, 1] as const).map((r) => (
                <label key={r}>
                  <input
                    type="radio"
                    name="role"
                    checked={role === r}
                    onChange={() => setRole(r)}
                  />
                  {t(roles[r])}
                </label>
              ))}
            </fieldset>
            {role ? (
              <label key="teacher">
                {t("Lecturer in the timetable")}
                <select name="teacher">
                  {teachers.map((x) => (
                    <option key={x} value={x}>
                      {tn(x)}
                    </option>
                  ))}
                  <option value="">{t("I do not teach")}</option>
                </select>
              </label>
            ) : (
              <label key="group">
                {t("Group")}
                <select name="group" defaultValue="M2/A/1">
                  {groups.map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              </label>
            )}
          </>
        )}
        <div className="secret">
          <label htmlFor="secret">{t("Password")}</label>
          <button
            type="button"
            aria-pressed={shown}
            aria-controls="secret"
            onClick={() => show(!shown)}
          >
            {t(shown ? "Hide password" : "Show password")}
          </button>
          <input
            id="secret"
            name="password"
            type={shown ? "text" : "password"}
            autoComplete={fresh ? "new-password" : "current-password"}
            minLength={fresh ? 8 : undefined}
            aria-describedby={fresh ? "secretHint" : undefined}
            required
          />
          {fresh && <small id="secretHint">{t("Password hint")}</small>}
        </div>
        <label className="stay">
          <input name="stay" type="checkbox" value="yes" />
          {t("Stay signed in")}
        </label>
        <p role="alert" className={problem ? "problem" : ""}>
          {problem && t(problem)}
        </p>
        <button className="enter" disabled={busy}>
          {t(busy ? "One moment" : fresh ? "Create an account" : "Sign in")}
        </button>
      </form>
      <small>{t("Account hint")}</small>
      <div className="try">
        <span>{t("Or look around first")}</span>
        {roles.map((r, i) => (
          <button
            key={r}
            type="button"
            title={names[i]}
            onClick={() => demo(i)}
          >
            {t(r)}
          </button>
        ))}
      </div>
    </div>
  );
}
