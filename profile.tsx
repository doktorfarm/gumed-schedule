import React, { useState, type ReactNode } from "react";
import {
  AuthError,
  changePassword,
  remove,
  update,
  type Account,
} from "./auth";
import { add, dt, monday, range } from "./demo";
import type { Lesson } from "./domain";
import { minutes, Plate, type Look } from "./timetable";
import type { Translate } from "./ui";

export function Avatar({ name, photo }: { name: string; photo?: string }) {
  return (
    <b className="avatar">
      {photo ? (
        <img src={photo} alt="" />
      ) : (
        name
          .split(/\s+/)
          .filter(Boolean)
          .slice(0, 2)
          .map((n) => n[0].toUpperCase())
          .join("")
      )}
    </b>
  );
}

const length = (e: Lesson) => (minutes(e.end) - minutes(e.start)) / 60;
const sum = (list: Lesson[]) => list.reduce((all, e) => all + length(e), 0);

type OverviewProps = {
  /** Classes of this person that are not cancelled. */
  items: Lesson[];
  /** An administrator sees the whole campus instead of one plan. */
  campus: boolean;
  now: string;
  term: string;
  termOf: (date: string) => string;
  figures: { action: string; label: string; value: number }[];
  t: Translate;
  tn: Translate;
  locale: string;
  look: (e: Lesson) => Look;
  open: (action: string) => void;
  children: ReactNode;
};
/** The person's plan in numbers: this week, each subject, each building. */
export function Overview({
  items,
  campus,
  now,
  term,
  termOf,
  figures,
  t,
  tn,
  locale,
  look,
  open,
  children,
}: OverviewProps) {
  const today = now.slice(0, 10);
  const timed = items.filter((e) => !e.async);
  const past = (e: Lesson) => e.date + "T" + e.end <= now;
  const h = (n: number) =>
    n.toLocaleString(locale, { maximumFractionDigits: 1 }) + " h";
  const days = range(7).map((i) => {
    const date = add(monday(today), i);
    const list = timed.filter((e) => e.date === date);
    return { date, all: sum(list), done: sum(list.filter(past)) };
  });
  const week = days.reduce((n, d) => n + d.all, 0);
  const most = Math.max(...days.map((d) => d.all), 1);
  const semester = timed.filter((e) => termOf(e.date) === termOf(today));
  const group = (key: (e: Lesson) => string) =>
    [...new Set(semester.map(key))]
      .map((name) => {
        const list = semester.filter((e) => key(e) === name);
        return { name, list, all: sum(list), done: sum(list.filter(past)) };
      })
      .sort((a, b) => b.all - a.all);
  const [every, showEvery] = useState(false);
  const subjects = group((e) => e.name);
  const buildings = group((e) => e.place);
  const day = (date: string, options: Intl.DateTimeFormatOptions) =>
    dt(date).toLocaleDateString(locale, options);
  return (
    <>
      <div className="counts">
        {figures.map(({ action, label, value }) => (
          <button
            type="button"
            key={label}
            className={value ? "count busy" : "count"}
            onClick={() => open(action)}
          >
            <b>{value}</b>
            <span>{t(label)}</span>
          </button>
        ))}
      </div>
      <div className="desk">
        <div>
          <article className="panel">
            <div className="between">
              <h2>{t(campus ? "Campus this week" : "Your week")}</h2>
              <p className="weekSum">
                <b>{h(days.reduce((n, d) => n + d.done, 0))}</b> {t("of")}{" "}
                {h(week)} {t("behind you")}
              </p>
            </div>
            <div className="load">
              {days.map((d) => (
                <button
                  type="button"
                  key={d.date}
                  className={d.date === today ? "today" : ""}
                  onClick={() => open("openDay:" + d.date)}
                >
                  <span>{d.all ? h(d.all) : ""}</span>
                  <i style={{ height: `calc(var(--full) * ${d.all / most})` }}>
                    <i
                      style={{
                        height: (d.all ? (d.done / d.all) * 100 : 0) + "%",
                      }}
                    />
                  </i>
                  <b>{day(d.date, { weekday: "short" })}</b>
                  <span className="sr">
                    {day(d.date, { day: "numeric", month: "long" })}
                  </span>
                </button>
              ))}
            </div>
          </article>
          <article className="panel">
            <h2>{t("Subjects")}</h2>
            <p>{term}</p>
            {!subjects.length && (
              <p className="empty">{t("No classes this semester")}</p>
            )}
            <ul className="progress">
              {subjects.slice(0, every ? undefined : 6).map((s) => {
                const next = s.list
                  .filter((e) => e.date + "T" + e.start > now)
                  .sort((a, b) =>
                    (a.date + a.start).localeCompare(b.date + b.start),
                  )[0];
                return (
                  <li key={s.name}>
                    <strong>{tn(s.name)}</strong>
                    <span>
                      {h(s.done)} / {h(s.all)}
                    </span>
                    <i>
                      <i style={{ width: (s.done / s.all) * 100 + "%" }} />
                    </i>
                    {next ? (
                      <button
                        type="button"
                        className="link"
                        onClick={() => open("event:" + next.id)}
                      >
                        {t("Up next")}:{" "}
                        {day(next.date, {
                          weekday: "short",
                          day: "numeric",
                          month: "short",
                        })}
                        , {next.start}
                      </button>
                    ) : (
                      <small>{t("All classes behind you")}</small>
                    )}
                  </li>
                );
              })}
            </ul>
            {subjects.length > 6 && (
              <button
                type="button"
                className="outline"
                onClick={() => showEvery(!every)}
              >
                {t(every ? "Show fewer" : "Show all")}
              </button>
            )}
          </article>
        </div>
        <div>
          <article className="panel">
            <h2>{t(campus ? "Building use" : "Your buildings")}</h2>
            <p>{t("Hours this semester")}</p>
            <ul className="places">
              {buildings.map((b) => {
                const l = look(b.list[0]);
                return (
                  <li key={b.name} className={l.tone}>
                    <Plate look={l} />
                    <span>
                      <strong>{l.place}</strong>
                      <i
                        style={{
                          width: (b.all / buildings[0].all) * 100 + "%",
                        }}
                      />
                    </span>
                    <b>{h(b.all)}</b>
                  </li>
                );
              })}
            </ul>
          </article>
          {children}
        </div>
      </div>
    </>
  );
}

