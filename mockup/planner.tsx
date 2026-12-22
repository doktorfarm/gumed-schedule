import "../fonts";
import "../style.css";
import "./planner.css";
import { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { matches } from "../conflicts";
import { lanes } from "../timetable";
import {
  attending,
  buildings,
  dayNames,
  days,
  groups,
  teachers,
  type Item,
  type Plan,
} from "./data";
import {
  against,
  change,
  check,
  clock,
  close,
  dayName,
  example,
  fit,
  length,
  minutes,
  needed,
  open,
  people,
  placed,
  put,
  step,
  suggest,
  suits,
  why,
  type Issue,
} from "./rules";

type View = "groups" | "rooms" | "teachers";
type Tab = "waiting" | "issues" | "needs";
type Drag = { e: Item; x: number; y: number; hold: number; moving: boolean };
const shortDays = ["pon.", "wt.", "śr.", "czw.", "pt."];
const span = (close - open) / 60;
const regulations =
  "https://old.gumed.edu.pl/attachment/attachment/113815/zal_nr_1_do_u3525_tekst_jednolity.pdf";
const count = (n: number, one: string, few: string, many: string) =>
  `${n} ${
    n === 1
      ? one
      : n % 10 > 1 && n % 10 < 5 && (n % 100 < 12 || n % 100 > 14)
        ? few
        : many
  }`;
const classes = (n: number) => count(n, "zajęcia", "zajęcia", "zajęć");

/** Everything the page has to remember when a new version of it loads. */
type State = { past: Plan[]; plan: Plan; day: number; view: View; tab: Tab };
type Hot = {
  data?: State;
  ready?: (start: (data?: Partial<State>) => void) => void;
  snapshot?: (take: () => State) => void;
};
const hot = (window as { claude?: { hot?: Hot } }).claude?.hot;

function Planner({ saved }: { saved?: Partial<State> }) {
  const [start] = useState(example),
    [plan, setPlan] = useState<Plan>(saved?.plan || start),
    [past, setPast] = useState<Plan[]>(saved?.past || []),
    [day, setDay] = useState(saved?.day ?? 0),
    [view, setView] = useState<View>(saved?.view || "groups"),
    [tab, setTab] = useState<Tab>(saved?.tab || "waiting"),
    [chosen, choose] = useState<number | null>(null),
    [drag, setDrag] = useState<Drag | null>(null),
    [ready, setReady] = useState(false),
    [width, setWidth] = useState(1000);
  const board = useRef<HTMLDivElement>(null),
    scroller = useRef<HTMLDivElement>(null);
  const live = useRef<State>(null!);
  live.current = { past, plan, day, view, tab };
  useEffect(() => hot?.snapshot?.(() => live.current), []);
  useEffect(() => {
    const seen = new ResizeObserver(([x]) => setWidth(x.contentRect.width));
    seen.observe(scroller.current!);
    return () => seen.disconnect();
  }, []);

  const save = (next: Plan) => {
    setPast((x) => [...x.slice(-49), plan]);
    setPlan(next);
    setReady(false);
  };
  const undo = () => {
    if (!past.length) return;
    setPlan(past[past.length - 1]);
    setPast(past.slice(0, -1));
    setReady(false);
  };
  const issues = useMemo(() => check(plan), [plan]),
    hard = issues.filter((x) => x.hard),
    waiting = plan.items.filter((e) => !placed(e)),
    selected = plan.items.find((e) => e.id === chosen);
  const roomOf = (place: string) => plan.rooms.find((r) => r.place === place);
  const tone = (e: Item) => "tone" + (roomOf(e.place)?.building ?? "None");
  const form = (e: Item) => plan.courses.find((c) => c.id === e.course)!.form;

  // The board: one row for each group, room or lecturer, to scale in time.
  const label = day < 0 && view === "groups" ? 68 : 116;
  const shown = day < 0 ? days : [days[day]],
    hour = Math.max(day < 0 ? 15 : 74, (width - label) / shown.length / span),
    dayWidth = hour * span,
    tall = day < 0 ? 40 : 58;
  const rows =
    view === "groups"
      ? groups.map((g) => ({ id: g, title: g, note: "" }))
      : view === "rooms"
        ? plan.rooms.map((r) => ({
            id: r.place,
            title: r.number,
            note: buildings[r.building],
          }))
        : teachers.map((x) => ({ id: x, title: x, note: "" }));
  const inRow = (e: Item, row: string) =>
    view === "groups"
      ? matches(e.group, row)
      : (view === "rooms" ? e.place : e.teacher) === row;
  const left = (e: Item) =>
    label +
    shown.indexOf(e.date) * dayWidth +
    ((minutes(e.start) - open) / 60) * hour;

  /** Where the dragged class would land, or null outside the board. */
  const target = (d: Drag): Item | null => {
    const box = board.current!.getBoundingClientRect(),
      seen = scroller.current!.getBoundingClientRect();
    if (
      d.x < seen.left ||
      d.x > seen.right ||
      d.y < seen.top ||
      d.y > seen.bottom
    )
      return null;
    const x = d.x - box.left - label,
      i = Math.min(shown.length - 1, Math.max(0, Math.floor(x / dayWidth))),
      from =
        open +
        Math.round((((x - i * dayWidth) / hour) * 60 - d.hold) / step) * step,
      begin = Math.min(close - length(d.e), Math.max(open, from)),
      row = rows[Math.floor((d.y - box.top) / tall)];
    return put(
      plan,
      d.e,
      shown[i],
      begin,
      view === "rooms" && row ? row.id : d.e.place,
    );
  };
  const landing = drag?.moving ? target(drag) : null,
    reason = landing ? why(plan, landing) : "";
  /** Under the marked place, so the message never covers it. */
  const bubbleTop = (y: number) => {
    const last = landing
      ? rows.map((r) => inRow(landing, r.id)).lastIndexOf(true) + 1
      : 0;
    const under =
      last && board.current!.getBoundingClientRect().top + last * tall + 6;
    return Math.min(Math.max(y + 20, under), innerHeight - 80);
  };
  /** Times at which the dragged class cannot start, shown before the drop. */
  const taken = useMemo(() => {
    if (!drag?.moving) return [];
    return shown.flatMap((date, i) => {
      const found: { x: number; w: number }[] = [];
      for (let n = open; n < close; n += step) {
        const fits = n + step <= close;
        const e = { ...drag.e, date, start: clock(n), end: clock(n + step) };
        const there = e.place || !fits ? e : { ...e, place: "?" };
        if (!against(plan, there).length) continue;
        const x = label + i * dayWidth + ((n - open) / 60) * hour,
          last = found[found.length - 1];
        if (last && Math.abs(last.x + last.w - x) < 1)
          last.w += (step / 60) * hour;
        else found.push({ x, w: (step / 60) * hour });
      }
      return found;
    });
  }, [drag?.moving, drag?.e, plan, hour, day]);

  const grab = (ev: React.PointerEvent, e: Item) => {
    if (ev.button || ev.pointerType === "touch") return;
    const box = ev.currentTarget.getBoundingClientRect();
    setDrag({
      e,
      x: ev.clientX,
      y: ev.clientY,
      hold: placed(e) ? ((ev.clientX - box.left) / hour) * 60 : 15,
      moving: false,
    });
  };
  const latest = useRef({ drag, target, save, undo, plan });
  latest.current = { drag, target, save, undo, plan };
  const dropped = useRef(false);
  useEffect(() => {
    if (!drag) return;
    const move = (ev: PointerEvent) =>
      setDrag(
        (d) =>
          d && {
            ...d,
            x: ev.clientX,
            y: ev.clientY,
            moving:
              d.moving || Math.hypot(ev.clientX - d.x, ev.clientY - d.y) > 3,
          },
      );
    const up = (ev: PointerEvent) => {
      const { drag: d, target, save, plan } = latest.current;
      setDrag(null);
      if (!d?.moving) return;
      dropped.current = true;
      setTimeout(() => (dropped.current = false));
      const there = target({ ...d, x: ev.clientX, y: ev.clientY });
      if (there) {
        choose(there.id);
        if (
          there.date !== d.e.date ||
          there.start !== d.e.start ||
          there.place !== d.e.place
        )
          save(change(plan, there));
      } else if (
        placed(d.e) &&
        document.elementFromPoint(ev.clientX, ev.clientY)?.closest(".side")
      )
        save(change(plan, { ...d.e, date: "", place: "" }));
    };
    const stop = () => setDrag(null);
    addEventListener("pointermove", move);
    addEventListener("pointerup", up);
    addEventListener("pointercancel", stop);
    return () => {
      removeEventListener("pointermove", move);
      removeEventListener("pointerup", up);
      removeEventListener("pointercancel", stop);
    };
  }, [!drag]);
  useEffect(() => {
    const key = (ev: KeyboardEvent) => {
      const typing = (ev.target as HTMLElement).closest?.("input,select");
      if (ev.key === "Escape") {
        setDrag(null);
        if (!latest.current.drag) choose(null);
      }
      if ((ev.ctrlKey || ev.metaKey) && ev.key === "z" && !typing) {
        ev.preventDefault();
        latest.current.undo();
      }
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, []);
  const pick = (id: number) => {
    if (dropped.current) return;
    choose(id === chosen ? null : id);
  };
  const nudge = (ev: React.KeyboardEvent, e: Item) => {
    const by = { ArrowLeft: -step, ArrowRight: step }[ev.key];
    if (ev.key === "Delete") {
      save(change(plan, { ...e, date: "", place: "" }));
      return;
    }
    const to = minutes(e.start) + (by || 0);
    if (!by || to < open || to + length(e) > close) return;
    ev.preventDefault();
    choose(e.id);
    save(change(plan, put(plan, e, e.date, to)));
  };
  const show = (x: Issue) => {
    if (day >= 0 && x.date) setDay(days.indexOf(x.date));
    choose(x.ids[x.ids.length - 1]);
  };

  // Overlapping classes share the height of their row. A class of many groups is
  // one block across its rows as long as it overlaps nothing in any of them.
  const onBoard = plan.items.filter((e) => shown.includes(e.date));
  const cells = rows.map((row) =>
    shown.flatMap((date) =>
      lanes(onBoard.filter((e) => e.date === date && inRow(e, row.id))),
    ),
  );
  const tiles = onBoard.flatMap((e) => {
    const mine = cells.flatMap((cell, row) =>
      cell.filter((x) => x.e.id === e.id).map((x) => ({ ...x, row })),
    );
    return mine.every((x) => x.of === 1) && mine.length
      ? [{ e, top: mine[0].row * tall, height: mine.length * tall, main: true }]
      : mine.map((x, i) => ({
          e,
          top: x.row * tall + (x.lane * tall) / x.of,
          height: tall / x.of,
          main: !i,
        }));
  });
  const state = (e: Item) => {
    const mine = issues.filter((x) => x.ids.includes(e.id));
    return mine.some((x) => x.hard) ? " clash" : mine.length ? " warn" : "";
  };
  const perDay = (date: string) => hard.filter((x) => x.date === date).length;
  const changed = plan.items.filter(
    (e) =>
      JSON.stringify(e) !==
      JSON.stringify(start.items.find((x) => x.id === e.id)),
  ).length;

  return (
    <main className={"page" + (drag?.moving ? " dragging" : "")}>
      <header>
        <div>
          <p className="where">Kalendarz, cały plan</p>
          <h1>Układanie planu</h1>
        </div>
        <div className="modes" aria-hidden="true">
          {["Dzień", "Tydzień", "Miesiąc", "Lista", "Układanie"].map((x) => (
            <span key={x} className={x === "Układanie" ? "active" : ""}>
              {x}
            </span>
          ))}
        </div>
        <button className="outline" onClick={undo} disabled={!past.length}>
          Cofnij
        </button>
        <button
          className="primary"
          onClick={() => {
            if (hard.length) setTab("issues");
            else setReady(true);
          }}
        >
          {hard.length
            ? `Rozwiąż ${count(hard.length, "kolizję", "kolizje", "kolizji")}`
            : "Przejdź do publikacji"}
        </button>
      </header>
      <p className="sample">
        Makieta na danych przykładowych. Niczego nie zapisuje w aplikacji.
        <span className="touch">
          {" "}
          Na telefonie dotknij zajęć i wybierz wolny termin; przeciąganie działa
          na komputerze.
        </span>
      </p>
      {ready && (
        <div className="done" role="status">
          <strong>Plan nie ma kolizji.</strong> W aplikacji te zmiany (
          {classes(changed)}) trafią do zakładki Zmiany jako jeden szkic i
          opublikujesz je tak jak dotąd. Regulamin studiów wymaga podania
          szczegółowego rozkładu najpóźniej 7 dni przed zajęciami.
          <button className="link" onClick={() => setReady(false)}>
            Zamknij
          </button>
        </div>
      )}
      <div className="work">
        <section className="panel" aria-label="Plan">
          <div className="bar">
            <div className="switch" role="group" aria-label="Dzień">
              {["Cały tydzień", ...dayNames].map((x, i) => {
                const n = i ? perDay(days[i - 1]) : 0;
                return (
                  <button
                    key={x}
                    aria-pressed={day === i - 1}
                    onClick={() => setDay(i - 1)}
                  >
                    {x}
                    {n > 0 && (
                      <b className="count">
                        {n}
                        <span className="sr"> kolizji</span>
                      </b>
                    )}
                  </button>
                );
              })}
            </div>
            <div className="switch" role="group" aria-label="Wiersze">
              {(
                [
                  ["groups", "Grupy"],
                  ["rooms", "Sale"],
                  ["teachers", "Prowadzący"],
                ] as const
              ).map(([id, x]) => (
                <button
                  key={id}
                  aria-pressed={view === id}
                  onClick={() => setView(id)}
                >
                  {x}
                </button>
              ))}
            </div>
          </div>
          <div className="scroller" ref={scroller}>
            <div
              className="axis"
              style={{ width: label + dayWidth * shown.length }}
              aria-hidden="true"
            >
              {shown.map((date, i) =>
                Array.from({ length: span }, (_, h) =>
                  day < 0 && h % 8 ? null : (
                    <span
                      key={date + h}
                      style={{ left: label + i * dayWidth + h * hour }}
                    >
                      {day < 0 && !h ? dayNames[i] : clock(open + h * 60)}
                    </span>
                  ),
                ),
              )}
            </div>
            <div
              className={"board" + (day < 0 ? " week" : "")}
              ref={board}
              style={
                {
                  width: label + dayWidth * shown.length,
                  height: rows.length * tall,
                  "--hour": hour + "px",
                  "--day": dayWidth + "px",
                  "--row": tall + "px",
                  "--label": label + "px",
                } as React.CSSProperties
              }
            >
              {rows.map((r, i) => (
                <div
                  key={r.id}
                  className={
                    "rowLine" +
                    (view === "groups" && i % 4 === 0 && i ? " year" : "")
                  }
                  style={{ top: i * tall, height: tall }}
                >
                  <div>
                    <strong>{r.title}</strong>
                    {r.note && <small>{r.note}</small>}
                  </div>
                </div>
              ))}
              {shown.slice(1).map((d, i) => (
                <i
                  key={d}
                  className="dayLine"
                  style={{ left: label + (i + 1) * dayWidth }}
                />
              ))}
              {taken.map((x) => (
                <i
                  key={x.x}
                  className="taken"
                  style={{ left: x.x, width: x.w }}
                />
              ))}
              {tiles.map(({ e, top, height, main }) => (
                <button
                  key={e.id + "-" + top}
                  data-item={e.id}
                  tabIndex={main ? 0 : -1}
                  aria-hidden={main ? undefined : true}
                  aria-pressed={e.id === chosen}
                  title={`${e.name}, ${form(e)}\n${e.group}, ${e.start}–${e.end}\n${e.place}, ${e.teacher}`}
                  className={
                    "tile " +
                    tone(e) +
                    state(e) +
                    (height < 40 && day >= 0 ? " low" : "") +
                    (drag?.moving && drag.e.id === e.id ? " moved" : "")
                  }
                  style={{
                    left: left(e),
                    top,
                    height: height - 4,
                    width: (length(e) / 60) * hour - 4,
                  }}
                  onPointerDown={(ev) => grab(ev, e)}
                  onClick={() => pick(e.id)}
                  onKeyDown={(ev) => nudge(ev, e)}
                >
                  {day >= 0 && <strong>{e.name}</strong>}
                  <span>
                    <b className="number">
                      {view === "rooms" ? e.group : roomOf(e.place)?.number}
                    </b>
                    {day >= 0 && <small>{form(e)}</small>}
                  </span>
                  <span className="sr">{`, ${day < 0 ? `${e.name}, ${form(e)}, ` : ""}grupa ${e.group}, ${dayName(e.date)} ${e.start}–${e.end}, ${e.place}, ${e.teacher}${state(e) === " clash" ? ", kolizja" : state(e) ? ", uwaga" : ""}`}</span>
                </button>
              ))}
              {landing &&
                rows.map(
                  (r, i) =>
                    inRow(landing, r.id) && (
                      <i
                        key={r.id}
                        className={"landing" + (reason ? " bad" : "")}
                        style={{
                          left: left(landing),
                          top: i * tall,
                          height: tall - 4,
                          width: (length(landing) / 60) * hour - 4,
                        }}
                      />
                    ),
                )}
            </div>
          </div>
          <div className="legend">
            {buildings.map((b, i) => (
              <span key={b} className={"tone" + i}>
                {b}
              </span>
            ))}
            <span className="key clash">kolizja</span>
            <span className="key warn">uwaga do wymogów</span>
          </div>
        </section>
        <aside className="side" aria-label="Zajęcia i wymogi">
          {selected && (
            <Details
              key={selected.id}
              e={selected}
              plan={plan}
              form={form(selected)}
              issues={issues.filter((x) => x.ids.includes(selected.id))}
              save={(e) => {
                save(change(plan, e));
                if (day >= 0 && e.date) setDay(days.indexOf(e.date));
              }}
              close={() => choose(null)}
            />
          )}
          <div className="panel">
            <div className="switch tabs" role="group" aria-label="Widok">
              {(
                [
                  ["waiting", "Do ułożenia", waiting.length],
                  ["issues", "Problemy", issues.length],
                  ["needs", "Wymogi", 0],
                ] as const
              ).map(([id, x, n]) => (
                <button
                  key={id}
                  aria-pressed={tab === id}
                  onClick={() => setTab(id)}
                >
                  {x}
                  {n > 0 && (
                    <b
                      className={
                        "count" +
                        (id === "issues" && hard.length ? "" : " quiet")
                      }
                    >
                      {n}
                    </b>
                  )}
                </button>
              ))}
            </div>
            {tab === "waiting" && (
              <>
                <p className="lead">
                  Ułożone {plan.items.length - waiting.length} z{" "}
                  {plan.items.length} zajęć.{" "}
                  {waiting.length
                    ? "Przeciągnij na siatkę albo kliknij, żeby zobaczyć wolne terminy."
                    : "Wszystko ma już swoje miejsce."}
                </p>
                <div className="list">
                  {waiting.map((e) => (
                    <button
                      key={e.id}
                      data-item={e.id}
                      className="card"
                      aria-pressed={e.id === chosen}
                      onPointerDown={(ev) => grab(ev, e)}
                      onClick={() => pick(e.id)}
                    >
                      <strong>{e.name}</strong>
                      <small>
                        {form(e)}, {e.group}, {length(e)} min
                      </small>
                      <small>{e.teacher}</small>
                    </button>
                  ))}
                </div>
              </>
            )}
            {tab === "issues" && (
              <div className="list">
                {!issues.length && (
                  <p className="lead">Brak kolizji i uwag do wymogów.</p>
                )}
                {issues.map((x) => (
                  <button
                    key={x.key}
                    className={"card " + (x.hard ? "clash" : "warn")}
                    onClick={() => show(x)}
                  >
                    <small>
                      {x.hard ? "Kolizja" : "Uwaga"}
                      {x.date ? ", " + dayName(x.date).toLowerCase() : ""}
                    </small>
                    <strong>{x.title}</strong>
                    <small>{x.text}</small>
                  </button>
                ))}
              </div>
            )}
            {tab === "needs" && (
              <Needs plan={plan} save={(x) => save(fit(x))} />
            )}
          </div>
        </aside>
      </div>
      {drag?.moving && (
        <div
          className={"bubble" + (reason ? " bad" : "")}
          style={{
            left: Math.min(drag.x + 16, innerWidth - 300),
            top: bubbleTop(drag.y),
          }}
        >
          <strong>
            {landing
              ? `${dayName(landing.date)} ${landing.start}–${landing.end}`
              : drag.e.name}
          </strong>
          <span>
            {landing
              ? reason || "Wolne, " + landing.place
              : placed(drag.e)
                ? "Upuść na liście, żeby zdjąć z planu"
                : "Przeciągnij na siatkę"}
          </span>
        </div>
      )}
    </main>
  );
}

function Details({
  e,
  plan,
  form,
  issues,
  save,
  close: hide,
}: {
  e: Item;
  plan: Plan;
  form: string;
  issues: Issue[];
  save: (e: Item) => void;
  close: () => void;
}) {
  const free = useMemo(() => suggest(plan, e), [plan, e]);
  return (
    <section className="panel details" aria-label="Wybrane zajęcia">
      <div className="between">
        <h2>{e.name}</h2>
        <button className="link" onClick={hide}>
          Zamknij
        </button>
      </div>
      <p>
        {form}, {e.group},{" "}
        {count(people(plan, e.group), "osoba", "osoby", "osób")}
        <br />
        {e.teacher}
        <br />
        {placed(e)
          ? `${dayName(e.date)}, ${e.start}–${e.end}`
          : "Jeszcze bez terminu"}
      </p>
      {issues.map((x) => (
        <p key={x.key} className={"note " + (x.hard ? "clash" : "warn")}>
          <strong>{x.title}</strong> {x.text}
        </p>
      ))}
      {placed(e) && (
        <label>
          Sala
          <select
            value={e.place}
            onChange={(ev) => save({ ...e, place: ev.target.value })}
          >
            {plan.rooms.map((r) => (
              <option key={r.place} value={r.place}>
                {r.place} (
                {against(plan, { ...e, place: r.place }).some((x) => x.place)
                  ? "zajęta"
                  : suits(plan, e, r)
                    ? "wolna"
                    : r.seats < people(plan, e.group)
                      ? "wolna, za mała"
                      : "wolna, " + r.kind}
                )
              </option>
            ))}
          </select>
        </label>
      )}
      <h3>Wolne terminy bez kolizji i uwag</h3>
      <div className="free">
        {free.map((x) => (
          <button key={x.date} className="outline" onClick={() => save(x)}>
            {shortDays[days.indexOf(x.date)]} {x.start}, sala{" "}
            {plan.rooms.find((r) => r.place === x.place)?.number}
          </button>
        ))}
        {!free.length && <p>Nie ma takiego terminu w tym tygodniu.</p>}
      </div>
      {placed(e) && (
        <button
          className="link"
          onClick={() => save({ ...e, date: "", place: "" })}
        >
          Zdejmij z planu
        </button>
      )}
    </section>
  );
}

function Num({
  name,
  value,
  min = 1,
  max,
  unit,
  set,
}: {
  name: string;
  value: number;
  min?: number;
  max: number;
  unit?: string;
  set: (n: number) => void;
}) {
  const [text, write] = useState(String(value));
  useEffect(() => write(String(value)), [value]);
  // A half-typed number changes nothing; leaving the field brings the last one.
  const type = (v: string) => {
    write(v);
    const n = Number(v);
    if (v && Number.isInteger(n) && n >= min && n <= max && n !== value) set(n);
  };
  return (
    <label className="num">
      <span>{name}</span>
      <input
        type="number"
        min={min}
        max={max}
        value={text}
        onChange={(ev) => type(ev.target.value)}
        onBlur={() => write(String(value))}
      />
      {unit && <span>{unit}</span>}
    </label>
  );
}
function Needs({ plan, save }: { plan: Plan; save: (x: Plan) => void }) {
  const { settings: s } = plan,
    set = (x: Partial<Plan["settings"]>) =>
      save({ ...plan, settings: { ...s, ...x } });
  return (
    <div className="needs">
      <h3>Z regulaminu studiów GUMed</h3>
      <p>
        Rozkład powinien uwzględniać przerwę na posiłek i czas na dotarcie na
        kolejne zajęcia (§ 1 ust. 7 i § 5 ust. 2). Długości regulamin nie
        podaje, więc ustaw ją tutaj.{" "}
        <a href={regulations} target="_blank" rel="noopener">
          Tekst z 28 kwietnia 2025
        </a>
      </p>
      <Num
        name="Przerwa na posiłek, 11:00–15:00"
        value={s.meal}
        max={120}
        unit="min"
        set={(meal) => set({ meal })}
      />
      <Num
        name="Dojazd między budynkami"
        value={s.travel}
        min={0}
        max={120}
        unit="min"
        set={(travel) => set({ travel })}
      />
      <h3>Do potwierdzenia, liczby przykładowe</h3>
      <Num
        name="Tygodnie w semestrze"
        value={s.weeks}
        max={26}
        set={(weeks) => set({ weeks })}
      />
      <Num
        name="Godzina dydaktyczna"
        value={s.unit}
        min={30}
        max={60}
        unit="min"
        set={(unit) => set({ unit })}
      />
      <Num
        name="Osoby w grupie"
        value={s.group}
        max={60}
        set={(group) => set({ group })}
      />
      <h3>Godziny przedmiotów w semestrze</h3>
      {plan.courses.map((c) => {
        const all = attending(c).length * needed(plan, c),
          done = plan.items.filter(
            (e) => e.course === c.id && placed(e),
          ).length;
        return (
          <div key={c.id} className="course">
            <Num
              name={`Rok ${c.year}: ${c.name}, ${c.form}`}
              value={c.hours}
              max={300}
              unit="h"
              set={(hours) =>
                save({
                  ...plan,
                  courses: plan.courses.map((x) =>
                    x.id === c.id ? { ...x, hours } : x,
                  ),
                })
              }
            />
            <small className={done < all ? "short" : ""}>
              ułożone {done} z {all} w tygodniu
            </small>
          </div>
        );
      })}
      <h3>Miejsca w salach</h3>
      {plan.rooms.map((r) => (
        <Num
          key={r.place}
          name={`${r.place}, ${r.kind}`}
          value={r.seats}
          max={999}
          set={(seats) =>
            save({
              ...plan,
              rooms: plan.rooms.map((x) =>
                x.place === r.place ? { ...x, seats } : x,
              ),
            })
          }
        />
      ))}
    </div>
  );
}

const dark = matchMedia("(prefers-color-scheme: dark)");
const paint = () => {
  const theme = document.documentElement.dataset.theme;
  document.body.classList.toggle(
    "dark",
    theme ? theme === "dark" : dark.matches,
  );
};
paint();
dark.addEventListener("change", paint);
new MutationObserver(paint).observe(document.documentElement, {
  attributeFilter: ["data-theme"],
});
const begin = (saved?: Partial<State>) =>
  createRoot(document.querySelector("#app")!).render(<Planner saved={saved} />);
if (hot?.ready) hot.ready(begin);
else begin(hot?.data);
