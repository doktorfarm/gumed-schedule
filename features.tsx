import { nodes, type Field, type Button, type Translate } from "./ui";
import { bothNames } from "./lang";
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
  const meta = (
    i: number,
  ): Partial<NonNullable<CampusData["locations"]>[number]> =>
    db.locations?.[i] || {};
  const roomNumber = (i: number) => meta(i).number || rooms[i] || "—";
  const floor = (i: number) => meta(i).floor || rooms[i]?.[0] || "";
  const label = (i: number) =>
    places[i]
      ? tn(places[i]) + " · " + t("Room") + " " + roomNumber(i)
      : t("Unknown");
  function details(i: number) {
    const l = meta(i),
      address = l.address ? encodeURIComponent(l.address) : "";
    return (
      <>
        <h3>{label(i).replace(" · ", ", ")}</h3>
        <dl>
          {(
            [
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
  return { details, form, label, floor, number: roomNumber };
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
        {nodes(items.filter((e) => e[k] === x).map(event))}
      </details>
    ));
  return nodes([
    section("Name", distinct("name")),
    section("Lecturer", distinct("teacher")),
    section(
      "Schedule",
      items
        .filter((e) => [e.name, e.teacher, e.date, e.place, e.group].some(hit))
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
          hit(loc.label(i)) || hit(places[i])
            ? btn("place:" + i, loc.label(i).replace(" · ", ", "), "row pick")
            : "",
        )
        .filter(Boolean),
    ),
  ]);
}
