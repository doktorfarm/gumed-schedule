import { useMemo, useRef, type ReactNode } from "react";
import { clock as timeOf, fixed, length, step, taken } from "./arrange";
import { Bubble, useDrag } from "./drag";
import type { Lesson } from "./domain";
import type { Translate } from "./ui";
export type Look = { number: string; place: string; tone: string };
type Column = { date: string; heading?: ReactNode; items: Lesson[] };
/** Moving classes with the mouse, for the person who arranges the timetable. */
export type Moving = {
  /** The whole timetable, also the classes that the filters hide. */
  all: Lesson[];
  now: string;
  why: (there: Lesson) => string;
  place: (there: Lesson) => void;
  room: (e: Lesson) => string;
  date: (d: string) => string;
  /** Classes with unsaved changes; true when they collide. */
  changed: Map<number, boolean>;
  /** Gives a class without a room one that is free then. */
  fit: (there: Lesson) => Lesson;
  /** The panel next to the timetable. A class let go over it waits there. */
  tray?: (
    grab: (ev: React.PointerEvent, e: Lesson, name: string) => void,
    over: boolean,
  ) => ReactNode;
  aside: (e: Lesson) => void;
  /** Why this person may not move a class; empty when they may. */
  locked?: (e: Lesson) => string;
};
type Props = {
  columns: Column[];
  today: string;
  clock: string;
  compact?: boolean;
  movable?: boolean;
  moving?: Moving;
  look: (e: Lesson) => Look;
  badges: (e: Lesson) => ReactNode;
  detail: (e: Lesson) => string;
  open: (action: string) => void;
  t: Translate;
};
export const minutes = (v: string) =>
  Number(v.slice(0, 2)) * 60 + Number(v.slice(3));

/** Puts classes that overlap in time next to each other. */
export function lanes(items: Lesson[]) {
  const placed: { e: Lesson; lane: number; of: number }[] = [];
  let group: typeof placed = [],
    ends: string[] = [];
  const close = () => {
    for (const x of group) x.of = ends.length;
    group = [];
    ends = [];
  };
  for (const e of [...items].sort((a, b) => a.start.localeCompare(b.start))) {
    if (ends.every((end) => end <= e.start)) close();
    let lane = ends.findIndex((end) => end <= e.start);
    if (lane < 0) lane = ends.length;
    ends[lane] = e.end;
    const item = { e, lane, of: 1 };
    group.push(item);
    placed.push(item);
  }
  close();
  return placed;
}

/** Hours at which nothing is planned as a rule, from Monday to Friday. */
const opening = 480,
  closing = 1200;
/** The parts of a day that are over or outside the usual hours, in minutes. */
function idle(date: string, today: string, clock: string) {
  if (date < today || [0, 6].includes(new Date(date + "T12:00").getDay()))
    return [[0, 1440]];
  const gone = date === today ? minutes(clock) : 0;
  return [
    [0, Math.max(opening, gone)],
    [Math.max(closing, gone), 1440],
  ];
}

/** Room number set like the plate next to a door, in the building's colour. */
export function Plate({ look, big }: { look: Look; big?: boolean }) {
  return (
    <span
      className={
        "plate " +
        look.tone +
        (big ? " big" : "") +
        (look.number.length > 4 ? " long" : "")
      }
    >
      {look.number}
    </span>
  );
}

