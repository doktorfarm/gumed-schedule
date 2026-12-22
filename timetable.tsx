import type { ReactNode } from "react";
import type { Lesson } from "./domain";
import type { Translate } from "./ui";
export type Look = { number: string; place: string; tone: string };
type Column = { date: string; heading?: ReactNode; items: Lesson[] };
type Props = {
  columns: Column[];
  today: string;
  clock: string;
  compact?: boolean;
  movable?: boolean;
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
  look,
  badges,
  detail,
  open,
  t,
}: Props) {
  const all = columns.flatMap((c) => c.items),
    timed = all.filter((e) => !e.async);
  const first = timed.length
      ? Math.floor(Math.min(...timed.map((e) => minutes(e.start))) / 60)
      : 8,
    last = timed.length
      ? Math.ceil(Math.max(...timed.map((e) => minutes(e.end))) / 60)
      : 16;
  const offset = (v: string) =>
    `calc(var(--hour) * ${(minutes(v) - first * 60) / 60})`;
  const block = (e: Lesson, style?: React.CSSProperties) => {
    const l = look(e);
    return (
      <button
        type="button"
        key={e.id}
        data-a={"event:" + e.id}
        draggable={movable}
        className={
          "event block " +
          l.tone +
          (e.cancelled ? " off" : "") +
          (!e.async &&
          !e.cancelled &&
          e.date === today &&
          e.start <= clock &&
          e.end > clock
            ? " running"
            : "") +
          (e.date + "T" + e.end <= today + "T" + clock ? " past" : "")
        }
        style={style}
        onClick={() => open("event:" + e.id)}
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
  return (
    <div className={compact ? "timetable compact" : "timetable"}>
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
      {timed.length > 0 && (
        <div
          className="timetableBody"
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
          {columns.map((c) => (
            <div
              key={c.date}
              data-drop={c.date}
              className={c.date === today ? "column now" : "column"}
            >
              {lanes(c.items.filter((e) => !e.async)).map(({ e, lane, of }) =>
                block(e, {
                  top: offset(e.start),
                  height: `calc(var(--hour) * ${(minutes(e.end) - minutes(e.start)) / 60} - 4px)`,
                  left: `${(100 * lane) / of}%`,
                  width: `calc(${100 / of}% - 4px)`,
                }),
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
    </div>
  );
}
