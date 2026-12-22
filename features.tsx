import { nodes, type Field, type Button, type Translate } from "./ui";
import type { ReactNode } from "react";
import type { CampusData, Lesson } from "./domain";
type Resources = {
  db: CampusData;
  places: string[];
  rooms: string[];
  field: Field;
  btn: Button;
  t: Translate;
  role: number;
};
export function directory({
  db,
  places,
  rooms,
  field,
  btn,
  t,
  role,
}: Resources) {
  const meta = (
    i: number,
  ): Partial<NonNullable<CampusData["locations"]>[number]> =>
    db.locations?.[i] || {};
  const roomNumber = (i: number) => meta(i).number || rooms[i] || "—";
  const label = (i: number) =>
    places[i]
      ? places[i] + " · " + t("Room") + " " + roomNumber(i)
      : t("Unknown");
  function details(i: number) {
    const l = meta(i),
      address = l.address ? encodeURIComponent(l.address) : "";
    return (
      <>
        <h3>Demo · {label(i)}</h3>
        {nodes(
          [
            ["Address", l.address],
            ["Entrance", l.entrance || t("Main")],
            ["Floor", l.floor || rooms[i]?.[0]],
            ["Access", l.access || t("Unknown")],
            ["Direction", l.notes],
          ].map(([k, v]) => (
            <p>
              {t(k!)}
              {" · "}
              {v || t("Unknown")}
            </p>
          )),
        )}
        {address && l.verified ? (
          <p>
            <a
              target="_blank"
              rel="noopener"
              href={`https://maps.apple.com/?q=${address}`}
            >
              Apple Maps
            </a>{" "}
            ·{" "}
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
        {field("Name", places[i] || "", "text", { readOnly: !!places[i] })}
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
                ] as Exclude<keyof typeof l, "verified">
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
  return { details, form, label };
}
export function lookup(
  items: Lesson[],
  places: string[],
  loc: ReturnType<typeof directory>,
  query: string,
  t: Translate,
  btn: Button,
) {
  const hit = (value: unknown) =>
    String(value)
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
  const event = (e: Lesson) =>
    btn("event:" + e.id, e.name + " · " + e.date + " · " + e.start, "row");
  const distinct = (k: "name" | "teacher") =>
    [...new Set(items.map((x) => x[k]))].filter(hit).map((x) => (
      <details>
        <summary>{x}</summary>
        {nodes(items.filter((e) => e[k] === x).map(event))}
      </details>
    ));
  return nodes([
    section("Name", distinct("name")),
    section("Lecturer", distinct("teacher")),
    section(
      "Schedule",
      items
        .filter((e) => hit([e.name, e.teacher, e.date, e.place, e.group]))
        .map(event),
    ),
    section(
      "Elective courses",
      items.filter((e) => e.type === "Elective" && hit(e.name)).map(event),
    ),
    section(
      "Campus",
      places
        .map((_, i) =>
          hit(loc.label(i)) ? btn("place:" + i, loc.label(i), "row") : "",
        )
        .filter(Boolean),
    ),
  ]);
}
