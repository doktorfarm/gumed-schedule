import { nodes, type Field, type Button, type Translate } from "./ui";
import { bothNames } from "./lang";
import { buildings } from "./demo";
import type { ReactNode } from "react";
import type { CampusData, Lesson } from "./domain";
type Resources = {
  db: CampusData;
  places: string[];
  rooms: string[];
  field: Field;
  btn: Button;
  t: Translate;
  tn: Translate;
  role: number;
};
export function directory({
  db,
  places,
  rooms,
  field,
  btn,
  t,
  tn,
  role,
}: Resources) {
  /** What an administrator entered, else the known address of the building. */
  const meta = (
    i: number,
  ): Partial<NonNullable<CampusData["locations"]>[number]> & {
    building?: string;
    at?: [number, number];
  } => {
    const saved = db.locations?.[i],
      known = buildings[i];
    if (!known || (saved?.address && saved.address !== known.address))
      return saved || {};
    return {
      ...saved,
      ...known,
      verified: saved?.address ? saved.verified : true,
    };
  };
  const roomNumber = (i: number) => meta(i).number || rooms[i] || "—";
  const floor = (i: number) => meta(i).floor || rooms[i]?.[0] || "";
  const label = (i: number) =>
    places[i]
      ? tn(places[i]) + " · " + t("Room") + " " + roomNumber(i)
      : t("Unknown");
  function details(i: number) {
    const l = meta(i),
      // Two buildings can share an address, so the map also gets the name.
      address = l.address
        ? encodeURIComponent(
            [l.building && tn(l.building), l.address]
              .filter(Boolean)
              .join(", "),
          )
        : "";
    return (
      <>
        <h3>{label(i).replace(" · ", ", ")}</h3>
        <dl>
          {(
            [
              ["Building", l.building && tn(l.building)],
              ["Address", l.address || t("No address yet")],
              ["Entrance", l.entrance],
              ["Floor", floor(i)],
              ["Access", l.access],
              ["Direction", l.notes],
            ] as const
          )
            .filter(([, v]) => v)
            .map(([k, v]) => (
              <div key={k}>
                <dt>{t(k)}</dt>
                <dd>{v}</dd>
              </div>
            ))}
        </dl>
        {address && l.verified ? (
          <p>
            <a
              target="_blank"
              rel="noopener"
              href={`https://maps.apple.com/?q=${address}`}
            >
              Apple Maps
            </a>{" "}
            <a
              target="_blank"
              rel="noopener"
              href={`https://www.google.com/maps/search/?api=1&query=${address}`}
            >
              Google Maps
            </a>
          </p>
        ) : (
          ""
        )}
        {role === 2 ? btn("locationEdit:" + i, t("Edit"), "outline") : ""}
      </>
    );
  }
  function form(i: number) {
    const l = meta(i);
    return (
      <form id="location" data-index={`${i}`} className="form">
        {field("Name", tn(places[i] || ""), "text", { readOnly: !!places[i] })}
        {field("Room", l.number || rooms[i] || "", "text", {
          readOnly: !!places[i],
        })}
        {nodes(
          ["Address", "Entrance", "Floor", "Access", "Direction"].map((k, j) =>
            field(
              k,
              l[
                ["address", "entrance", "floor", "access", "notes"][
                  j
                ] as Exclude<keyof typeof l, "verified" | "at">
              ] || "",
              "text",
              { required: false },
            ),
          ),
        )}
        <label>
          <input type="checkbox" name="verified" defaultChecked={l.verified} />
          {t("Verified address")}
        </label>
        <button className="primary">{t("Save")}</button>
      </form>
    );
  }
  return { meta, details, form, label, floor, number: roomNumber };
}
export function lookup(
  items: Lesson[],
  places: string[],
  loc: ReturnType<typeof directory>,
  query: string,
  t: Translate,
  tn: Translate,
  btn: Button,
  day: (date: string) => string,
  stamp: string,
) {
  const hit = (value: string) =>
    bothNames(value)
      .join(" ")
      .toLocaleLowerCase()
      .includes(query.trim().toLocaleLowerCase());
  const section = (name: string, rows: ReactNode[]) =>
    rows.length ? (
      <>
        <h3>{t(name)}</h3>
        {nodes(rows)}
      </>
    ) : (
      ""
    );
  // What is still ahead comes first; the past starts with the latest class.
  const gone = (e: Lesson) => e.date + "T" + e.end <= stamp;
  const when = (e: Lesson) => e.date + e.start;
  const inOrder = (list: Lesson[]) => {
    const ahead = list.filter((e) => !gone(e));
    const past = list.filter(gone);
    ahead.sort((a, b) => when(a).localeCompare(when(b)));
    past.sort((a, b) => when(b).localeCompare(when(a)));
    return [
      ...ahead.map(event),
      past.length > 0 && <h4>{t("Past classes")}</h4>,
      ...past.map(event),
    ];
  };
  const event = (e: Lesson) =>
    btn(
      "event:" + e.id,
      <>
        <strong>{tn(e.name)}</strong>
        <small>
          {day(e.date)}, {e.start}, {tn(e.place)}
        </small>
      </>,
      "row pick",
    );
  const distinct = (k: "name" | "teacher") =>
    [...new Set(items.map((x) => x[k]))].filter(hit).map((x) => (
      <details>
        <summary>{tn(x)}</summary>
        {nodes(inOrder(items.filter((e) => e[k] === x)))}
      </details>
    ));
  return nodes([
    section("Name", distinct("name")),
    section("Lecturer", distinct("teacher")),
    section(
      "Schedule",
      inOrder(
        items.filter((e) =>
          [e.name, e.teacher, e.date, e.place, e.group].some(hit),
        ),
      ).filter(Boolean),
    ),
    section(
      "Elective courses",
      inOrder(items.filter((e) => e.type === "Elective" && hit(e.name))).filter(
        Boolean,
      ),
    ),
    section(
      "Campus",
      places
        .map((_, i) =>
          hit(loc.label(i)) || hit(places[i])
            ? btn("place:" + i, loc.label(i).replace(" · ", ", "), "row pick")
            : "",
        )
        .filter(Boolean),
    ),
  ]);
}