/** Shrinks a chosen picture to a small square that fits in the browser. */
async function square(file: File) {
  const image = await createImageBitmap(file);
  const side = Math.min(image.width, image.height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 192;
  canvas
    .getContext("2d")!
    .drawImage(
      image,
      (image.width - side) / 2,
      (image.height - side) / 2,
      side,
      side,
      0,
      0,
      192,
      192,
    );
  return canvas.toDataURL("image/jpeg", 0.85);
}

type SettingsProps = {
  account: Account;
  groups: string[];
  teachers: string[];
  t: Translate;
  tn: Translate;
  changed: (account: Account) => void;
  removed: () => void;
};
/** The details of an own account, its password and its removal. */
export function Settings({
  account,
  groups,
  teachers,
  t,
  tn,
  changed,
  removed,
}: SettingsProps) {
  const [message, say] = useState<{
    form: string;
    text: string;
    bad?: boolean;
  }>();
  const [leaving, leave] = useState(false);
  // With the code given, the server keeps the lecturer as it is.
  const settled = !!account.verified && account.role === 1;
  const attempt = async (form: string, work: () => unknown) => {
    try {
      await work();
      say({ form, text: "Saved" });
      return true;
    } catch (error) {
      say({
        form,
        bad: true,
        text: error instanceof AuthError ? error.message : "Picture problem",
      });
      return false;
    }
  };
  const note = (form: string): ReactNode => (
    <p
      role="status"
      className={message?.form === form && message.bad ? "formError" : "done"}
    >
      {message?.form === form && t(message.text)}
    </p>
  );
  return (
    <div onChange={(ev) => ev.stopPropagation()}>
      <article className="panel">
        <h2>{t("Your details")}</h2>
        <div className="photo">
          <Avatar name={account.name} photo={account.photo} />
          <label className="outline">
            {t(account.photo ? "Change picture" : "Add picture")}
            <input
              className="sr"
              type="file"
              accept="image/*"
              onChange={(ev) => {
                const file = ev.currentTarget.files?.[0];
                ev.currentTarget.value = "";
                if (file)
                  void attempt("details", async () =>
                    changed(
                      await update(account.id, { photo: await square(file) }),
                    ),
                  );
              }}
            />
          </label>
          {account.photo && (
            <button
              type="button"
              onClick={() =>
                void attempt("details", async () =>
                  changed(await update(account.id, { photo: undefined })),
                )
              }
            >
              {t("Remove picture")}
            </button>
          )}
        </div>
        <form
          className="form"
          id="details"
          onSubmit={(ev) => {
            ev.preventDefault();
            const v = Object.fromEntries(
              new FormData(ev.currentTarget),
            ) as Record<string, string>;
            void attempt("details", async () =>
              changed(
                await update(account.id, {
                  name: v.person.trim(),
                  email: v.email,
                  ...(account.role
                    ? { teacher: v.teacher }
                    : { group: v.group }),
                }),
              ),
            );
          }}
        >
          <label>
            {t("Full name")}
            <input
              name="person"
              defaultValue={account.name}
              autoComplete="name"
              pattern=".*\S.*"
              maxLength={80}
              required
            />
          </label>
          <label>
            {t("E-mail")}
            <input
              name="email"
              type="email"
              defaultValue={account.email}
              autoComplete="email"
              required
            />
          </label>
          {account.role ? (
            <label>
              {t("Lecturer in the timetable")}
              <select
                name="teacher"
                defaultValue={account.teacher}
                disabled={settled}
              >
                {teachers.map((x) => (
                  <option key={x} value={x}>
                    {tn(x)}
                  </option>
                ))}
                <option value="">{t("I do not teach")}</option>
              </select>
              {settled && <small>{t("Lecturer settled")}</small>}
            </label>
          ) : (
            <label>
              {t("Group")}
              <select name="group" defaultValue={account.group}>
                {groups.map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            </label>
          )}
          <button className="primary">{t("Save")}</button>
        </form>
        {note("details")}
      </article>
      <article className="panel">
        <h2>{t("Password")}</h2>
        <form
          className="form"
          id="password"
          onSubmit={(ev) => {
            ev.preventDefault();
            const form = ev.currentTarget;
            const v = new FormData(form);
            void attempt("password", () =>
              changePassword(
                account.email,
                String(v.get("old")),
                String(v.get("next")),
              ),
            ).then((ok) => ok && form.reset());
          }}
        >
          <input type="hidden" autoComplete="username" value={account.email} />
          <label>
            {t("Current password")}
            <input
              name="old"
              type="password"
              autoComplete="current-password"
              required
            />
          </label>
          <label>
            {t("New password")}
            <input
              name="next"
              type="password"
              autoComplete="new-password"
              minLength={8}
              required
            />
          </label>
          <button className="primary">{t("Change password")}</button>
        </form>
        {note("password")}
      </article>
      <article className="panel">
        <h2>{t("Delete account")}</h2>
        <p>{t("Delete account hint")}</p>
        {leaving ? (
          <div className="flex">
            <button
              type="button"
              className="primary delete"
              onClick={() =>
                void attempt("delete", async () => {
                  await remove();
                  removed();
                })
              }
            >
              {t("Delete for good")}
            </button>
            <button type="button" onClick={() => leave(false)}>
              {t("Cancel")}
            </button>
          </div>
        ) : (
          <button type="button" className="outline" onClick={() => leave(true)}>
            {t("Delete account")}
          </button>
        )}
        {note("delete")}
      </article>
    </div>
  );
}
