export function directory({ db, places, rooms, field, btn, t, esc, role }) {
  const meta = (i) => db.locations?.[i] || {};
  const roomNumber = (i) => meta(i).number || rooms[i] || "—";
  const label = (i) => places[i] + " · " + t("Room") + " " + roomNumber(i);
  function details(i) {
    const l = meta(i),
      address = l.address ? encodeURIComponent(l.address) : "";
    return `<h3>Demo · ${esc(label(i))}</h3>
 ${[
   ["Address", l.address],
   ["Entrance", l.entrance || t("Main")],
   ["Floor", l.floor || rooms[i]?.[0]],
   ["Access", l.access || t("Unknown")],
   ["Direction", l.notes],
 ]
   .map(([k, v]) => "<p>" + t(k) + " · " + esc(v || t("Unknown")) + "</p>")
   .join("")}
 ${address && l.verified ? `<p><a target="_blank" rel="noopener" href="https://maps.apple.com/?q=${address}">Apple Maps</a> · <a target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=${address}">Google Maps</a></p>` : ""}
 ${role === 2 ? btn("locationEdit:" + i, t("Edit"), "outline") : ""}`;
  }
  function form(i) {
    const l = meta(i);
    return `<form id="location" data-index="${i}" class="form">${field("Name", places[i] || "", "text", places[i] ? "readonly" : "required")}
 ${field("Room", l.number || rooms[i] || "", "text", places[i] ? "readonly" : "required")}
 ${["Address", "Entrance", "Floor", "Access", "Direction"].map((k, j) => field(k, l[["address", "entrance", "floor", "access", "notes"][j]] || "", "text", "")).join("")}
 <label><input type="checkbox" name="verified" ${l.verified ? "checked" : ""}>${t("Verified address")}</label>
 <button class="primary">${t("Save")}</button></form>`;
  }
  return { details, form, label };
}
export function lookup(items, places, loc, query, t, btn, esc) {
  const hit = (value) =>
    String(value)
      .toLocaleLowerCase()
      .includes(query.trim().toLocaleLowerCase());
  const section = (name, rows) =>
    rows.length ? "<h3>" + t(name) + "</h3>" + rows.join("") : "";
  const event = (e) =>
    btn("event:" + e.id, esc(e.name + " · " + e.date + " · " + e.start), "row");
  const distinct = (k) =>
    [...new Set(items.map((x) => x[k]))].filter(hit).map(
      (x) =>
        "<details><summary>" +
        esc(x) +
        "</summary>" +
        items
          .filter((e) => e[k] === x)
          .map(event)
          .join("") +
        "</details>",
    );
  return (
    section("Name", distinct("name")) +
    section("Lecturer", distinct("teacher")) +
    section(
      "Schedule",
      items
        .filter((e) => hit([e.name, e.teacher, e.date, e.place, e.group]))
        .map(event),
    ) +
    section(
      "Elective courses",
      items.filter((e) => e.type === "Elective" && hit(e.name)).map(event),
    ) +
    section(
      "Campus",
      places
        .map((_, i) =>
          hit(loc.label(i)) ? btn("place:" + i, esc(loc.label(i)), "row") : "",
        )
        .filter(Boolean),
    )
  );
}