/** One or more days drawn to scale, so breaks and long classes are visible. */
export function Timetable({
  columns,
  today,
  clock,
  compact,
  movable,
  moving,
  look,
  badges,
  detail,
  open,
  t,
}: Props) {
  const all = columns.flatMap((c) => c.items),
    timed = all.filter((e) => !e.async);
  // A class can be moved to an hour at which nothing takes place yet.
  const first = Math.floor(
      Math.min(
        ...timed.map((e) => minutes(e.start)),
        ...(moving || !timed.length ? [opening] : []),
      ) / 60,
    ),
    last = Math.ceil(
      Math.max(
        ...timed.map((e) => minutes(e.end)),
        ...(moving ? [closing] : timed.length ? [] : [960]),
      ) / 60,
    );
  const body = useRef<HTMLDivElement>(null);
  const perMinute = () =>
    body.current!.getBoundingClientRect().height / (last - first) / 60;
  /** Where the held class would land, or null outside the days. */
  const target = (d: { e: Lesson; x: number; y: number; hold: number }) => {
    const box = body.current!.getBoundingClientRect(),
      column = [
        ...body.current!.querySelectorAll<HTMLElement>("[data-drop]"),
      ].find((c) => {
        const { left, right } = c.getBoundingClientRect();
        return d.x >= left && d.x < right;
      });
    if (column && d.y >= box.top && d.y <= box.bottom) {
      const wanted = first * 60 + (d.y - box.top) / perMinute() - d.hold,
        start = Math.min(
          last * 60 - length(d.e),
          Math.max(first * 60, Math.round(wanted / step) * step),
        );
      return moving!.fit({
        ...d.e,
        date: column.dataset.drop!,
        start: timeOf(start),
        end: timeOf(start + length(d.e)),
      });
    }
    // Another day in the strip above: the same time on that day.
    const day = document
      .elementFromPoint(d.x, d.y)
      ?.closest<HTMLElement>('[data-a^="date:"]');
    // Something without a time needs an hour as well.
    return day && d.e.date ? { ...d.e, date: day.dataset.a!.slice(5) } : null;
  };
  const overTray = (d: { x: number; y: number }) =>
    !!document.elementFromPoint(d.x, d.y)?.closest(".tray");
  /** Why a class stays where it is; empty when it can be moved. */
  const stays = (e: Lesson) =>
    fixed(e, moving!.now) ? t("Past classes stay") : moving!.locked?.(e) || "";
  const { drag, grab, dropped } = useDrag<{
    e: Lesson;
    name: string;
    waiting?: boolean;
  }>((d) => {
    if (overTray(d)) {
      if (moving && !d.waiting && !stays(d.e)) moving.aside(d.e);
      return;
    }
    const there = moving && !stays(d.e) ? target(d) : null;
    if (
      there &&
      there.date + "T" + there.start > moving!.now &&
      (there.date !== d.e.date || there.start !== d.e.start)
    )
      moving!.place(there);
  });
  const held = moving && drag?.moving ? drag : null,
    stuck = !!held && !!stays(held.e),
    over = !!held && !stuck && !held.waiting && overTray(held),
    landing = held && !stuck && !over ? target(held) : null,
    reason = stuck ? stays(held!.e) : landing ? moving!.why(landing) : "";
  /** Times at which the held class would collide, shown before the drop. */
  const busy = useMemo(
    () =>
      held && !stuck
        ? columns.map((c) =>
            taken(
              moving!.all,
              held.e,
              c.date,
              first * 60,
              last * 60,
              moving!.now,
            ),
          )
        : [],
    [held?.e, stuck],
  );
  const offset = (v: string) =>
    `calc(var(--hour) * ${(minutes(v) - first * 60) / 60})`;
  const block = (e: Lesson, style?: React.CSSProperties, shared = false) => {
    const l = look(e),
      mine = !!moving && !e.async && !e.cancelled;
    return (
      <button
        type="button"
        key={e.id}
        data-a={"event:" + e.id}
        draggable={movable && !mine}
        className={
          "event block " +
          l.tone +
          (shared ? " shared" : "") +
          (e.cancelled ? " off" : "") +
          (!e.async &&
          !e.cancelled &&
          e.date === today &&
          e.start <= clock &&
          e.end > clock
            ? " running"
            : "") +
          (e.date + "T" + e.end <= today + "T" + clock ? " past" : "") +
          (mine ? (stays(e) ? " fixed" : " movable") : "") +
          (moving?.changed.has(e.id) ? " changed" : "") +
          (moving?.changed.get(e.id) ? " clash" : "") +
          (held?.e.id === e.id ? " moved" : "")
        }
        style={style}
        title={compact ? [e.name, detail(e)].join("\n") : undefined}
        onPointerDown={
          mine
            ? (ev) =>
                grab(
                  ev,
                  // The rules compare the stored names, not the shown ones.
                  {
                    e: moving!.all.find((x) => x.id === e.id)!,
                    name: e.name,
                  },
                  (ev.clientY - ev.currentTarget.getBoundingClientRect().top) /
                    perMinute(),
                )
            : undefined
        }
        onClick={() => dropped.current || open("event:" + e.id)}
      >
        <Plate look={l} />
        <span className="blockText">
          <strong>{e.name}</strong>
          <small>
            {e.async ? t("Asynchronous") : e.start + " – " + e.end}
            {compact ? "" : <span>{detail(e)}</span>}
          </small>
        </span>
        <span className="labels">{badges(e)}</span>
      </button>
    );
  };
  const table = (
    <div
      className={
        "timetable" + (compact ? " compact" : "") + (held ? " dragging" : "")
      }
    >
      {columns.some((c) => c.heading) && (
        <div className="timetableHead">
          <span />
          {columns.map((c) => (
            <div key={c.date}>{c.heading}</div>
          ))}
        </div>
      )}
      {all.length > timed.length && (
        <div className="timetableHead flexible">
          <span />
          {columns.map((c) => (
            <div key={c.date}>
              {c.items.filter((e) => e.async).map((e) => block(e))}
            </div>
          ))}
        </div>
      )}
      {(timed.length > 0 || moving) && (
        <div
          className="timetableBody"
          ref={body}
          style={{ height: `calc(var(--hour) * ${last - first})` }}
        >
          <div className="hours" aria-hidden="true">
            {Array.from({ length: last - first + 1 }, (_, i) => (
              <span key={i} style={{ top: `calc(var(--hour) * ${i})` }}>
                {String(first + i).padStart(2, "0")}:00
              </span>
            ))}
          </div>
          {/* In a week the time stands on the axis, clear of other days. */}
          {compact &&
            columns.some((c) => c.date === today) &&
            minutes(clock) >= first * 60 &&
            minutes(clock) <= last * 60 && (
              <b className="nowTime" style={{ top: offset(clock) }}>
                {clock}
              </b>
            )}
          {columns.map((c, i) => (
            <div
              key={c.date}
              data-drop={c.date}
              className={c.date === today ? "column now" : "column"}
            >
              {idle(c.date, today, clock).map(([from, to]) => {
                const top = Math.max(from, first * 60),
                  end = Math.min(to, last * 60);
                return (
                  end > top && (
                    <i
                      key={from}
                      className="idle"
                      style={{
                        top: `calc(var(--hour) * ${top / 60 - first})`,
                        height: `calc(var(--hour) * ${(end - top) / 60})`,
                      }}
                    />
                  )
                );
              })}
              {busy[i]?.map((x) => (
                <i
                  key={x.start}
                  className="taken"
                  style={{
                    top: offset(timeOf(x.start)),
                    height: `calc(var(--hour) * ${(x.end - x.start) / 60})`,
                  }}
                />
              ))}
              {landing?.date === c.date && (
                <i
                  className={"landing" + (reason ? " bad" : "")}
                  style={{
                    top: offset(landing.start),
                    height: `calc(var(--hour) * ${length(landing) / 60} - 4px)`,
                  }}
                />
              )}
              {lanes(c.items.filter((e) => !e.async)).map(({ e, lane, of }) =>
                block(
                  e,
                  {
                    top: offset(e.start),
                    height: `calc(var(--hour) * ${(minutes(e.end) - minutes(e.start)) / 60} - 4px)`,
                    left: `${(100 * lane) / of}%`,
                    width: `calc(${100 / of}% - 4px)`,
                  },
                  of > 1,
                ),
              )}
              {c.date === today &&
                minutes(clock) >= first * 60 &&
                minutes(clock) <= last * 60 && (
                  <i className="nowLine" style={{ top: offset(clock) }}>
                    {!compact && <b>{clock}</b>}
                  </i>
                )}
            </div>
          ))}
        </div>
      )}
      {held && (
        <Bubble
          x={held.x}
          top={held.y + 24}
          bad={!!reason}
          title={
            landing
              ? `${moving!.date(landing.date)}, ${landing.start}–${landing.end}`
              : held.name
          }
          text={
            reason ||
            (landing
              ? t("Free") + ": " + moving!.room(landing).replace(" · ", ", ")
              : t(over ? "Drop here to move later" : "Drag onto the board"))
          }
        />
      )}
    </div>
  );
  if (!moving?.tray) return table;
  return (
    <div className="planner">
      {table}
      <div
        className={"arrange" + (held ? " dragging" : "")}
        // Letting go of a card is not a click on it.
        onClickCapture={(ev) => dropped.current && ev.stopPropagation()}
      >
        {moving.tray(
          (ev, e, name) => grab(ev, { e, name, waiting: true }, 15),
          over,
        )}
      </div>
    </div>
  );
}
