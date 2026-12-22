import React, { useEffect, useRef, useState } from "react";
import { add, dt } from "./demo";
import { upcoming, type Lesson } from "./domain";
import type { Draft, Understood } from "./commands";
import { bothNames, translate, localeOf } from "./lang";
import { rise } from "./transitions";
type Props = {
  lang: number;
  role: number;
  items: Lesson[];
  today: string;
  tn: (name: string) => string;
  /** The class in one sentence, for reading aloud. */
  describe: (e: Lesson) => string;
  /** The class as in the timetable; pressing it opens the details. */
  card: (e: Lesson) => React.ReactNode;
  icon: (name: string) => React.ReactNode;
  open: (a: string) => void;
  /** Reads a command such as "add biochemistry tomorrow at 10:00". */
  understand: (text: string) => Understood;
  /** Opens the filled form for the person to check and send. */
  propose: (draft: Draft) => void;
};
type Turn = { q: string; answer: string; ids: number[]; draft?: Draft };
export function Companion({
  lang,
  role,
  items,
  today,
  tn,
  describe,
  card,
  icon,
  open,
  understand,
  propose,
}: Props) {
  const t = translate(lang),
    locale = localeOf(lang),
    key = "campus-chat-" + role + "-" + locale;
  const [turns, set] = useState<Turn[]>(() => {
    try {
      return JSON.parse(sessionStorage.getItem(key) || "[]");
    } catch {
      return [];
    }
  });
  const [query, write] = useState(""),
    [live, listen] = useState(false),
    [status, message] = useState(""),
    [read, speak] = useState(localStorage.voice === "yes");
  const mic = useRef<{ abort: () => void } | null>(null),
    feedback = useRef<HTMLDialogElement>(null),
    log = useRef<HTMLDivElement>(null);
  const [rating, rate] = useState(0);
  useEffect(
    () => () => {
      mic.current?.abort();
      window.speechSynthesis?.cancel();
    },
    [],
  );
  const known = useRef(turns);
  useEffect(() => {
    sessionStorage.setItem(key, JSON.stringify(turns));
    // A long answer starts at its question, not at its end.
    const last = log.current?.lastElementChild as HTMLElement | null;
    if (log.current && last)
      log.current.scrollTop = last.offsetTop - log.current.offsetTop;
    if (turns.length && known.current !== turns)
      rise(log.current?.lastElementChild);
    known.current = turns;
  }, [turns, key]);
  const prompts = ["Up next", "Today", "Tomorrow", "Recent changes"].map(t);
  function ask(raw: string) {
    const q = raw.trim();
    if (!q) return;
    const command = understand(q);
    if (command) return obey(q, command);
    const l = q.toLowerCase(),
      i = prompts.findIndex((p) => p.toLowerCase() === l);
    if (i === 3 || /zmian|zmien|change|ändr|endring|modific|änder/.test(l)) {
      open("Notifications");
      return;
    }
    const date =
      l.match(/\d{4}-\d\d-\d\d/)?.[0] ||
      (i === 2 || /jutr|tomorrow|morgen|domani|morgon/.test(l)
        ? add(today, 1)
        : i === 1 || /dzi[sś]|today|heute|oggi|i dag|idag/.test(l)
          ? today
          : "");
    const named = items.filter((e) =>
      bothNames(e.name).some((name) => l.includes(name.toLowerCase())),
    );
    const found = date
      ? (named.length ? named : items).filter((e) => e.date === date)
      : named.length
        ? named.filter((e) => e.date >= today).slice(0, 3)
        : i === 0 ||
            /plan|nast[eę]pn|kolejn|gdzie|kiedy|sal[aie]|next|where|when|wo |wann|näch|neste|nästa|dove|prossim|class|zaj[eę]/.test(
              l,
            )
          ? items.filter(upcoming).slice(0, 1)
          : null;
    const answer =
      found?.map(describe).join("\n") ||
      (date
        ? t("No classes that day") +
          " (" +
          dt(date).toLocaleDateString(locale, {
            day: "numeric",
            month: "long",
          }) +
          ")"
        : t(found ? "No upcoming classes" : "Try one of the suggestions"));
    reply({ q, answer, ids: found?.map((e) => e.id) || [] });
  }
  /** Commands only fill in a form. Sending it stays with the person. */
  function obey(q: string, command: NonNullable<Understood>) {
    if (!role)
      return reply({ q, answer: t("Commands are for staff"), ids: [] });
    if ("problem" in command)
      return reply({
        q,
        ids: [],
        answer: t(
          {
            how: "Command help",
            which: "Command which",
            what: "Command what",
          }[command.problem],
        ),
      });
    const { draft } = command,
      f = draft.fields,
      e = items.find((x) => x.id === draft.id);
    const what = [
      tn(e?.name || f.name || ""),
      f.date &&
        dt(f.date).toLocaleDateString(locale, {
          weekday: "long",
          day: "numeric",
          month: "long",
        }),
      f.start && f.start + " – " + f.end,
      f.place && tn(f.place),
      f.cancelled && t("Cancelled").toLowerCase(),
    ].filter(Boolean);
    reply({
      q,
      ids: [],
      draft,
      answer:
        t(role === 1 ? "Request form ready" : "Draft form ready") +
        "\n" +
        what.join(", ") +
        (draft.action === "create" && !f.name
          ? "\n" + t("Subject missing")
          : ""),
    });
    propose(draft);
  }
  function reply(turn: Turn) {
    const { answer } = turn;
    set([...turns, turn].slice(-30));
    write("");
    message("");
    if (read && window.speechSynthesis) {
      const voice = new SpeechSynthesisUtterance(answer);
      voice.lang = locale;
      speechSynthesis.cancel();
      speechSynthesis.speak(voice);
    }
  }
  function record() {
    if (live) {
      mic.current?.abort();
      listen(false);
      return;
    }
    const engine =
      (window as any).SpeechRecognition ||
      (window as any).webkitSpeechRecognition;
    if (!engine) return message(t("Voice unavailable"));
    try {
      const r = new engine();
      mic.current = r;
      r.lang = locale;
      r.onresult = (ev: any) => ask(ev.results[0][0].transcript);
      r.onend = () => listen(false);
      r.onerror = (e: { error: string }) => {
        if (e.error !== "aborted") message(t("Voice unavailable"));
      };
      r.start();
      listen(true);
      message("");
    } catch {
      message(t("Voice unavailable"));
    }
  }
  return (
    <article
      className={turns.length ? "companion panel" : "companion new panel"}
      onChange={(e) => e.stopPropagation()}
    >
      <aside hidden={!turns.length}>
        <button
          onClick={() => {
            set([]);
            message("");
          }}
        >
          {icon("Plus")}
          {t("New conversation")}
        </button>
        {turns.map((turn, i) => (
          <button
            key={i}
            onClick={() =>
              log.current?.children[i]?.scrollIntoView({ block: "nearest" })
            }
          >
            {turn.q}
          </button>
        ))}
      </aside>
      <section>
        <h2>{t("Ask about your schedule")}</h2>
        <div ref={log} role="log">
          {turns.map(({ q, answer, ids, draft }, i) => (
            <div key={i}>
              <b>{q}</b>
              <Cards
                items={ids.flatMap(
                  (id) => items.find((e) => e.id === id) ?? [],
                )}
                day={(date) =>
                  dt(date).toLocaleDateString(locale, {
                    weekday: "long",
                    day: "numeric",
                    month: "long",
                  })
                }
                card={card}
              >
                <p>{answer}</p>
              </Cards>
              {draft && (
                <button onClick={() => propose(draft)}>{t("Open form")}</button>
              )}
            </div>
          ))}
        </div>
        <form
          onSubmit={(ev) => {
            ev.preventDefault();
            ask(query);
          }}
        >
          <input
            aria-label={t("Type a question")}
            placeholder={t("Type a question")}
            value={query}
            onChange={(ev) => write(ev.target.value)}
          />
          <div className="between">
            <label>
              <input
                type="checkbox"
                role="switch"
                checked={read}
                onChange={(ev) => {
                  speak(ev.target.checked);
                  localStorage.voice = ev.target.checked ? "yes" : "no";
                  if (!ev.target.checked) window.speechSynthesis?.cancel();
                }}
              />
              {t("Read aloud")}
            </label>
            <button
              type="button"
              aria-label={t("Voice")}
              aria-pressed={live}
              onClick={record}
            >
              {icon(live ? "Square" : "Mic")}
            </button>
            <button className="primary" disabled={!query.trim()}>
              {t("Send")}
            </button>
          </div>
        </form>
        {role > 0 && (
          <div className="examples">
            <p>{t("Command hint")}</p>
            {["Example create", "Example move", "Example cancel"].map((k) => (
              <button key={k} className="outline" onClick={() => write(t(k))}>
                {t(k)}
              </button>
            ))}
          </div>
        )}
        <div className="prompts">
          {prompts.map((p) => (
            <button key={p} className="outline" onClick={() => ask(p)}>
              {p}
            </button>
          ))}
        </div>
        <div className="feedback" hidden={!turns.length}>
          {t("Feedback")}
          {[1, -1].map((n) => (
            <button
              key={n}
              aria-label={t("Feedback") + " " + (n > 0 ? "+" : "−")}
              onClick={() => {
                rate(n);
                feedback.current?.showModal();
              }}
            >
              {icon(n === 1 ? "ThumbsUp" : "ThumbsDown")}
            </button>
          ))}
        </div>
        <div role="status">{status}</div>
      </section>
      <dialog ref={feedback} aria-label={t("Feedback")}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const f = e.currentTarget;
            localStorage.setItem(
              "campus-feedback-" + Date.now(),
              JSON.stringify({
                role,
                rating,
                text: new FormData(f).get("comment"),
              }),
            );
            f.reset();
            feedback.current?.close();
            message(t("Saved on this device"));
          }}
        >
          <h2>{t("Feedback")}</h2>
          <small>{t("Only on this device")}</small>
          <textarea
            name="comment"
            aria-label={t("Feedback")}
            rows={6}
            maxLength={1500}
          />
          <button type="button" onClick={() => feedback.current?.close()}>
            {t("Cancel")}
          </button>
          <button className="primary">{t("Save")}</button>
        </form>
      </dialog>
    </article>
  );
}
/** Classes under the day they are on; the text stands in when there are none. */
function Cards({
  items,
  day,
  card,
  children,
}: {
  items: Lesson[];
  day: (date: string) => string;
  card: (e: Lesson) => React.ReactNode;
  children: React.ReactNode;
}) {
  if (!items.length) return children;
  return [...new Set(items.map((e) => e.date))].map((date) => (
    <section key={date} className="answer">
      <h3>{day(date)}</h3>
      {items
        .filter((e) => e.date === date)
        .map((e) => (
          <React.Fragment key={e.id}>{card(e)}</React.Fragment>
        ))}
    </section>
  ));
}
export function Route({
  address,
  label,
  lang,
}: {
  address: string;
  label: string;
  lang: number;
}) {
  const t = translate(lang),
    [dest, set] = useState(address),
    q = encodeURIComponent(dest.trim());
  return (
    <article id="walk" className="panel" onChange={(e) => e.stopPropagation()}>
      <h2>{t("Walking route")}</h2>
      <p>{label}</p>
      <iframe
        title="Gdańsk · OpenStreetMap"
        loading="lazy"
        src="https://www.openstreetmap.org/export/embed.html?bbox=18.609%2C54.353%2C18.658%2C54.389&layer=mapnik"
      />
      <label>
        {t("Destination")}
        {address && address === dest ? " (" + t("Verified address") + ")" : ""}
        <input
          value={dest}
          onChange={(e) => set(e.target.value)}
          placeholder={t("Address")}
        />
      </label>
      {q && (
        <p>
          <a
            target="_blank"
            rel="noreferrer"
            href={
              "https://www.google.com/maps/dir/?api=1&travelmode=walking&destination=" +
              q
            }
          >
            Google Maps
          </a>
          <a
            target="_blank"
            rel="noreferrer"
            href={"https://maps.apple.com/?dirflg=w&daddr=" + q}
          >
            Apple Maps
          </a>
        </p>
      )}
    </article>
  );
}
