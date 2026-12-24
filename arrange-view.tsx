import "./arrange.css";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { assigned, conflictsOf, matches } from "./conflicts";
import type { Change, Course, Lesson, Needs } from "./domain";
import {
  against,
  changed,
  check,
  clock,
  fixed as over,
  later as laterOf,
  left,
  length,
  lesson,
  mealFrom,
  mealTo,
  minutes,
  move,
  people,
  plant,
  put,
  record,
  step,
  suggest,
  suits,
  taken as takenTimes,
  type Issue,
  type World,
} from "./arrange";
import { solve, type Proposal, type Row } from "./solver";
import { Bubble, useDrag, type Drag as Dragged } from "./drag";
import { lanes, type Look } from "./timetable";
import type { Translate } from "./ui";

type View = "groups" | "rooms" | "teachers";
export type Tab = "waiting" | "issues" | "needs";
type Props = {
  world: World;
  /** The published timetable. */
  plan: Lesson[];
  /** Changes that nobody saved yet. */
  work: Change[];
  undoable: boolean;
  /** Whether the later classes of a series move along. */
  weekly: boolean;
  setWeekly: (on: boolean) => void;
  opening?: Tab;
  dates: string[];
  day: string;
  now: string;
  rows: Record<View, string[]>;
  types: string[];
  names: string[];
  look: (e: Lesson) => Look;
  room: (e: Lesson) => string;
  date: (d: string, long?: boolean) => string;
  /** Later classes of the same series. */
  following: (e: Lesson) => Lesson[];
  semester: (date: string) => string;
  setDay: (d: string) => void;
  change: (work: Change[]) => void;
  undo: () => void;
  discard: () => void;
  save: () => void;
  saveNeeds: (needs: Needs) => void;
  details: (id: number) => void;
  /** Why this person may not move a class; empty when they may. */
  locked: (e: Lesson) => string;
  /** Arranges only some years, so the common requirements are not theirs. */
  mine?: (group: string) => boolean;
  /** What a new course starts with: a free number and the academic year. */
  fresh: { id: number; academic: number };
  /** Courses of the year before, to start the next one with. */
  older: Course[];
  t: Translate;
  tn: Translate;
};
/** A class on the board, or a course from the list that becomes one. */
type Held = { e: Lesson; course?: Course };
type Drag = Dragged<Held>;
/** When and with what the proposal was asked for. */
type Asked = {
  day: string;
  now: string;
  /** Whether classes without a conflict may move too. */
  better: boolean;
  skip: string[];
  first: number;
};

/** What stops a class from standing there, or nothing. */
export function whyNot(
  all: Lesson[],
  e: Lesson,
  now: string,
  t: Translate,
  tn: Translate,
) {
  if (e.date + "T" + e.start <= now) return t("This time has passed");
  const found = against(all, e)[0];
  if (!found) return "";
  const what = found.groups.length
    ? found.groups[0]
    : tn(found.teacher ? e.teacher : e.place);
  return `${t("Busy then")}: ${what}, ${tn(found.b.name)} (${found.b.group})`;
}

/** The unsaved changes: how many, and what can be done with them. */
export const Status = ({
  count,
  blocking,
  undoable,
  undo,
  discard,
  save,
  solve,
  t,
  children,
}: {
  count: number;
  blocking: number;
  undoable: boolean;
  undo: () => void;
  discard: () => void;
  save: () => void;
  solve: () => void;
  t: Translate;
  children?: ReactNode;
}) => (
  <div className="between status">
    <p className={count ? "" : "hint"}>
      {count ? (
        <>
          {t("Unsaved changes")}: <b>{count}</b>
        </>
      ) : (
        t("Drag to move")
      )}
    </p>
    {children}
    {(count > 0 || undoable) && (
      <button
        type="button"
        className="outline"
        disabled={!undoable}
        onClick={undo}
      >
        {t("Step back")}
      </button>
    )}
    {count > 0 && (
      <>
        <button type="button" className="outline" onClick={discard}>
          {t("Drop the changes")}
        </button>
        <button
          type="button"
          className="primary"
          onClick={blocking ? solve : save}
        >
          {blocking
            ? `${t("Solve the conflicts")} (${blocking})`
            : t("Save and go to publishing")}
        </button>
      </>
    )}
  </div>
);

