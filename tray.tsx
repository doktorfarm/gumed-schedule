import type { ReactNode } from "react";
import type { Lesson } from "./domain";
import type { Translate } from "./ui";
/** Something that still needs a place in the timetable. */
export type Task = {
  key: string;
  title: string;
  lines: string[];
  /** With a class the card can be dragged onto the calendar. */
  e?: Lesson;
  tone?: string;
  open: () => void;
  drop?: () => void;
};
export type Tasks = {
  conflicts: Task[];
  roomless: Task[];
  aside: Task[];
};
const most = 6;
/** Next to the calendar: what waits, ready to be dragged onto it. */
export function Tray({
  tasks,
  grab,
  over,
  close,
  icon,
  t,
}: {
  tasks: Tasks;
  grab: (ev: React.PointerEvent, e: Lesson, name: string) => void;
  /** Whether a class is held above this panel. */
  over: boolean;
  close: () => void;
  icon: (name: string) => ReactNode;
  t: Translate;
}) {
  const group = (
    key: keyof Tasks,
    title: string,
    none: string,
    style: string,
  ) => (
    <details open data-group={key}>
      <summary>
        {t(title)} <b className={"badge " + style}>{tasks[key].length}</b>
      </summary>
      {!tasks[key].length && <p>{t(none)}</p>}
      {tasks[key].slice(0, most).map((x) => (
        <div className="trayItem" key={x.key}>
          <button
            type="button"
            className={"card " + (x.tone || "") + (x.e ? " held" : "")}
            onPointerDown={x.e && ((ev) => grab(ev, x.e!, x.title))}
            onClick={x.open}
          >
            <strong>{x.title}</strong>
            {x.lines.map((line) => (
              <small key={line}>{line}</small>
            ))}
          </button>
          {x.drop && (
            <button
              type="button"
              className="drop"
              aria-label={`${t("Remove")}: ${x.title}`}
              onClick={x.drop}
            >
              {icon("X")}
            </button>
          )}
        </div>
      ))}
      {tasks[key].length > most && (
        <p>
          {t("And more")}: {tasks[key].length - most}
        </p>
      )}
    </details>
  );
  return (
    <aside className={"tray" + (over ? " over" : "")} aria-label={t("Waiting")}>
      <div className="between">
        <h3>{t("Waiting")}</h3>
        <button type="button" className="link" onClick={close}>
          {t("Hide")}
        </button>
      </div>
      {group(
        "conflicts",
        "In conflict",
        "No conflicts ahead",
        tasks.conflicts.length ? "" : "quiet",
      )}
      {group("roomless", "Without a room", "Every class has a room", "quiet")}
      {group("aside", "To move", "Drop here to move later", "quiet")}
    </aside>
  );
}
