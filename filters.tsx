import type { ReactNode } from "react";
import type { Translate } from "./ui";
export type Kind = "place" | "teacher" | "group";
export const kinds: Kind[] = ["place", "teacher", "group"];
const titles = { place: "Rooms", teacher: "Lecturers", group: "Groups" };
/** Rooms, lecturers and groups as a list of calendars: a tick shows one, and
    one of the three lists also gives the classes their colours. */
export function Calendars({
  lists,
  hidden,
  colours,
  tone,
  name,
  only,
  change,
  paint,
  t,
}: {
  lists: Record<Kind, string[]>;
  hidden: Record<Kind, string[]>;
  colours: Kind;
  tone: (kind: Kind, value: string) => string;
  name: (kind: Kind, value: string) => ReactNode;
  only: (kind: Kind, value: string) => void;
  change: (kind: Kind, hidden: string[]) => void;
  paint: (kind: Kind) => void;
  t: Translate;
}) {
  return (
    // Its boxes are not the filters that the page listens to.
    <div className="calendars" onChange={(ev) => ev.stopPropagation()}>
      {kinds.map((kind) => {
        const off = lists[kind].filter((x) => hidden[kind].includes(x));
        return (
          <fieldset key={kind} data-kind={kind}>
            <legend>{t(titles[kind])}</legend>
            <label className="check whole">
              <input
                type="checkbox"
                checked={!off.length}
                ref={(box) => {
                  if (box)
                    box.indeterminate =
                      off.length > 0 && off.length < lists[kind].length;
                }}
                onChange={() => change(kind, off.length ? [] : lists[kind])}
              />
              {t("All")}
            </label>
            <div className="calendarList">
              {lists[kind].map((x) => (
                <div
                  key={x}
                  className={
                    "calendarRow " +
                    (colours === kind ? tone(kind, x) : "toneNone")
                  }
                >
                  <label className="check">
                    <input
                      type="checkbox"
                      value={x}
                      checked={!off.includes(x)}
                      onChange={() =>
                        change(
                          kind,
                          off.includes(x)
                            ? off.filter((y) => y !== x)
                            : [...off, x],
                        )
                      }
                    />
                    <span>{name(kind, x)}</span>
                  </label>
                  <button
                    type="button"
                    className="link"
                    onClick={() => only(kind, x)}
                  >
                    {t("Only")}
                    <span className="sr"> {name(kind, x)}</span>
                  </button>
                </div>
              ))}
            </div>
          </fieldset>
        );
      })}
      <div className="colours">
        <span id="colours">{t("Colours by")}</span>
        <div className="switch" role="group" aria-labelledby="colours">
          {kinds.map((kind) => (
            <button
              type="button"
              key={kind}
              aria-pressed={colours === kind}
              className={colours === kind ? "active" : ""}
              onClick={() => paint(kind)}
            >
              {t(titles[kind])}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