export function Arrange(props: Props) {
  const { world, plan, work, dates, day, now, look, room, date, t, tn } = props,
    { weekly, setWeekly } = props;
  const [view, setView] = useState<View>("groups"),
    [tab, setTab] = useState<Tab>(props.opening || "waiting"),
    [whole, setWhole] = useState(false),
    [chosen, choose] = useState<number | null>(null),
    [width, setWidth] = useState(800);
  const board = useRef<HTMLDivElement>(null),
    scroller = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const seen = new ResizeObserver(([x]) => setWidth(x.contentRect.width));
    seen.observe(scroller.current!);
    return () => seen.disconnect();
  }, []);
  const settled = useMemo(() => changed(plan, work), [plan, work]);
  // The proposal is worked out again when the timetable changes under it.
  const [asked, ask] = useState<Asked | null>(null),
    [ready, setReady] = useState<{ asked: Asked; result: Proposal }>(),
    basis = asked && JSON.stringify([settled, world.needs]);
  // In short steps, so that the page answers while a big timetable is arranged.
  useEffect(() => {
    if (!asked) return setReady(undefined);
    const steps = solve(world, settled, {
      ...asked,
      semester: props.semester,
      locked: (e) => !!props.locked(e),
      used: work.length,
    });
    let timer = 0;
    const go = () => {
      const until = performance.now() + 30;
      while (performance.now() < until) {
        const { done, value } = steps.next();
        if (done) return setReady({ asked, result: value });
      }
      timer = window.setTimeout(go);
    };
    go();
    return () => clearTimeout(timer);
  }, [asked, basis]);
  // While a changed question is worked out, the last answer stays in view.
  const busy = !!asked && ready?.asked !== asked,
    proposal = asked ? ready?.result : undefined,
    offered = useMemo(
      () => proposal?.rows.flatMap((x) => x.lessons) || [],
      [proposal],
    );
  /** What the board shows: with the proposal, as long as it is open. */
  const all = useMemo(
    () =>
      offered.length ? changed(settled, record([], settled, offered)) : settled,
    [settled, offered],
  );
  // Besides this week, every day that the unsaved changes touch.
  const checked = [
    ...new Set([
      ...dates,
      ...work.map((x) => x.after.date),
      ...offered.map((e) => e.date),
    ]),
  ].sort();
  const issues = useMemo(
      () => check(world, checked, all),
      [world, checked.join(), all],
    ),
    hard = issues.filter((x) => x.hard),
    blocking = useMemo(() => conflictsOf(work, plan).length, [work, plan]);
  const term = useMemo(
    () => all.filter((e) => props.semester(e.date) === props.semester(day)),
    [all, props.semester(day)],
  );
  const courses = world.needs.courses.map((c) => ({
      c,
      ...left(world, c, term),
    })),
    waiting = courses.filter((x) => x.left);
  const selected: Held | undefined =
    chosen === null || asked
      ? undefined
      : chosen < 0
        ? waiting
            .filter((x) => x.c.id === -chosen)
            .map(({ c }) => ({ e: lesson(c), course: c }))[0]
        : all.filter((e) => e.id === chosen).map((e) => ({ e }))[0];
  const fixed = (e: Lesson) => over(e, now) || !!props.locked(e);

  // The board, to scale in time: a row for each group, room or lecturer.
  const shown = whole ? dates : [dates.includes(day) ? day : dates[0]],
    inWeek = all.filter(
      (e) => dates.includes(e.date) && !e.async && !e.cancelled,
    ),
    from = Math.min(8, ...inWeek.map((e) => Math.floor(minutes(e.start) / 60))),
    until = Math.max(20, ...inWeek.map((e) => Math.ceil(minutes(e.end) / 60))),
    span = until - from,
    label = 100,
    hour = Math.max(whole ? 15 : 64, (width - label) / shown.length / span),
    dayWidth = hour * span,
    // Two lines of the name and the room; text is larger on a phone.
    tall = whole ? 40 : innerWidth > 1050 ? 66 : 84,
    rows = props.rows[view];
  const inRow = (e: Lesson, row: string) =>
    view === "groups"
      ? assigned(e).some((g) => matches(g, row))
      : (view === "rooms" ? e.place : e.teacher) === row;
  const x = (e: Lesson) =>
    label +
    shown.indexOf(e.date) * dayWidth +
    ((minutes(e.start) - from * 60) / 60) * hour;
  const wide = (e: Lesson) => (length(e) / 60) * hour - 4;

  /** Where the held class would land, or null outside the board. */
  const target = (d: Drag): Lesson | null => {
    const box = board.current!.getBoundingClientRect(),
      seen = scroller.current!.getBoundingClientRect();
    if (
      d.x < seen.left ||
      d.x > seen.right ||
      d.y < seen.top ||
      d.y > seen.bottom
    )
      return null;
    const along = d.x - box.left - label,
      i = Math.min(shown.length - 1, Math.max(0, Math.floor(along / dayWidth))),
      wanted =
        from * 60 +
        Math.round((((along - i * dayWidth) / hour) * 60 - d.hold) / step) *
          step,
      start = Math.min(until * 60 - length(d.e), Math.max(from * 60, wanted)),
      row = rows[Math.floor((d.y - box.top) / tall)];
    return put(
      world,
      all,
      d.e,
      shown[i],
      start,
      view === "rooms" && row ? row : d.e.place,
    );
  };
  const why = (e: Lesson) => whyNot(all, e, now, t, tn);
  const { drag, grab, dropped } = useDrag<Held>((d) => {
    const there = fixed(d.e) ? null : target(d);
    if (
      there &&
      there.date + "T" + there.start > now &&
      (there.date !== d.e.date ||
        there.start !== d.e.start ||
        there.place !== d.e.place)
    )
      place(d, there);
  });
  const stuck = !!drag?.moving && fixed(drag.e),
    landing = drag?.moving && !stuck ? target(drag) : null,
    reason = stuck
      ? props.locked(drag.e) || t("Past classes stay")
      : landing
        ? why(landing)
        : "";
  /** Times at which the held class would collide, shown before the drop. */
  const taken = useMemo(
    () =>
      !drag?.moving || stuck
        ? []
        : shown.flatMap((d, i) =>
            takenTimes(all, drag.e, d, from * 60, until * 60, now).map((x) => ({
              x: label + i * dayWidth + (x.start / 60 - from) * hour,
              w: ((x.end - x.start) / 60) * hour,
            })),
          ),
    [drag?.moving, drag?.e, all, hour, shown.join()],
  );

  /** Puts a class or a new one on the board, with the following weeks. */
  const place = ({ e, course: c }: Held, there: Lesson) => {
    if (c) {
      const { first, work: next } = plant(
        world,
        plan,
        work,
        c,
        there,
        weekly,
        props.semester,
      );
      props.change(next);
      choose(first);
      return;
    }
    props.change(move(plan, work, e, there, weekly ? later(e) : []));
    choose(there.id);
  };
  const later = (e: Lesson) => laterOf(plan, work, e, props.following(e), now);
  const remove = (e: Lesson) => {
    props.change(
      record(
        work,
        plan,
        [e, ...(weekly ? later(e) : [])].map((a) => ({
          ...a,
          cancelled: true,
        })),
      ),
    );
    choose(null);
  };

  /** Minutes from the start of a tile to the hand. */
  const hold = (ev: React.PointerEvent) =>
    ((ev.clientX - ev.currentTarget.getBoundingClientRect().left) / hour) * 60;
  const latest = useRef({ drag, asked, undo: props.undo });
  latest.current = { drag, asked, undo: props.undo };
  useEffect(() => {
    const key = (ev: KeyboardEvent) => {
      if (document.querySelector("dialog[open]")) return;
      const typing = (ev.target as HTMLElement).closest?.("input,select");
      if (ev.key === "Escape" && !latest.current.drag) choose(null);
      if ((ev.ctrlKey || ev.metaKey) && ev.key === "z" && !typing) {
        ev.preventDefault();
        if (!latest.current.asked) latest.current.undo();
      }
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  }, []);
  const details = useRef<HTMLDivElement>(null);
  const propose = () => {
    choose(null);
    const today = now.slice(0, 10);
    ask({
      // The whole rest of the semester, whichever week is open.
      day: props.semester(today) === props.semester(day) ? today : day,
      now,
      better: true,
      skip: [],
      first: Math.max(Date.now(), ...settled.map((e) => e.id + 1)),
    });
  };
  // Open the board on the first class of a new proposal.
  useEffect(() => {
    const first = offered.map((e) => e.date).sort()[0];
    if (first) props.setDay(first);
  }, [asked?.first, !proposal]);
  const accept = () => {
    props.change(record(work, plan, offered));
    ask(null);
  };
  const pick = (id: number) => {
    if (dropped.current) return;
    if (asked && !offered.some((e) => e.id === id)) return;
    choose(id === chosen ? null : id);
  };
  // On a phone the chosen class opens below the board, so bring it into view.
  useEffect(() => {
    if (chosen !== null && !asked && matchMedia("(max-width: 1050px)").matches)
      details.current?.scrollIntoView({ block: "center" });
  }, [chosen]);
  const nudge = (ev: React.KeyboardEvent, e: Lesson) => {
    const by = { ArrowLeft: -step, ArrowRight: step }[ev.key];
    if (!by || asked || fixed(e)) return;
    ev.preventDefault();
    const start = minutes(e.start) + by,
      there = put(world, all, e, e.date, start);
    if (start < from * 60 || start + length(e) > until * 60) return;
    if (there.date + "T" + there.start > now) place({ e }, there);
  };
  const show = (x: Issue) => {
    props.setDay(x.date);
    choose(x.ids[x.ids.length - 1]);
  };

  // Overlapping classes share the height of their row. A class of many groups
  // is one block across its rows as long as it overlaps nothing in any of them.
  const onBoard = inWeek.filter((e) => shown.includes(e.date));
  const cells = rows.map((row) =>
    shown.flatMap((d) =>
      lanes(onBoard.filter((e) => e.date === d && inRow(e, row))),
    ),
  );
  const tiles = onBoard.flatMap((e) => {
    const mine = cells.flatMap((cell, row) =>
      cell.filter((x) => x.e.id === e.id).map((x) => ({ ...x, row })),
    );
    if (!mine.length) return [];
    return mine.every((x, i) => x.of === 1 && x.row === mine[0].row + i)
      ? [{ e, top: mine[0].row * tall, height: mine.length * tall, main: true }]
      : mine.map((x, i) => ({
          e,
          top: x.row * tall + (x.lane * tall) / x.of,
          height: tall / x.of,
          main: !i,
        }));
  });
  const state = (e: Lesson) => {
    const mine = issues.filter((x) => x.ids.includes(e.id));
    return mine.some((x) => x.hard) ? " clash" : mine.length ? " warn" : "";
  };
  /** Under the marked place, so the message never covers it. */
  const bubbleTop = (y: number) => {
    const last = landing
      ? rows.map((r) => inRow(landing, r)).lastIndexOf(true) + 1
      : 0;
    const under =
      last && board.current!.getBoundingClientRect().top + last * tall + 6;
    return Math.max(y + 20, under);
  };
  const toggle = (
    list: (readonly [string, ReactNode, boolean, () => void])[],
    name: string,
    style = "",
  ) => (
    <div className={"switch " + style} role="group" aria-label={t(name)}>
      {list.map(([key, text, on, act]) => (
        <button
          type="button"
          key={key}
          aria-pressed={on}
          className={on ? "active" : ""}
          onClick={act}
        >
          {text}
        </button>
      ))}
    </div>
  );
  const badge = (n: number, quiet = false) =>
    n > 0 && <b className={"badge" + (quiet ? " quiet" : "")}>{n}</b>;

  return (
    <div
      className={"arrange" + (drag?.moving ? " dragging" : "")}
      // Its fields are not the filters of the calendar.
      onChange={(ev) => ev.stopPropagation()}
    >
      {asked ? (
        <div className="between status" role="status">
          <p>
            <b>
              {busy
                ? t("Arranging")
                : offered.length
                  ? `${t("Proposal")}: ${offered.length}`
                  : t("Nothing to propose")}
            </b>
            {offered.length > 0 && (
              <>
                <br />
                {t("Nothing changed yet")}
              </>
            )}
          </p>
          <button type="button" className="outline" onClick={() => ask(null)}>
            {t(offered.length ? "Drop the proposal" : "Close")}
          </button>
          {offered.length > 0 && (
            <button
              type="button"
              className="primary"
              disabled={busy}
              onClick={accept}
            >
              {t("Accept the proposal")}
            </button>
          )}
        </div>
      ) : (
        <Status
          count={work.length}
          blocking={blocking}
          solve={() => setTab("issues")}
          {...props}
        />
      )}
      <div className="work">
        <section aria-label={t("Whole timetable")}>
          <div className="bar">
            {toggle(
              [
                ["week", t("Week"), whole, () => setWhole(true)],
                ...dates.map(
                  (d) =>
                    [
                      d,
                      <>
                        {date(d)}
                        {badge(hard.filter((x) => x.date === d).length)}
                      </>,
                      !whole && shown[0] === d,
                      () => {
                        setWhole(false);
                        props.setDay(d);
                      },
                    ] as const,
                ),
              ],
              "Day",
            )}
            {toggle(
              (
                [
                  ["groups", "Groups"],
                  ["rooms", "Rooms"],
                  ["teachers", "Lecturers"],
                ] as const
              ).map(([id, text]) => [
                id,
                t(text),
                view === id,
                () => setView(id),
              ]),
              "Rows",
            )}
          </div>
          <div className="scroller" ref={scroller}>
            <div
              className="clock"
              style={{ width: label + dayWidth * shown.length }}
              aria-hidden="true"
            >
              {shown.flatMap((d, i) =>
                Array.from({ length: span }, (_, h) =>
                  whole && h && h !== 8 ? null : (
                    <span
                      key={d + h}
                      style={{ left: label + i * dayWidth + h * hour }}
                    >
                      {whole && !h ? date(d) : clock((from + h) * 60)}
                    </span>
                  ),
                ),
              )}
            </div>
            <div
              className={"board" + (whole ? " whole" : "")}
              ref={board}
              style={
                {
                  width: label + dayWidth * shown.length,
                  height: rows.length * tall,
                  "--hour": hour + "px",
                  "--label": label + "px",
                } as React.CSSProperties
              }
            >
              {rows.map((r, i) => (
                <div
                  key={r}
                  className={
                    "rowLine" +
                    (view === "groups" &&
                    i &&
                    r.split("/")[0] !== rows[i - 1].split("/")[0]
                      ? " year"
                      : "")
                  }
                  style={{ top: i * tall, height: tall }}
                >
                  <strong>{tn(r)}</strong>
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
                  type="button"
                  key={e.id + "-" + top}
                  data-item={e.id}
                  tabIndex={main ? 0 : -1}
                  aria-hidden={main ? undefined : true}
                  aria-pressed={e.id === chosen}
                  title={`${tn(e.name)}, ${t(e.type)}\n${e.group}, ${e.start}–${e.end}\n${tn(e.place)}, ${tn(e.teacher)}`}
                  className={
                    "tile " +
                    look(e).tone +
                    state(e) +
                    (work.some((x) => x.after.id === e.id) ? " new" : "") +
                    (offered.some((x) => x.id === e.id) ? " offered" : "") +
                    (proposal && !offered.some((x) => x.id === e.id)
                      ? " quiet"
                      : "") +
                    (fixed(e) ? " fixed" : "") +
                    (height < 40 && !whole ? " low" : "") +
                    (drag?.moving && drag.e.id === e.id ? " moved" : "")
                  }
                  style={{
                    left: x(e),
                    top,
                    height: height - 4,
                    width: wide(e),
                  }}
                  aria-disabled={
                    proposal && !offered.some((x) => x.id === e.id)
                      ? true
                      : undefined
                  }
                  onPointerDown={(ev) => !asked && grab(ev, { e }, hold(ev))}
                  onClick={() => pick(e.id)}
                  onKeyDown={(ev) => nudge(ev, e)}
                >
                  {!whole && <strong>{tn(e.name)}</strong>}
                  <span>
                    <b className="number">
                      {view === "rooms" ? e.group : look(e).number}
                    </b>
                    {!whole && view !== "rooms" && (
                      <small>{view === "groups" ? t(e.type) : e.group}</small>
                    )}
                  </span>
                  <span className="sr">
                    {`, ${tn(e.name)}, ${t(e.type)}, ${e.group}, ${date(e.date, true)} ${e.start}–${e.end}, ${tn(e.place)}, ${tn(e.teacher)}`}
                    {state(e) &&
                      ", " + t(state(e) === " clash" ? "Conflict" : "Warning")}
                  </span>
                </button>
              ))}
              {landing &&
                rows.map(
                  (r, i) =>
                    inRow(landing, r) && (
                      <i
                        key={r}
                        className={"landing" + (reason ? " bad" : "")}
                        style={{
                          left: x(landing),
                          top: i * tall,
                          height: tall - 4,
                          width: wide(landing),
                        }}
                      />
                    ),
                )}
            </div>
          </div>
        </section>
        <aside className="tray" aria-label={t("Classes and requirements")}>
          {proposal ? (
            <Offer
              {...props}
              proposal={proposal}
              chosen={chosen}
              better={asked!.better}
              left={asked!.skip}
              setBetter={(better) => ask((x) => x && { ...x, better })}
              skip={(key, on) =>
                ask(
                  (x) =>
                    x && {
                      ...x,
                      skip: on
                        ? x.skip.filter((k) => k !== key)
                        : [...x.skip, key],
                    },
                )
              }
              show={(e) => {
                props.setDay(e.date);
                choose(e.id);
              }}
            />
          ) : (
            <>
              <button
                type="button"
                className="outline ask"
                disabled={!!asked}
                onClick={propose}
              >
                {t("Arrange for me")}
              </button>
              <label className="check">
                <input
                  type="checkbox"
                  checked={weekly}
                  onChange={(ev) => setWeekly(ev.target.checked)}
                />
                {t("Also the following weeks")}
              </label>
              {selected && (
                <div ref={details}>
                  <Details
                    key={selected.e.id}
                    {...props}
                    held={selected}
                    all={all}
                    fixed={fixed(selected.e)}
                    issues={issues.filter((x) => x.ids.includes(selected.e.id))}
                    place={(there) => {
                      place(selected, there);
                      props.setDay(there.date);
                    }}
                    remove={() => remove(selected.e)}
                    open={
                      plan.some((e) => e.id === selected.e.id)
                        ? () => props.details(selected.e.id)
                        : undefined
                    }
                    close={() => choose(null)}
                  />
                </div>
              )}
              {toggle(
                [
                  [
                    "waiting",
                    <>
                      {t("To arrange")}
                      {badge(waiting.length, true)}
                    </>,
                    tab === "waiting",
                    () => setTab("waiting"),
                  ],
                  [
                    "issues",
                    <>
                      {t("Problems")}
                      {badge(issues.length, !hard.length)}
                    </>,
                    tab === "issues",
                    () => setTab("issues"),
                  ],
                  [
                    "needs",
                    t("Requirements"),
                    tab === "needs",
                    () => setTab("needs"),
                  ],
                ],
                "Classes and requirements",
                "tabs",
              )}
              {tab === "waiting" && (
                <div className="list">
                  <p>
                    {t(
                      waiting.length
                        ? "Drag a course"
                        : courses.length
                          ? "All courses arranged"
                          : "No courses yet",
                    )}
                  </p>
                  {waiting.map(({ c, all, done }) => (
                    <button
                      type="button"
                      key={c.id}
                      data-course={c.id}
                      className="card"
                      aria-pressed={-c.id === chosen}
                      onPointerDown={(ev) =>
                        grab(ev, { e: lesson(c), course: c }, 15)
                      }
                      onClick={() => pick(-c.id)}
                    >
                      <strong>{tn(c.name)}</strong>
                      <small>
                        {t(c.type)}, {c.group}, {c.length} min
                      </small>
                      <small>{tn(c.teacher)}</small>
                      <small>
                        {t("Arranged")}: {done} / {all}
                      </small>
                    </button>
                  ))}
                  {!courses.length && (
                    <button
                      type="button"
                      className="outline"
                      onClick={() => setTab("needs")}
                    >
                      {t("Enter the requirements")}
                    </button>
                  )}
                </div>
              )}
              {tab === "issues" && (
                <div className="list">
                  {!issues.length && <p>{t("No problems")}</p>}
                  {issues.map((x) => (
                    <button
                      type="button"
                      key={x.key}
                      className={"card " + (x.hard ? "clash" : "warn")}
                      onClick={() => show(x)}
                    >
                      <small>
                        {t(x.hard ? "Conflict" : "Warning")},{" "}
                        {date(x.date, true)}
                      </small>
                      <strong>{t(x.title)}</strong>
                      <small>{x.text}</small>
                    </button>
                  ))}
                </div>
              )}
              {tab === "needs" && <Requirements {...props} courses={courses} />}
            </>
          )}
        </aside>
      </div>
      {drag?.moving && (
        <Bubble
          x={drag.x}
          top={bubbleTop(drag.y)}
          bad={!!reason}
          title={
            landing
              ? `${date(landing.date, true)}, ${landing.start}–${landing.end}`
              : tn(drag.e.name)
          }
          text={
            reason ||
            (landing
              ? t("Free") + ": " + room(landing).replace(" · ", ", ")
              : t("Drag onto the board"))
          }
        />
      )}
    </div>
  );
}

/** What the solver proposes, what it could not place, and what it did not know. */
function Offer({
  proposal,
  chosen,
  better,
  left,
  setBetter,
  skip,
  show,
  setDay: _,
  date,
  t,
  tn,
}: Props & {
  proposal: Proposal;
  chosen: number | null;
  /** Whether classes without a conflict may move too. */
  better: boolean;
  /** Rows that the person took out, also while the rest is worked out. */
  left: string[];
  setBetter: (on: boolean) => void;
  /** Takes a row out of the proposal or puts it back. */
  skip: (key: string, on: boolean) => void;
  show: (e: Lesson) => void;
}) {
  const spot = (e: Lesson) =>
      `${date(e.date, true)}, ${e.start}–${e.end}, ${tn(e.place)}`,
    /** Classes at the same time and in the same room, week after week. */
    patterns = (lessons: Lesson[]) => {
      const found = new Map<string, Lesson[]>();
      for (const e of lessons) {
        const key = [new Date(e.date).getUTCDay(), e.start, e.place].join();
        found.set(key, [...(found.get(key) || []), e]);
      }
      return [...found.values()];
    };
  const time = (n: number) =>
    n < 60
      ? `${n} min`
      : `${Math.floor(n / 60)} h` + (n % 60 ? ` ${n % 60} min` : "");
  const reasons = (x: NonNullable<Row["gain"]>) => {
    const found = [
      ...x.solved.map((title) => `${t("Solves")}: ${t(title).toLowerCase()}`),
      x.gap > 0 && `${t("Shorter gaps")} ${time(x.gap)}`,
      x.late > 0 && `${t("Less after 16")} ${time(x.late)}`,
      x.days > 0 && `${t("Fewer days")}: ${x.days}`,
      x.over > 0 && t("Shorter long day"),
      x.way > 0 && `${t("Shorter walks")} ${time(x.way)}`,
    ].filter((x) => typeof x === "string");
    return found.length ? found : [t("Makes room")];
  };
  const row = (x: Row, on: boolean) => {
    const { name, type, group, teacher } = x.course || x.before[0];
    return (
      <div
        key={x.key}
        className={
          "card offer" +
          (x.missing && on ? " warn" : "") +
          (x.lessons.some((e) => e.id === chosen) ? " chosenRow" : "")
        }
      >
        <label className="check">
          <input
            type="checkbox"
            checked={!left.includes(x.key)}
            onChange={(ev) => skip(x.key, ev.target.checked)}
          />
          <strong>
            {tn(name)}, {group}
          </strong>
        </label>
        <small>
          {t(type)}, {tn(teacher)}
        </small>
        {x.before.length > 0 && (
          <small>
            {t(on ? "Moved from" : "Stays")}: {spot(x.before[0])}
            {x.before.length > 1 && ` (×${x.before.length})`}
          </small>
        )}
        {patterns(x.lessons).map((list) => (
          <button
            type="button"
            className="link"
            key={list[0].id}
            onClick={() => show(list[0])}
          >
            {spot(list[0])}
            {list.length > 1 &&
              `. ${t("Classes in total")}: ${list.length}, ${t("the last one")}: ${date(list[list.length - 1].date, true)}`}
          </button>
        ))}
        {x.gain && <p>{reasons(x.gain).join(". ")}.</p>}
        {on && x.missing > 0 && (
          <p>
            <b>
              {t("Not placed")}: {x.missing}.
            </b>{" "}
            {t(x.why)}.
          </p>
        )}
      </div>
    );
  };
  const { was, will } = proposal,
    /** Only what changes; more of something is said as well. */
    sums = (
      [
        ["Conflicts", was.conflicts, will.conflicts, String],
        ["Warnings", was.issues, will.issues, String],
        ["Gaps of all groups", was.gap, will.gap, time],
        ["Classes after 16", was.late, will.late, String],
        ["Days with classes", was.days, will.days, String],
      ] as const
    ).filter(([, a, b]) => a !== b);
  const improved = proposal.rows.filter((x) => x.gain),
    moved = proposal.rows.filter((x) => !x.course && !x.gain),
    added = proposal.rows.filter((x) => x.course);
  return (
    <div className="offers">
      <label className="check">
        <input
          type="checkbox"
          checked={better}
          onChange={(ev) => setBetter(ev.target.checked)}
        />
        {t("Move others too")}
      </label>
      {sums.length > 0 && (
        <table>
          <caption>{t("Rest of the semester")}</caption>
          <thead>
            <tr>
              <td />
              <th scope="col">{t("Now")}</th>
              <th scope="col">{t("After")}</th>
            </tr>
          </thead>
          <tbody>
            {sums.map(([name, a, b, text]) => (
              <tr key={name}>
                <th scope="row">{t(name)}</th>
                <td>{text(a)}</td>
                <td>
                  <b>{text(b)}</b>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {moved.length > 0 && <h3>{t("To solve the conflicts")}</h3>}
      {moved.map((x) => row(x, true))}
      {added.length > 0 && <h3>{t("New classes")}</h3>}
      {added.map((x) => row(x, true))}
      {improved.length > 0 && (
        <details
          key={improved.length > 4 ? "many" : "few"}
          open={improved.length < 5}
        >
          <summary>
            {t("Better places")} ({improved.length})
          </summary>
          <div className="rows">{improved.map((x) => row(x, true))}</div>
        </details>
      )}
      {proposal.skipped.length > 0 && <h3>{t("Left out by you")}</h3>}
      {proposal.skipped.map((x) => row(x, false))}
      {proposal.full && <p>{t("Draft limit")}</p>}
      <h3>{t("What was not checked")}</h3>
      <ul>
        {proposal.unknown.map((x) => (
          <li key={x.title}>
            {t(x.title)}
            {x.text && ": " + x.text}
          </li>
        ))}
      </ul>
      <details>
        <summary>{t("How it is arranged")}</summary>
        <p>{t("Solver rules")}</p>
      </details>
    </div>
  );
}

function Details({
  held: { e },
  all,
  world,
  dates,
  now,
  fixed,
  locked,
  issues,
  place,
  remove,
  open,
  close,
  date,
  t,
  tn,
}: Props & {
  held: Held;
  all: Lesson[];
  fixed: boolean;
  issues: Issue[];
  place: (e: Lesson) => void;
  remove: () => void;
  open?: () => void;
  close: () => void;
}) {
  const free = useMemo(
      () =>
        fixed
          ? []
          : suggest(
              world,
              all,
              e,
              // Weekends stay possible, but only by choosing them on the board.
              dates.filter((d) => new Date(d).getUTCDay() % 6),
              now,
            ),
      [world, all, e.id, e.date, e.start, dates.join(), fixed],
    ),
    n = people(world, e);
  return (
    <section className="chosen" aria-label={t("View details")}>
      <div className="between">
        <h3>{tn(e.name)}</h3>
        <button type="button" className="link" onClick={close}>
          {t("Close")}
        </button>
      </div>
      <p>
        {t(e.type)}, {assigned(e).join(", ")}
        {n > 0 && ` (${n})`}
        <br />
        {tn(e.teacher)}
        <br />
        {e.date
          ? `${date(e.date, true)}, ${e.start}–${e.end}`
          : t("No date yet")}
      </p>
      {issues.map((x) => (
        <p key={x.key} className={"card " + (x.hard ? "clash" : "warn")}>
          <strong>{t(x.title)}</strong>
          <small>{x.text}</small>
        </p>
      ))}
      {fixed ? (
        <p>{locked(e) || t("Past classes stay")}</p>
      ) : (
        <>
          {e.date && (
            <label>
              {t("Room")}
              <select
                value={e.place}
                onChange={(ev) => place({ ...e, place: ev.target.value })}
              >
                {[...new Set([e.place, ...world.places])].map((p) => (
                  <option key={p} value={p}>
                    {tn(p)} (
                    {t(
                      against(all, { ...e, place: p }).some((x) => x.place)
                        ? "Taken"
                        : suits(world, e, p)
                          ? "Free"
                          : "Free but unsuitable",
                    ).toLowerCase()}
                    )
                  </option>
                ))}
              </select>
            </label>
          )}
          <h4>{t("Free times without problems")}</h4>
          <div className="free">
            {free.map((x) => (
              <button
                type="button"
                key={x.date}
                className="outline"
                onClick={() => place(x)}
              >
                {date(x.date)}, {x.start}, {tn(x.place)}
              </button>
            ))}
            {!free.length && <p>{t("No free time this week")}</p>}
          </div>
        </>
      )}
      <div className="free">
        {open && (
          <button type="button" className="link" onClick={open}>
            {t("View details")}
          </button>
        )}
        {e.date && !fixed && (
          <button type="button" className="link" onClick={remove}>
            {t("Take off the timetable")}
          </button>
        )}
      </div>
    </section>
  );
}

function Requirements({
  world,
  courses,
  types,
  names,
  rows,
  saveNeeds,
  mine,
  fresh,
  older,
  t,
  tn,
}: Props & { courses: { c: Course; all: number; done: number }[] }) {
  const saved = world.needs,
    [needs, set] = useState(saved),
    dirty = JSON.stringify(needs) !== JSON.stringify(saved);
  // Somebody else's newer requirements come in unless this form was touched.
  const before = useRef(saved);
  useEffect(() => {
    if (JSON.stringify(needs) === JSON.stringify(before.current)) set(saved);
    before.current = saved;
  }, [saved]);
  const number = (
    key: string,
    text: string,
    value: number | null | undefined,
    change: (n: number | null) => void,
    max: number,
    min = 1,
  ) => (
    <label className="num" key={key}>
      <span>{text}</span>
      <input
        type="number"
        min={min}
        max={max}
        value={value ?? ""}
        placeholder="–"
        onChange={(ev) => {
          const n = Math.floor(Number(ev.target.value));
          change(ev.target.value && n > 0 ? Math.min(n, max) : null);
        }}
      />
    </label>
  );
  const nextId = () =>
    Math.max(fresh.id, ...needs.courses.map((c) => c.id + 1));
  const setCourse = (id: number, x: Partial<Course>) =>
    set({
      ...needs,
      courses: needs.courses.map((c) => (c.id === id ? { ...c, ...x } : c)),
    });
  const add = (ev: React.FormEvent<HTMLFormElement>) => {
    ev.preventDefault();
    ev.stopPropagation();
    const v = Object.fromEntries(new FormData(ev.currentTarget)) as Record<
      string,
      string
    >;
    const next = {
      ...needs,
      courses: [
        ...needs.courses,
        {
          ...fresh,
          id: nextId(),
          name: v.course,
          type: v.kind,
          group: v.for,
          teacher: v.by,
          length: Number(v.minutes),
          hours: Number(v.total),
        },
      ],
    };
    set(next);
    saveNeeds(next);
    ev.currentTarget.reset();
  };
  const choice = (name: string, text: string, list: string[], show = tn) => (
    <label>
      {t(text)}
      <select name={name} required>
        {list.map((x) => (
          <option key={x} value={x}>
            {show(x)}
          </option>
        ))}
      </select>
    </label>
  );
  return (
    <div className="needs">
      <p>
        {t("Regulations hint")}{" "}
        <a
          href="https://old.gumed.edu.pl/attachment/attachment/113815/zal_nr_1_do_u3525_tekst_jednolity.pdf"
          target="_blank"
          rel="noopener"
        >
          {t("Study regulations")}
        </a>
      </p>
      {mine && <p>{t("Needs of own years")}</p>}
      {!mine &&
        number(
          "meal",
          `${t("Meal break")}, ${mealFrom}–${mealTo} (min)`,
          needs.meal,
          (meal) => set({ ...needs, meal }),
          120,
        )}
      {!mine &&
        number(
          "unit",
          t("Teaching hour") + " (min)",
          needs.unit,
          (unit) => set({ ...needs, unit: unit || saved.unit }),
          120,
        )}
      <details open={!needs.courses.length || undefined}>
        <summary>
          {t("Hours in the semester")} ({needs.courses.length})
        </summary>
        {needs.courses.map((c) => {
          const now = courses.find((x) => x.c.id === c.id);
          return (
            <div key={c.id} className="course">
              {number(
                "hours",
                `${tn(c.name)}, ${t(c.type).toLowerCase()}, ${c.group}`,
                c.hours,
                (hours) => setCourse(c.id, { hours: hours || c.hours }),
                2000,
              )}
              <div className="between">
                <small>
                  {now && `${t("Arranged")}: ${now.done} / ${now.all}`}
                </small>
                <button
                  type="button"
                  className="link"
                  aria-label={`${t("Remove")}: ${tn(c.name)}, ${c.group}`}
                  onClick={() =>
                    set({
                      ...needs,
                      courses: needs.courses.filter((x) => x.id !== c.id),
                    })
                  }
                >
                  {t("Remove")}
                </button>
              </div>
            </div>
          );
        })}
        {!needs.courses.length && older.length > 0 && (
          <button
            type="button"
            className="outline"
            onClick={() =>
              set({
                ...needs,
                courses: older.map((c, i) => ({
                  ...c,
                  ...fresh,
                  id: fresh.id + i,
                })),
              })
            }
          >
            {t("Take courses of last year")} ({older.length})
          </button>
        )}
        <form className="addCourse" onSubmit={add}>
          <h4>{t("Add a course")}</h4>
          {choice("course", "Name", names)}
          {choice("kind", "Type", types, t)}
          {choice(
            "for",
            "Group",
            rows.groups.filter((g) => !mine || mine(g)),
          )}
          {choice("by", "Lecturer", rows.teachers)}
          <label>
            {t("Length of one class")}
            <input
              name="minutes"
              type="number"
              min={15}
              max={600}
              step={15}
              defaultValue={90}
              required
            />
          </label>
          <label>
            {t("Hours in the semester")}
            <input name="total" type="number" min={1} max={2000} required />
          </label>
          <button className="outline">{t("Add")}</button>
        </form>
      </details>
      <details>
        <summary>{t("People in groups")}</summary>
        {world.leaves
          .filter((g) => !mine || mine(g))
          .map((g) =>
            number(
              g,
              g,
              needs.groups[g],
              (n) => {
                const { [g]: _, ...rest } = needs.groups;
                set({ ...needs, groups: n ? { ...rest, [g]: n } : rest });
              },
              999,
            ),
          )}
      </details>
      <details hidden={!!mine}>
        <summary>{t("Seats and types of rooms")}</summary>
        {world.places.map((p) => (
          <div key={p} className="course">
            {number(
              p,
              tn(p),
              needs.seats[p]?.seats,
              (n) =>
                set({
                  ...needs,
                  seats: {
                    ...needs.seats,
                    [p]: { ...needs.seats[p], seats: n || undefined },
                  },
                }),
              2000,
            )}
            <select
              aria-label={`${t("Type")}: ${tn(p)}`}
              value={needs.seats[p]?.type || ""}
              onChange={(ev) =>
                set({
                  ...needs,
                  seats: {
                    ...needs.seats,
                    [p]: {
                      ...needs.seats[p],
                      type: ev.target.value || undefined,
                    },
                  },
                })
              }
            >
              <option value="">{t("For any classes")}</option>
              {types.map((x) => (
                <option key={x} value={x}>
                  {t(x)}
                </option>
              ))}
            </select>
          </div>
        ))}
      </details>
      <button
        type="button"
        className="primary"
        disabled={!dirty}
        onClick={() => saveNeeds(needs)}
      >
        {t("Save the requirements")}
      </button>
    </div>
  );
}
