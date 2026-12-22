import { initialLanguage, LanguageSwitch } from "./LanguageSwitch";
import "./dashboard.css";
import { Companion, Route } from "./companion";
import {
  iso,
  dt,
  add,
  range,
  monday,
  types,
  symbols,
  places,
  rooms,
  teachers,
  groups,
  roles,
  names,
  seed,
} from "./demo";
import { Requests } from "./versions";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import React, { useState, type ReactNode } from "react";
import { nodes, type Translate, type Button, type Field } from "./ui";
import type { CampusData, Lesson, Notice, Change, Job } from "./domain";

import { formatInTimeZone } from "date-fns-tz";
import { directory, lookup } from "./features";
import {
  now,
  zone,
  upcoming,
  store,
  calendarFile,
  validTime,
  instant,
} from "./domain";
import "@fontsource-variable/inter";
import { languages, translate } from "./lang";
import {
  LayoutGrid,
  Search,
  House,
  CalendarDays,
  MapPin,
  Bell,
  UserRound,
  Clock3,
  ChevronRight,
  ChevronLeft,
  ChevronDown,
  ArrowRight,
  GraduationCap,
  BookOpen,
  Microscope,
  Users,
  Stethoscope,
  ClipboardList,
  Globe,
  Menu,
  ChartColumn,
  X,
  CalendarRange,
  Building2,
  Plus,
  Check,
  FlaskConical,
  Sparkles,
  Columns3,
  List,
  Square,
  Mic,
  ThumbsUp,
  ThumbsDown,
} from "lucide";
const icons = {
  LayoutGrid,
  Search,
  House,
  CalendarDays,
  MapPin,
  Bell,
  UserRound,
  Clock3,
  ChevronRight,
  ChevronLeft,
  ChevronDown,
  ArrowRight,
  GraduationCap,
  BookOpen,
  Microscope,
  Users,
  Stethoscope,
  ClipboardList,
  Globe,
  Menu,
  ChartColumn,
  X,
  CalendarRange,
  Building2,
  Plus,
  Check,
  FlaskConical,
  Sparkles,
  Columns3,
  List,
  Square,
  Mic,
  ThumbsUp,
  ThumbsDown,
};
// Only demo sessions may use the local fixture store.
function demoSession(id: string) {
  if (!roles[Number(id)]) throw new RangeError();
  return { provider: "demo", role: Number(id) };
}
const $ = (q: string) => document.querySelector<HTMLElement>(q)!;
const dialog = document.querySelector("dialog")!;
const root = $("#app");
const appRoot = createRoot(root),
  modalRoot = createRoot(dialog);

let today = now().slice(0, 10);
let db: CampusData = store.read() || seed(today),
  role = Number(sessionStorage.demo),
  page = role === 2 ? "Calendar" : "Home",
  day = today,
  mode = "Day",
  lang = initialLanguage(),
  theme = localStorage.theme || "System",
  collapsed = false,
  filters: Record<string, string> = {},
  selected: number[] = [],
  from = add(today, -7),
  to = add(today, 7),
  detail = "",
  t: Translate,
  locale: string;
if (!db.schema) {
  const fresh = seed(today);
  for (const e of fresh.events.filter((x) =>
    /^Medicine [1-6] (PL|EN)$/.test(x.name),
  )) {
    if (!db.events.some((x) => x.name === e.name))
      db.events.push({ ...e, id: Date.now() + e.id });
  }
  db.schema = 2;
}
const programs = ["Medicine PL", "Medicine EN"],
  years = ["1", "2", "3", "4", "5", "6"],
  units = ["Faculty of Medicine"];
for (const y of years)
  groups.push("M" + y + "/EN", ...(y === "2" ? [] : ["M" + y + "/PL"]));
const catalogs: Record<string, string[]> = {
  places,
  teachers,
  groups,
  programs,
  years,
  units,
  subjects: [...new Set(db.events.map((e) => e.name))],
};
function loadCatalogs() {
  for (const [key, values] of Object.entries(db.catalogs || {}))
    if (catalogs[key])
      for (const x of values)
        if (!catalogs[key].includes(x)) catalogs[key].push(x);
}
loadCatalogs();
const yearOf = (e: Pick<Lesson, "group" | "year">) =>
  e.year || e.group.match(/^M(\d+)/)?.[1] || "2";
const programOf = (e: Pick<Lesson, "group" | "program">) =>
  e.program || (e.group.endsWith("/EN") ? programs[1] : programs[0]);
const assigned = (e: Lesson) => [e.group, ...(e.extra || [])];
const includesStudent = (e: Lesson) =>
  assigned(e).some((g) => matches(g, studentGroup()));
const overlapGroups = (a: Lesson, b: Lesson) =>
  assigned(a).some((x) => assigned(b).some((y) => matches(x, y)));
const studentGroup = () => db.studentGroup || "M2/A/1";
const matches = (a: string, b: string) =>
  a === b || a.startsWith(b + "/") || b.startsWith(a + "/");
function save() {
  try {
    store.write(db);
  } catch (error) {
    const translateError = translate(lang);
    flushSync(() =>
      modalRoot.render(
        <>
          <h2>{translateError("Storage error")}</h2>
          <button onClick={() => location.reload()}>
            {translateError("Reload")}
          </button>
        </>,
      ),
    );
    dialog.showModal();
    throw error;
  }
}
save();
const fmt = (
  d: string,
  options: Intl.DateTimeFormatOptions = {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  },
) => dt(d).toLocaleDateString(locale, options);
// Published times follow the campus clock, not the time zone of the device.
const moment = (at: number) => {
  const day = formatInTimeZone(at, zone, "yyyy-MM-dd");
  const clock = formatInTimeZone(at, zone, "HH:mm");
  return day === today
    ? clock
    : fmt(day, { day: "numeric", month: "short" }) + ", " + clock;
};
const clocks = new Map<string, string>();
function time(v: string) {
  const key = locale + v;
  if (!clocks.has(key))
    clocks.set(
      key,
      new Date("2000-01-01T" + v).toLocaleTimeString(locale, {
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
      }),
    );
  return clocks.get(key)!;
}
const hours = (e: Lesson) =>
  e.async ? t("Asynchronous") : time(e.start) + " – " + time(e.end);
const loc = () => directory({ db, places, rooms, field, btn, t, role });
const room = (e: Lesson) =>
  e.async
    ? "Online"
    : places.includes(e.place)
      ? loc().label(places.indexOf(e.place))
      : e.place;
function icon(n: string) {
  const paths = icons[n as keyof typeof icons];
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths.map(([tag, props], i) =>
        React.createElement(tag, { ...props, key: i }),
      )}
    </svg>
  );
}
const btn: Button = (a, s, c = "", label = "") => (
  <button
    type="button"
    data-a={a}
    className={c}
    draggable={role === 2 && c === "event"}
    aria-label={label ? t(label) : undefined}
    onClick={() => dispatch(a)}
  >
    {s}
  </button>
);
const arrow = icon("ChevronRight");
const link = (a: string, s: string) =>
  btn(
    a,
    <>
      {t(s)} {icon("ArrowRight")}
    </>,
    "link",
  );
const field: Field = (name, value, type = "text", props = {}) => (
  <label>
    {t(name)}
    <input name={name} defaultValue={value} type={type} required {...props} />
  </label>
);
const select = (
  s: string,
  arr: string[],
  val?: string,
  id = s,
  disabled = false,
) => (
  <label>
    {t(s)}
    <select disabled={disabled} name={id} defaultValue={val}>
      {arr.map((x) => (
        <option key={x} value={x}>
          {t(x)}
        </option>
      ))}
    </select>
  </label>
);
const empty = () => <p className="empty">{t("No results")}</p>;
const catalogLabels = [
  "Location",
  "Lecturer",
  "Group",
  "Program",
  "Year",
  "Unit",
  "Name",
];
const audit = (action: string) => {
  db.audit ??= [];
  db.audit.push({ action, user: names[role], at: Date.now() });
};
const joined = (e: Lesson) =>
  db.joined.includes(e.id) || db.joined.includes(e.name);
function toggle(e: Lesson) {
  db.joined = db.joined.flatMap((k) =>
    typeof k === "string"
      ? db.events
          .filter((x) => x.type === "Elective" && x.name === k)
          .map((x) => x.id)
      : [k],
  );
  db.joined = joined(e)
    ? db.joined.filter((k) => k !== e.id)
    : db.joined.concat(e.id);
  finish();
}
const belongs = (e: Lesson) =>
  role === 2 ||
  (role === 1
    ? e.teacher === teachers[0]
    : includesStudent(e) && (e.type !== "Elective" || joined(e)));
const events = () =>
  db.events
    .filter(belongs)
    .filter(
      (e) =>
        !["Calendar", "Reports"].includes(page) ||
        Object.entries(filters).every(
          ([k, v]) =>
            v === "All" ||
            (k === "year"
              ? yearOf(e)
              : k === "program"
                ? programOf(e)
                : k === "term"
                  ? term(e.date)
                  : e[k as keyof Lesson]) === v ||
            (k === "group" && assigned(e).some((g) => matches(g, v))),
        ),
    )
    .sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
const get = (id: string | number) => db.events.find((e) => e.id === Number(id));
const changes = () =>
  db.changes
    .map((x, i) => ({ ...x, i }))
    .filter((x) => belongs(x.after) || (x.before && belongs(x.before)))
    .sort((a, b) => urgent(b) - urgent(a));
const urgent = (x: Notice) =>
  +[x.before, x.after].some(
    (e) => e && e.date >= today && e.date <= add(today, 1),
  );
function Shell() {
  let nav = nodes(
    [
      "Home",
      "Calendar",
      "Campus",
      "Notifications",
      "Profile",
      "Requests",
      "Reports",
    ].map((p, i) =>
      i === 4 || (i === 5 && !role) || (i === 6 && role !== 2)
        ? ""
        : btn(
            p,
            <>
              {icon(
                [
                  "House",
                  "CalendarDays",
                  "MapPin",
                  "Bell",
                  "",
                  "ClipboardList",
                  "ChartColumn",
                ][i],
              )}
              <span>{t(p)}</span>
              {i === 3 && !db.muted?.[role] && changes().some(unread) ? (
                <b className="dot"></b>
              ) : (
                ""
              )}
            </>,
            page === p ? "on" : "",
            p,
          ),
    ),
  );
  return (
    <header>
      <div className="bar">
        {role === 2 ? btn("collapse", icon("Menu"), "", "Menu") : ""}
        {btn(
          "Home",
          <>
            <b className="logo">{icon("CalendarDays")}</b>
            <strong>
              GUMed <em>Schedule</em>
            </strong>
          </>,
          "brand",
        )}
        <nav>
          {nav}
          {btn(
            "Profile",
            <>
              {icon("UserRound")}
              {t("Profile")}
            </>,
            "mobile",
          )}
          <div className="navFooter">
            <span>
              {icon("Globe")}
              {t("Language")}
            </span>
            <LanguageSwitch
              value={lang}
              change={(i) => {
                lang = i;
                render();
              }}
            />
          </div>
        </nav>
        <div className="tools">
          <div className="phoneLang">
            <LanguageSwitch
              value={lang}
              change={(i) => {
                lang = i;
                render();
              }}
            />
          </div>
          {btn(
            "Assistant",
            icon("Sparkles"),
            page === "Assistant" ? "on" : "",
            "Assistant",
          )}
          {btn(
            "search",
            <>
              {icon("Search")}
              <span>{t("Search")}</span>
            </>,
            "searchBox",
            "Search",
          )}
          {btn(
            "Profile",
            <>
              <span className="sr">{t("Profile")}</span>
              <b className="avatar">
                {names[role]
                  .split(" ")
                  .map((n) => n[0])
                  .join("")}
              </b>
              <span>
                {names[role]}
                <small>{t(roles[role])} · Demo</small>
              </span>
              {icon("ChevronDown")}
            </>,
            "profile",
          )}
        </div>
      </div>
    </header>
  );
}
function Badges({ e }: { e: Lesson }) {
  const changed = db.changes.some((x) => x.after.id === e.id && x.before);
  return (
    <>
      {e.cancelled ? (
        <span className="tag c5">{t("Cancelled")}</span>
      ) : changed ? (
        <span className="tag orange">{t("changed")}</span>
      ) : (
        ""
      )}
      <span className={`tag c${types.indexOf(e.type)}`}>{t(e.type)}</span>
    </>
  );
}
function EventCard({ e }: { e: Lesson }) {
  let k = types.indexOf(e.type);
  return (
    <div className="row">
      {role === 2 ? (
        <input
          aria-label={`${t("Select")} ${e.name}`}
          type="checkbox"
          data-id={`${e.id}`}
          key={e.id}
          defaultChecked={selected.includes(e.id)}
        />
      ) : (
        ""
      )}
      {btn(
        "event:" + e.id,
        <>
          <span className="times">
            {e.async ? (
              t("Asynchronous")
            ) : (
              <>
                {time(e.start)}
                <small>{time(e.end)}</small>
              </>
            )}
          </span>
          <b className={`tile c${k}`}>{icon(symbols[k])}</b>
          <span className="grow">
            <strong>{e.name}</strong>
            <small>
              {icon("MapPin")} {room(e)} {role ? " · " + e.group : ""}
            </small>
          </span>
          <Badges e={e} />
          {arrow}
        </>,
        "event",
      )}
    </div>
  );
}
function Agenda({ d }: { d: string }) {
  const items = events().filter((e) => e.date === d);
  if (!items.length) return empty();
  const minutes = (v: string) =>
    Number(v.slice(0, 2)) * 60 + Number(v.slice(3));
  let end: number | undefined;
  return (
    <div className="timeline">
      {nodes(
        items.map((e) => {
          const gap =
            end === undefined || e.async || e.cancelled
              ? 0
              : minutes(e.start) - end;
          if (!e.async && !e.cancelled)
            end = Math.max(end || 0, minutes(e.end));
          const pause =
            gap > 0 ? (
              <div className="pause">
                {t("Break")} ·{" "}
                {new Intl.NumberFormat(locale, {
                  style: "unit",
                  unit: "minute",
                }).format(gap)}
              </div>
            ) : (
              ""
            );
          return (
            <>
              {pause}
              <EventCard e={e} />
            </>
          );
        }),
      )}
    </div>
  );
}
let unreadOnly = false;
const noticeId = (x: { i: number }) => db.changes.length - x.i;
const unread = (x: { i: number }) =>
  noticeId(x) > db.read[role] && !db.seen?.[role]?.includes(noticeId(x));
function Inbox() {
  const all = changes(),
    pending = all.filter(unread);
  return (
    <article>
      <div className="between">
        <div className="switch">
          {btn("all", t("All"), !unreadOnly ? "active" : "")}
          {btn(
            "unread",
            t("Unread") + " (" + pending.length + ")",
            unreadOnly ? "active" : "",
          )}
        </div>
        {btn("read", t("Mark all as read"), "link")}
      </div>
      {nodes((unreadOnly ? pending : all).map(note)) || empty()}
    </article>
  );
}
function Week() {
  return (
    <div className="week">
      {nodes(
        range(7).map((i) => {
          let d = add(monday(day), i);
          return btn(
            "date:" + d,
            <>
              {fmt(d, { weekday: "short" })}
              <b>{+d.slice(-2)}</b>
              <i
                className={`${events().some((e) => e.date === d) ? "has" : ""}`}
              ></i>
            </>,
            day === d ? "active" : "",
            fmt(d, { weekday: "short" }) + +d.slice(-2) + " " + fmt(d),
          );
        }),
      )}
    </div>
  );
}
const Controls = () => (
  <div className="flex">
    {btn("prev", icon("ChevronLeft"), "", "Back")}
    {btn("today", t("Today"), "outline")}
    {btn("next", arrow, "", "Next")}
  </div>
);
function Home() {
  const [view, setView] = useState(0);
  const strip = React.useRef<HTMLDivElement>(null);
  const list = events();
  const upcomingList = list.filter(upcoming).slice(0, 8);
  const items = list.filter((e) => e.date === day);
  const views = (
    <div className="views">
      {["Class cards", "Daily agenda", "Board"].map((x, i) => (
        <button
          key={x}
          title={t(x)}
          aria-label={t(x)}
          aria-pressed={view === i}
          onClick={() => setView(i)}
        >
          {icon(["LayoutGrid", "List", "Columns3"][i])}
          <span>{t(x)}</span>
        </button>
      ))}
    </div>
  );
  return (
    <>
      <div className="deskTitle">
        <h1>{t("Schedule")}</h1>
        {btn(
          "electives",
          <>
            {icon("GraduationCap")}
            {t("Elective courses")}
          </>,
          "softAction",
        )}
        <Controls />
      </div>
      {role === 2 ? (
        <article className="between">
          {btn("Calendar", t("Schedule") + " · " + events().length)}
          {btn(
            "Requests",
            t("Pending") +
              " · " +
              db.jobs.filter((j) => j.status === "Pending").length,
          )}
          {btn("inspect", t("Conflicts") + " · " + conflicts(db.events).length)}
          {btn("resources", t("Resources"), "outline")}
        </article>
      ) : (
        ""
      )}

      <section className="suggest">
        <div className="between">
          <h2>{t("Up next")}</h2>
          <div>
            {[-1, 1].map((n) => (
              <button
                key={n}
                aria-label={t(n < 0 ? "Previous class" : "Next class slide")}
                onClick={() =>
                  strip.current?.scrollBy({
                    left:
                      n *
                      ((strip.current.firstElementChild?.clientWidth || 280) +
                        16),
                    behavior: matchMedia("(prefers-reduced-motion: reduce)")
                      .matches
                      ? "instant"
                      : "smooth",
                  })
                }
              >
                {icon(n < 0 ? "ChevronLeft" : "ChevronRight")}
              </button>
            ))}
          </div>
        </div>
        <div className="nextStrip" ref={strip}>
          {upcomingList.length
            ? upcomingList.map((e, i) => (
                <button
                  key={e.id}
                  className={i ? "quick" : "quick hero white"}
                  onClick={() => dispatch("event:" + e.id)}
                >
                  <b className={"tile c" + types.indexOf(e.type)}>
                    {icon(symbols[types.indexOf(e.type)])}
                  </b>
                  <span>
                    <h2>{e.name}</h2>
                    <small>
                      {e.date === today ? t("Today") : fmt(e.date)} · {hours(e)}
                    </small>
                    <small>
                      {room(e)} {role ? " · " + e.group : ""}
                    </small>
                  </span>
                </button>
              ))
            : t("No upcoming classes")}
        </div>
      </section>
      <div className="deskDate">
        <h2>{fmt(day, { weekday: "long", day: "numeric", month: "long" })}</h2>
        {views}
      </div>
      {view === 2 ? (
        <div className="board">
          {range(4)
            .map((n) => add(day, n))
            .map((d) => (
              <section key={d}>
                <h2>{fmt(d)}</h2>
                <Agenda d={d} />
              </section>
            ))}
        </div>
      ) : (
        <>
          <Week />
          {view === 1 ? (
            <Agenda d={day} />
          ) : items.length ? (
            <div className="folders">
              {items.map((e) => {
                const k = types.indexOf(e.type);
                return (
                  <button
                    key={e.id}
                    className="event folder"
                    onClick={() => dispatch("event:" + e.id)}
                  >
                    <span className="preview">
                      <span className={"folio c" + k}>{icon(symbols[k])}</span>
                    </span>
                    <strong>{e.name}</strong>
                    <b>{hours(e)}</b>
                    <small>
                      {room(e)} {role ? " · " + e.group : ""}
                    </small>
                    <span className="labels">
                      <Badges e={e} />
                    </span>
                  </button>
                );
              })}
            </div>
          ) : (
            empty()
          )}
        </>
      )}
      <section className="deskUpdates">
        <div className="between">
          <h2>{t("Recent changes")}</h2>
          {btn("Notifications", t("View all"), "link")}
        </div>
        {nodes(changes().slice(0, 3).map(note)) || empty()}
      </section>
    </>
  );
}
function note(x: Notice & { i: number }) {
  let { before: b, after: a, stamp } = x,
    move = b && b.place !== a.place,
    clock = b && (b.start !== a.start || b.end !== a.end);
  let val = (e: Lesson) =>
    b && !!b.cancelled !== !!a.cancelled
      ? t(e.cancelled ? "Cancelled" : "Scheduled")
      : move
        ? room(e)
        : clock
          ? time(b?.start === a.start ? e.end : e.start)
          : b && b.name !== a.name
            ? e.name
            : b && b.teacher !== a.teacher
              ? e.teacher
              : b && b.group !== a.group
                ? e.group
                : b && b.type !== a.type
                  ? t(e.type)
                  : fmt(e.date, { month: "short", day: "numeric" });
  return btn(
    "note:" + x.i,
    <>
      <b className={`tile ${move ? "orange" : "c0"}`}>
        {icon(move ? "MapPin" : "Clock3")}
      </b>
      <span className="grow">
        <strong>{a.name}</strong>
        <small>
          {b
            ? t(move ? "Room" : clock ? "Time" : "Schedule") +
              " " +
              t("changed")
            : t("New event")}
        </small>
        <div className="diff">
          {b ? (
            <>
              <s>{val(b)}</s>
              {icon("ArrowRight")}
            </>
          ) : (
            ""
          )}
          {val(a)}
        </div>
      </span>
      <small>{moment(stamp)}</small>
    </>,
    unread(x) ? "note unseen" : "note",
  );
}

function term(date: string) {
  const custom = db.terms?.find((x) => date >= x.from && date <= x.to);
  if (custom) return custom.name;
  const m = +date.slice(5, 7),
    y = +date.slice(0, 4);
  return m >= 10 || m < 3 ? (m < 3 ? y - 1 : y) + " W" : y + " S";
}
function Calendar() {
  let days =
    mode === "Day"
      ? [day]
      : mode === "Week"
        ? range(7).map((i) => add(monday(day), i))
        : Array.from(
            new Set(
              events()
                .filter((e) => e.date >= day)
                .map((e) => e.date),
            ),
          );
  return (
    <article>
      <div className="between">
        <div className="flex wrap">
          {nodes(
            ["Day", "Week", "Month", "Agenda"].map((m) =>
              btn("mode:" + m, t(m), mode === m ? "active" : ""),
            ),
          )}
        </div>
        {btn("export", "ICS", "outline")}
        {role ? "" : link("electives", "Elective courses")}
      </div>
      <div className="between">
        <h2>
          {fmt(
            day,
            mode === "Month" ? { month: "long", year: "numeric" } : undefined,
          )}
        </h2>
        <Controls />
      </div>
      {mode === "Month" ? (
        <div className="month">
          {nodes(
            range(42).map((i) => {
              let d = add(monday(day.slice(0, 8) + "01"), i);
              return btn(
                "date:" + d,
                <>
                  {dt(d).getDate()}
                  {nodes(
                    events()
                      .filter((e) => e.date === d)
                      .map((e) => (
                        <small className={`c${types.indexOf(e.type)}`}>
                          {e.name}
                        </small>
                      )),
                  )}
                </>,
                d === day ? "on" : "",
                fmt(d),
              );
            }),
          )}
        </div>
      ) : (
        <>
          {mode === "Day" ? <Week /> : ""}
          {nodes(
            days.map((d) => (
              <>
                {mode !== "Day" && <h3>{fmt(d)}</h3>}
                <Agenda d={d} />
              </>
            )),
          ) || empty()}
        </>
      )}
    </article>
  );
}
function CommonFilters() {
  return nodes(
    Object.entries({
      name: [...new Set(db.events.filter(belongs).map((x) => x.name))],
      type: types,
      year: years,
      program: programs,
      term: [...new Set(db.events.map((e) => term(e.date)))],
    }).map(([k, a], i) =>
      select(
        ["Name", "Type", "Year", "Program", "Semester"][i],
        ["All", ...a],
        filters[k],
        "filter-" + k,
      ),
    ),
  );
}
function AdminBar() {
  return (
    <article className="filters flex wrap">
      <CommonFilters />
      {nodes(
        Object.entries({ place: places, group: groups, teacher: teachers }).map(
          ([k, a], i) =>
            select(
              ["Location", "Group", "Lecturer", "Type"][i],
              ["All", ...a],
              filters[k],
              "filter-" + k,
            ),
        ),
      )}
      {btn("resources", t("Resources"), "outline")}
      {btn("copyWeek", t("Copy") + " · " + t("Week"), "outline")}
      {btn(
        "new",
        <>
          {icon("Plus")}
          {t("New event")}
        </>,
        "primary",
      )}
      {btn("bulk", t("Edit") + " (" + selected.length + ")", "outline")}
      {btn("inspect", t("Conflicts"), "outline")}
    </article>
  );
}
function summary(e: Lesson | null) {
  return e ? (
    <>
      <h3>{e.name}</h3>
      <Badges e={e} />
      <p>
        {fmt(e.date)} · {hours(e)}
      </p>
      <p>{room(e)}</p>
      <p>
        {e.teacher} · {assigned(e).join(", ")}
      </p>
      <p>
        {programOf(e)} · {t("Year")} {yearOf(e)} · {t("Semester")}{" "}
        {term(e.date)}
      </p>
      <p>{e.unit || units[0]}</p>
      {e.rotation ? (
        <p>
          {t("Rotation")}
          {" · "}
          {e.rotation}
        </p>
      ) : (
        ""
      )}
      <p>{e.notes || ""}</p>
      {e.registration && /^https?:\/\//.test(e.registration) ? (
        <p>
          <a href={`${e.registration}`} target="_blank" rel="noopener">
            {t("Registration link")}
          </a>
        </p>
      ) : (
        ""
      )}
      {e.url && /^https?:\/\//.test(e.url) ? (
        <a href={`${e.url}`} target="_blank" rel="noopener">
          {t("Online link")}
        </a>
      ) : (
        ""
      )}
    </>
  ) : (
    "—"
  );
}
function compare(x: Change) {
  return (
    <>
      <div className="compare">
        <section>
          {t("Previous")}
          {summary(x.before)}
        </section>
        <section>
          {t("Updated")}
          {summary(x.after)}
        </section>
      </div>
      <p>
        {t("Reason")} · {x.reason}
      </p>
      <p>
        {t("Unit")} · {x.after.unit || units[0]}
      </p>
      {x.stamp ? (
        <p>
          {t("Published")} · {moment(x.stamp)}
        </p>
      ) : (
        ""
      )}
    </>
  );
}
function conflicts(arr: Lesson[]) {
  let out: { ids: number[]; html: ReactNode }[] = [];
  arr.forEach((a, i) =>
    arr.slice(i + 1).forEach((b) => {
      if (
        a.cancelled ||
        b.cancelled ||
        a.async ||
        b.async ||
        a.date !== b.date ||
        a.end <= b.start ||
        b.end <= a.start
      )
        return;
      let keys = (["place", "teacher", "group"] as const).filter(
        (k) => a[k] === b[k] || (k === "group" && overlapGroups(a, b)),
      );
      if (a.type === "Elective" || b.type === "Elective")
        keys = keys.filter((k) => k !== "group");
      if (keys.length)
        out.push({
          ids: [a.id, b.id],
          html: (
            <p className="danger">
              {fmt(a.date)} · {a.name} / {b.name} ·{" "}
              {keys.map((k) => a[k]).join(", ")}
            </p>
          ),
        });
    }),
  );
  return out;
}
function mergeDrafts(ids: number[]) {
  const items = ids.flatMap((i) => db.jobs[i].items);
  if (new Set(items.map((x) => x.after.id)).size !== items.length)
    return modal("Conflicts", t("Schedule"));
  db.jobs = db.jobs.filter((_, i) => !ids.includes(i));
  db.jobs.unshift({ author: 2, status: "Draft", items });
  audit(t("Merge drafts") + " · " + items.length);
  finish();
  jobPanel(0);
}
function review(j: Job) {
  const ids = j.items.map((x) => x.after.id),
    arr = db.events
      .filter((e) => !ids.includes(e.id))
      .concat(j.items.map((x) => x.after));
  let errors = j.items.some(
    ({ after: x }) =>
      !x.async &&
      (!validTime(x.date, x.start) ||
        !validTime(x.date, x.end) ||
        x.start >= x.end),
  )
    ? t("Invalid time")
    : nodes(
        conflicts(arr)
          .filter((x) => x.ids.some((id) => ids.includes(id)))
          .map((x) => x.html),
      );
  let stale = j.items.some(
    (x) =>
      x.before && JSON.stringify(get(x.before.id)) !== JSON.stringify(x.before),
  );
  return { errors, stale };
}
const blocked = (j: Job) => {
  const { errors, stale } = review(j);
  return stale || !!errors;
};
function jobPanel(i: number) {
  const j = db.jobs[i],
    { errors, stale } = review(j);
  modal(
    "Preview",
    <>
      {nodes(j.items.map(compare))}
      <h3>{t(j.status)}</h3>
      {role === 2 && ["Pending", "Draft"].includes(j.status) ? (
        <>
          {stale
            ? t("Outdated")
            : errors || btn("publish:" + i, t("Publish"), "primary")}
          {btn("reject:" + i, t("Reject"))}
        </>
      ) : (
        ""
      )}
    </>,
  );
}
let editing: Lesson[] = [],
  copying = false;
function editor(ids: number[], copy = false, target = "") {
  copying = copy;
  editing = ids.map(get).filter((x): x is Lesson => !!x);
  let e: Partial<Lesson> & {
      name: string;
      date: string;
      start: string;
      end: string;
    } = editing[0] || { name: "", date: day, start: "09:00", end: "10:30" },
    multi = ids.length > 1;
  modal(
    !ids.length || copy ? "New event" : role === 1 ? "Request change" : "Edit",
    <>
      {nodes(editing.map(summary))}
      <form
        className="form"
        onChange={(ev) => {
          const input = ev.target;
          if (!(input instanceof HTMLSelectElement)) return;
          if (input.name === "Group") {
            const group = input.value;
            const form = ev.currentTarget;
            form.querySelector<HTMLSelectElement>("[name=Year]")!.value =
              yearOf({ group });
            form.querySelector<HTMLSelectElement>("[name=Program]")!.value =
              programOf({ group });
          }
        }}
      >
        <datalist id="subjects">
          {catalogs.subjects.map((n) => (
            <option key={n} value={n} />
          ))}
        </datalist>
        {multi ? (
          ""
        ) : (
          <>
            {field("Name", e.name, "text", {
              list: "subjects",
              disabled: copy && role === 1,
              pattern: ".*\\S.*",
            })}
            {select("Type", types, e.type, "Type", copy && role === 1)}
            {field("Date", target || e.date, "date")}
            {field("From", e.start, "time")}
            {field("To", e.end, "time")}
            {select("Group", groups, e.group)}
            <details>
              <summary>{t("Additional groups")}</summary>
              {nodes(
                groups.map((g) => (
                  <label>
                    <input
                      name="extra"
                      type="checkbox"
                      value={g}
                      defaultChecked={e.extra?.includes(g)}
                    />
                    {g}
                  </label>
                )),
              )}
            </details>
            {field("Rotation", e.rotation || "", "text", { required: false })}
            {field("Registration link", e.registration || "", "url", {
              pattern: "https?://.+",
              required: false,
            })}
            {select(
              "Program",
              programs,
              e.group ? programOf({ ...e, group: e.group }) : programs[0],
            )}
            {select(
              "Year",
              years,
              e.group ? yearOf({ ...e, group: e.group }) : "2",
            )}
            {select("Unit", units, e.unit)}
            {field("Notes", e.notes || "", "text", { required: false })}
            {field("Online link", e.url || "", "url", {
              pattern: "https?://.+",
              required: false,
            })}
            <label>
              <input name="async" type="checkbox" defaultChecked={e.async} />
              {t("Asynchronous")}
            </label>
          </>
        )}
        {select("Location", places, e.place)}
        {select(
          "Lecturer",
          teachers,
          e.teacher,
          "Lecturer",
          copy && role === 1,
        )}
        {!ids.length ? (
          field("Weekly", 1, "number", { min: 1, max: 52 })
        ) : e.series && !multi && !copy ? (
          <label>
            <input type="checkbox" name="series" />
            {t("Entire series")}
          </label>
        ) : (
          ""
        )}
        {ids.length && !copy ? (
          <label>
            <input
              type="checkbox"
              name="cancelled"
              defaultChecked={e.cancelled}
            />
            {t("Cancelled")}
          </label>
        ) : (
          ""
        )}
        {field("Reason", "", "text", { pattern: ".*\\S.*" })}
        <button className="primary">
          {t(role === 1 ? "Request change" : "Save")} ·{" "}
          {t(role === 1 ? "Pending" : "Draft")}
        </button>
      </form>
    </>,
  );
}
function submit(ev: React.FormEvent) {
  const form = ev.target as HTMLFormElement;
  ev.preventDefault();
  let v = Object.fromEntries(new FormData(form)) as Record<string, string>,
    e = editing[0],
    id = Math.max(
      Date.now(),
      ...db.jobs.flatMap((j) => j.items.map((x) => x.after.id + 100)),
      ...db.events.map((x) => x.id + 100),
    ),
    multi = editing.length > 1;
  if (form.id === "term" && role === 2) {
    db.terms ??= [];
    if (
      !v.Name.trim() ||
      /[<>&"]/.test(v.Name) ||
      v.From > v.To ||
      db.terms.some(
        (x) => x.name === v.Name || (x.from <= v.To && v.From <= x.to),
      )
    )
      return fail(form, t("Term problem"));
    db.terms.push({ name: v.Name, from: v.From, to: v.To });
    audit(t("Semester") + " · " + v.Name);
    return finish();
  }
  if (form.id === "catalog" || form.id === "location") {
    if (role !== 2) return;
    const k = form.dataset.key || "places",
      i = Number(form.dataset.index),
      name = v.Name.trim();
    if (
      !name ||
      /[<>&"\\]/.test(name + (v.Room || "")) ||
      ((k !== "places" || i === places.length) && catalogs[k].includes(name))
    )
      return fail(form, t("Name problem"));
    if (k === "places") {
      db.locations ??= {};
      db.locations[i] = {
        number: v.Room,
        address: v.Address,
        verified: !!v.verified,
        access: v.Access,
        floor: v.Floor,
        notes: v.Direction,
        entrance: v.Entrance,
      };
    }
    if (!catalogs[k].includes(name)) {
      db.catalogs ??= {};
      db.catalogs[k] ??= [];
      db.catalogs[k].push(name);
      catalogs[k].push(name);
    }
    audit(t("Resources") + " · " + name);
    return finish();
  }
  if (form.id === "copyWeek") {
    const items = events()
      .filter((a) => !a.cancelled && monday(a.date) === monday(day))
      .map((a, i) => ({
        before: null,
        after: {
          ...a,
          id: id + i,
          series: null,
          done: false,
          date: add(monday(v.Date), (dt(a.date).getDay() + 6) % 7),
        },
        reason: v.Reason,
      }));
    if (!items.length) return fail(form, t("Empty week"));
    db.jobs.unshift({ items, author: 2, status: "Draft" });
    page = "Requests";
    finish();
    return jobPanel(0);
  }
  if (copying && role === 1) {
    v.Name = e.name;
    v.Type = e.type;
    v.Lecturer = e.teacher;
  }
  if (
    !multi &&
    (!validTime(v.Date, v.From) || !validTime(v.Date, v.To) || v.From >= v.To)
  ) {
    let f = form.querySelector<HTMLInputElement>("[name=To]")!;
    f.setCustomValidity(t("Invalid time"));
    f.reportValidity();
    form.oninput = () => f.setCustomValidity("");
    return;
  }
  let sources = copying
    ? [null]
    : v.series
      ? db.events.filter((a) => a.series === e.series)
      : e
        ? editing
        : range(+v.Weekly).map(() => null);
  if (role === 1 && sources.some((a) => a && !belongs(a)))
    return fail(form, t("Series problem"));
  let items = sources.map((a, i) => {
    const common = {
      // An untouched box must not cancel or restore the other selected classes.
      cancelled:
        a && !!v.cancelled === !!e.cancelled ? !!a.cancelled : !!v.cancelled,
      place: multi && a && e.place === v.Location ? a.place : v.Location,
      teacher: multi && a && e.teacher === v.Lecturer ? a.teacher : v.Lecturer,
    };
    const after: Lesson =
      multi && a
        ? { ...a, ...common }
        : {
            ...a,
            ...common,
            id: a?.id || id + i,
            extra: new FormData(form)
              .getAll("extra")
              .map(String)
              .filter((g) => g !== v.Group),
            rotation: v.Rotation,
            registration: v["Registration link"],
            program: v.Program,
            year: v.Year,
            unit: v.Unit,
            notes: v.Notes,
            url: v["Online link"],
            name: v.Name.trim(),
            date: add(
              v.Date,
              a ? Math.round((+dt(a.date) - +dt(e.date)) / 86400000) : 7 * i,
            ),
            start: v.From,
            end: v.To,
            teacher: v.Lecturer,
            type: v.Type,
            group: v.Group,
            async: !!v.async,
            series: a ? a.series : +v.Weekly > 1 ? id : null,
            done: false,
          };
    // A completed class moved to a later time is no longer completed.
    after.done = !!a?.done && after.date + "T" + after.end <= now();
    return { before: a, after, reason: v.Reason };
  });
  if (
    items.every(
      ({ after, before }) =>
        before &&
        (Object.keys(after) as (keyof Lesson)[]).every(
          (k) =>
            JSON.stringify(after[k] || "") ===
              JSON.stringify(before[k] || "") ||
            (k === "extra" && !before.extra && !after.extra?.length) ||
            (["program", "year", "unit"].includes(k) &&
              !before[k] &&
              after[k] ===
                {
                  program: programOf(before),
                  year: yearOf(before),
                  unit: units[0],
                }[k as "program" | "year" | "unit"]),
        ),
    )
  )
    return fail(form, t("Nothing changed"));
  if (
    items.some(
      ({ after: x }) =>
        !x.async && (!validTime(x.date, x.start) || !validTime(x.date, x.end)),
    )
  )
    return fail(form, t("Invalid time"));
  db.jobs.unshift({
    items,
    author: role,
    status: role === 1 ? "Pending" : "Draft",
  });
  selected = [];
  page = "Requests";
  finish();
  jobPanel(0);
}
const reports = () =>
  events().filter((e) => !e.cancelled && e.date >= from && e.date <= to);
const duration = (e: Lesson) =>
  (+instant(e.date, e.end) - +instant(e.date, e.start)) / 3600000;
function Report() {
  let data = reports();
  const totals = (label: string, key: (x: Lesson) => string) => (
    <>
      <h3>{t(label)}</h3>
      {nodes(
        [...new Set(data.map(key))].map((k) => (
          <p>
            {k}
            {" · "}
            {data
              .filter((x) => key(x) === k)
              .reduce((a, e) => a + duration(e), 0)
              .toLocaleString(locale)}{" "}
            h
          </p>
        )),
      )}
    </>
  );
  const period = (e: Lesson) => e.date >= from && e.date <= to;
  return (
    <article>
      <div className="flex wrap">
        {field("From", from, "date")}
        {field("To", to, "date")}
        {btn("csv", "CSV", "primary")}
        {btn("print", t("Print"))}
      </div>
      <div>
        <h3>
          {t("Schedule")} · {data.length} · {t("Elective")} ·{" "}
          {data.filter((x) => x.type === "Elective").length}
        </h3>
        <p>
          {t("Recent changes")} ·{" "}
          {changes().filter((x) => period(x.after)).length} · {t("Cancelled")} ·{" "}
          {events().filter((x) => period(x) && x.cancelled).length} ·{" "}
          {t("Conflicts")} · {conflicts(data).length}
        </p>
        <details>
          <summary>{t("Hours by subject")}</summary>
          {totals("Name", (x) => x.name)}
          {role === 2 ? (
            <>
              {totals("Room use", room)}
              {totals("Lecturer", (x) => x.teacher)}
              {totals("Group", (x) => assigned(x).join(", "))}
            </>
          ) : (
            ""
          )}
        </details>
      </div>
      <div className="compare">
        {nodes(
          ["Planned", "Completed"].map((m, i) =>
            btn(
              "metric:" + m,
              <>
                {t(m)} · {t("Hours")}
                <h2>
                  {data
                    .reduce((s, e) => s + (!i || e.done ? duration(e) : 0), 0)
                    .toLocaleString(locale)}
                </h2>
                Σ ({t("To")} − {t("From")}) · {t(i ? "Completed" : "All")}
              </>,
              detail === m ? "on" : "outline",
            ),
          ),
        )}
      </div>
      <div style={{ overflow: "auto" }}>
        <table>
          <thead>
            <tr>
              {nodes(
                ["Name", "Date", "Hours", "Completed"].map((k) => (
                  <th>{t(k)}</th>
                )),
              )}
            </tr>
          </thead>
          <tbody>
            {nodes(
              data
                .filter((e) => detail !== "Completed" || e.done)
                .map((e) => (
                  <tr>
                    <td>{btn("event:" + e.id, e.name, "link")}</td>
                    <td>{fmt(e.date)}</td>
                    <td>{duration(e).toLocaleString(locale)}</td>
                    <td>{e.done ? "✓" : "—"}</td>
                  </tr>
                )),
            )}
          </tbody>
        </table>
      </div>
    </article>
  );
}
function Campus() {
  const [query, setQuery] = useState("");
  const directory = loc();
  return (
    <article>
      {role === 2 &&
        btn("locationEdit:" + places.length, t("Location") + " +", "primary")}
      <label>
        {t("Search")}
        <input
          type="search"
          value={query}
          onChange={(ev) => setQuery(ev.currentTarget.value)}
        />
      </label>
      <p>Demo · {t("Location")}</p>
      {nodes(
        places.map((_, i) =>
          directory
            .label(i)
            .toLocaleLowerCase()
            .includes(query.toLocaleLowerCase())
            ? btn(
                "place:" + i,
                <>
                  {icon("Building2")}
                  {directory.label(i)}
                  {arrow}
                </>,
                "row place",
              )
            : null,
        ),
      ) || empty()}
    </article>
  );
}
function Body() {
  const next = events().find(upcoming);
  const location = next
    ? db.locations?.[places.indexOf(next.place)]
    : undefined;
  const describe = (e: Lesson) =>
    [e.name, fmt(e.date), hours(e), room(e), e.cancelled ? t("Cancelled") : ""]
      .filter(Boolean)
      .join(" · ");

  switch (page) {
    case "Home":
      return <Home />;
    case "Calendar":
      return <Calendar />;
    case "Campus":
      return <Campus />;
    case "Assistant":
      return (
        <Companion
          key={lang}
          lang={lang}
          role={role}
          today={today}
          items={events()}
          describe={describe}
          icon={icon}
          open={dispatch}
        />
      );
    case "Profile":
      return (
        <div className="person">
          <aside>
            <b className="avatar">
              {names[role]
                .split(" ")
                .map((w) => w[0])
                .join("")}
            </b>
            <h2>{names[role]}</h2>
            <p>Demo · {t(roles[role])} · Europe/Warsaw</p>
            {btn(
              "Assistant",
              <>
                {icon("Sparkles")}
                {t("Assistant")}
              </>,
              "outline",
            )}
            <a href="#walk">{t("Walking route")} ↓</a>
          </aside>
          <section>
            <div className="views">
              {btn("Calendar", t("Calendar"))}
              {btn("Campus", t("Campus"))}
              {btn("Notifications", t("Notifications"))}
            </div>
            <article>
              {role === 2 ? btn("resources", t("Resources"), "primary") : ""}
              {btn("electives", t("Elective courses"), "outline")}
              <label>
                <input
                  type="checkbox"
                  role="switch"
                  name="notify"
                  defaultChecked={!db.muted?.[role]}
                />
                {t("Notify")}
              </label>
              {btn("Reports", t("Reports"), "outline")}
              {role === 0
                ? select("Group", groups, studentGroup(), "membership")
                : ""}

              {select("Appearance", ["System", "Light", "Dark"], theme)}
              <p>
                {btn("accounts", t("Select account"), "primary")}
                {btn("logout", t("Logout"))}
                {btn("reset", t("Reset demo"))}
              </p>
            </article>
            <Route
              key={next?.id}
              lang={lang}
              address={location?.verified ? location.address || "" : ""}
              label={next ? describe(next) : t("No upcoming classes")}
            />
          </section>
        </div>
      );
    case "History":
      return (
        <article>
          {nodes(
            [...(db.audit || [])].reverse().map((x) => (
              <p>
                {moment(x.at)}
                {" · "}
                {x.action}
                {" · "}
                {x.user}
              </p>
            )),
          )}
          {nodes(changes().map(note))}
        </article>
      );
    case "Reports":
      return <Report />;
    case "Requests":
      return (
        <article>
          {role === 1 ? link("electives", "Elective courses") : ""}
          <section id="requests">
            <Requests
              jobs={visibleJobs()}
              admin={role === 2}
              t={t}
              locale={locale}
              merge={mergeDrafts}
              open={(i) => dispatch("job:" + i)}
            />
          </section>
        </article>
      );
    case "Notifications":
      return <Inbox />;
  }
}
function dragStart(ev: React.DragEvent) {
  const a = (ev.target as HTMLElement).closest<HTMLElement>(
    '[data-a^="event:"]',
  );
  if (a && role === 2) ev.dataTransfer.setData("text/plain", a.dataset.a!);
}
function dragOver(ev: React.DragEvent) {
  if (
    role === 2 &&
    (ev.target as HTMLElement).closest<HTMLElement>('[data-a^="date:"]')
  )
    ev.preventDefault();
}
function drop(ev: React.DragEvent) {
  const target = (ev.target as HTMLElement).closest<HTMLElement>(
      '[data-a^="date:"]',
    ),
    value = ev.dataTransfer.getData("text/plain");
  if (
    role === 2 &&
    target &&
    /^event:\d+$/.test(value) &&
    get(value.slice(6))
  ) {
    ev.preventDefault();
    editor([+value.slice(6)], false, target.dataset.a!.slice(5));
  }
}
function render() {
  t = translate(lang);
  locale = languages[lang].toLowerCase();
  document.documentElement.lang = locale;
  document.body.className =
    (role === 2 ? "admin " : "") +
    (collapsed ? "mini " : "") +
    (theme === "Dark" ||
    (theme === "System" && matchMedia("(prefers-color-scheme:dark)").matches)
      ? "dark"
      : "");
  flushSync(() => {
    revision++;
    notifyView?.();
  });
}
function visibleJobs() {
  return role === 2
    ? db.jobs
    : db.jobs.filter(
        (j) =>
          j.author === 1 ||
          (j.author == null &&
            j.items.some((x) => x.before && belongs(x.before)) &&
            j.status !== "Draft"),
      );
}
// The demo controller publishes one snapshot revision per completed action.
let revision = 0;
let notifyView: (() => void) | undefined;
function subscribe(fn: () => void) {
  notifyView = fn;
  return () => {
    notifyView = undefined;
  };
}
function Application() {
  React.useSyncExternalStore(subscribe, () => revision);

  return (
    <div
      key={page + role}
      className={page === "Home" ? "workspace desk" : "workspace"}
      style={{ display: "contents" }}
      onChange={handleChange}
      onDragStart={dragStart}
      onDragOver={dragOver}
      onDrop={drop}
    >
      <Shell />
      <main>
        <div className="heading">
          <h1>
            {page === "Home"
              ? t(now().slice(11, 13) < "12" ? "Good morning" : "Welcome") +
                ", " +
                names[role].split(" ")[0]
              : t(page)}
          </h1>
          <div>
            {icon("CalendarDays")} {fmt(today)}
          </div>
        </div>
        {["Calendar", "Reports"].includes(page) ? (
          role === 2 ? (
            <AdminBar />
          ) : (
            <details>
              <summary>{t("Search")}</summary>
              <div className="flex wrap">
                <CommonFilters />
              </div>
            </details>
          )
        ) : (
          ""
        )}
        <Body />
      </main>
    </div>
  );
}
const toastRoot = createRoot($("#toast"));
let timer: number;
function finish() {
  save();
  dialog.close();
  render();
  toastRoot.render(t("Saved"));
  clearTimeout(timer);
  timer = window.setTimeout(() => toastRoot.render(null), 2000);
}
function download(name: string, type: string, content: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([content], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
}
// Shows the problem inside the open form, so nothing typed so far is lost.
function fail(form: HTMLFormElement, text: string) {
  let box = form.querySelector<HTMLElement>(".formError");
  if (!box) {
    box = document.createElement("p");
    box.className = "formError";
    box.setAttribute("role", "alert");
    form.append(box);
  }
  box.textContent = text;
  box.scrollIntoView({ block: "nearest" });
}
let modalKey = 0;
function modal(title: string, html: ReactNode) {
  flushSync(() =>
    modalRoot.render(
      <div
        key={++modalKey}
        className={page === "Home" ? "workspace desk" : "workspace"}
        style={{ display: "contents" }}
        onChange={handleChange}
        onSubmit={submit}
      >
        <div className="between">
          <h2 id="title">{t(title)}</h2>
          {btn("close", icon("X"), "", "Close")}
        </div>
        {html}
      </div>,
    ),
  );
  dialog.classList.toggle("drawer", title === "Schedule");
  dialog.setAttribute("aria-labelledby", "title");
  dialog.showModal();
  dialog.querySelector("button")!.focus();
}
function dispatch(action: string) {
  let [a, v] = action.split(":"),
    e = get(v);
  switch (a) {
    case "logout":
      sessionStorage.removeItem("demo");
      location.reload();
      return;
    case "reset":
      return modal(
        "Reset demo",
        <>
          {btn("confirmReset", t("Reset demo"), "primary")}
          {btn("close", t("Cancel"))}
        </>,
      );
    case "confirmReset":
      db = seed(today);
      save();
      location.reload();
      return;
    case "close":
      return dialog.close();
    case "collapse":
      collapsed = !collapsed;
      break;
    case "prev":
    case "next": {
      let dir = a === "prev" ? -1 : 1;
      if (page === "Calendar" && mode === "Month") {
        let x = dt(day);
        x.setMonth(x.getMonth() + dir, 1);
        day = iso(x);
      } else
        day = add(day, dir * (page === "Calendar" && mode === "Day" ? 1 : 7));
      break;
    }
    case "today":
      day = today;
      break;
    case "date":
      day = v;
      mode = "Day";
      break;
    case "mode":
      mode = v;
      break;

    case "accounts":
      return modal(
        "Select account",
        nodes(
          roles.map((r, i) =>
            btn("role:" + i, "Demo · " + t(r) + " · " + names[i], "row"),
          ),
        ),
      );
    case "role":
      detail = "";
      unreadOnly = false;
      role = demoSession(v).role;
      sessionStorage.demo = v;
      page = role === 2 ? "Calendar" : "Home";
      filters = {};
      selected = [];
      day = today;
      mode = "Day";
      break;
    case "export":
      return modal(
        "ICS",
        nodes(
          ["Week", "Month", "Semester", "Schedule", "Elective courses"].map(
            (k) => btn("ics:" + k, t(k), "row"),
          ),
        ),
      );
    case "ics": {
      const items = e
        ? [e]
        : events().filter((x) =>
            v === "Week"
              ? monday(x.date) === monday(day)
              : v === "Month"
                ? x.date.slice(0, 7) === day.slice(0, 7)
                : v === "Elective courses"
                  ? x.type === "Elective"
                  : v === "Semester"
                    ? term(x.date) === term(day)
                    : true,
          );
      if (!items.length) return modal("ICS", empty());
      return download(
        "GUMed.ics",
        "text/calendar;charset=utf-8",
        calendarFile(items, room),
      );
    }
    case "history":
      return modal(
        "History",
        nodes(
          changes()
            .filter((x) => x.after.id === +v)
            .map(compare),
        ) || empty(),
      );
    case "event":
      if (!e) return;
      return modal(
        "Schedule",
        <>
          {summary(e)}
          {btn("history:" + v, t("History"))}
          {btn("ics:" + v, "ICS", "outline")}
          {e.async ? "" : link("place:" + places.indexOf(e.place), "Direction")}
          {role
            ? btn(
                "edit:" + v,
                t(role === 1 ? "Request change" : "Edit"),
                "primary",
              )
            : ""}
          {role === 2 ? btn("copy:" + v, t("Copy")) : ""}
          {role === 2 &&
          !e.done &&
          !e.cancelled &&
          e.date + "T" + e.end <= now()
            ? btn("done:" + v, t("Mark completed"))
            : ""}
        </>,
      );
    case "done":
      if (!e) return;
      audit(t("Completed") + " · " + e.name);
      db.events = db.events.map((x) => (x === e ? { ...e, done: true } : x));
      return finish();
    case "place":
      return modal("Location", loc().details(+v));
    case "locationEdit":
      return modal("Location", loc().form(+v));
    case "electives": {
      const items = db.events
        .filter(
          (x) =>
            x.type === "Elective" &&
            !x.cancelled &&
            x.date >= today &&
            (role === 2 ||
              (role === 1 && belongs(x)) ||
              (!role && includesStudent(x))),
        )
        .sort((a, b) => a.date.localeCompare(b.date));
      return modal(
        "Elective courses",
        <>
          <p>{t("Not registered")}</p>
          {nodes(
            items.map((x) => (
              <>
                {summary(x)}
                {role
                  ? btn("copy:" + x.id, t("New event"), "outline")
                  : btn(
                      "join:" + x.id,
                      t(joined(x) ? "Remove from calendar" : "Add to calendar"),
                      "primary",
                    )}
              </>
            )),
          ) || empty()}
        </>,
      );
    }
    case "join":
      if (!e) return;
      {
        if (!joined(e)) {
          const clash = db.events.filter(
            (x) =>
              belongs(x) &&
              !x.cancelled &&
              !x.async &&
              !e.async &&
              x.date === e.date &&
              x.start < e.end &&
              e.start < x.end,
          );
          if (clash.length)
            return modal(
              "Conflicts",
              <>
                {nodes(clash.map(summary))}
                {btn("accept:" + v, t("Add to calendar"), "primary")}
                {btn("close", t("Cancel"))}
              </>,
            );
        }
        return toggle(e);
      }
    case "accept":
      if (!e) return;
      return toggle(e);
    case "search":
      modal("Search", <SearchResults />);
      dialog.querySelector("input")!.focus();
      return;
    case "terms":
      return modal(
        "Semester",
        <>
          {nodes(
            (db.terms || []).map((x) => (
              <p>
                {x.name}
                {" · "}
                {x.from}
                {" – "}
                {x.to}
              </p>
            )),
          )}
          <form id="term">
            {field("Name", "")}
            {field("From", today, "date")}
            {field("To", add(today, 120), "date")}
            <button className="primary">{t("Save")}</button>
          </form>
        </>,
      );
    case "resources":
      return modal(
        "Resources",
        <>
          {btn("terms", t("Semester"), "row")}
          {nodes(
            Object.keys(catalogs).map((k, i) =>
              btn(
                "resource:" + k,
                t(catalogLabels[i]) + " · " + catalogs[k].length,
                "row",
              ),
            ),
          )}
          {btn("History", t("History"), "row")}
        </>,
      );
    case "resource": {
      if (v === "places")
        return modal(
          "Location",
          <>
            {nodes(
              places.map((p, i) => btn("place:" + i, loc().label(i), "row")),
            )}
            {btn(
              "locationEdit:" + places.length,
              t("Location") + " +",
              "primary",
            )}
          </>,
        );
      return modal(
        catalogLabels[Object.keys(catalogs).indexOf(v)],
        <>
          <p>{catalogs[v].join(" · ")}</p>
          <form id="catalog" data-key={v}>
            {field("Name", "")}
            <button className="primary">{t("Save")}</button>
          </form>
        </>,
      );
    }
    case "read":
      db.read[role] = db.changes.length;
      return finish();
    case "unread":
    case "all":
      unreadOnly = a === "unread";
      break;
    case "note": {
      const id = db.changes.length - Number(v);
      db.seen ??= [[], [], []];
      if (!db.seen[role].includes(id)) db.seen[role].push(id);
      save();
      dialog.onclose = () => {
        dialog.onclose = null;
        render();
        const target =
          Array.from(root.querySelectorAll("button")).find(
            (b) => b.dataset.a === action,
          ) || root.querySelector<HTMLElement>("[data-a=unread]");
        target?.focus({ preventScroll: true });
      };
      return modal(
        "Notifications",
        <>
          {compare(db.changes[+v])}
          {btn(
            "event:" + db.changes[+v].after.id,
            t("View details"),
            "primary",
          )}
        </>,
      );
    }
    case "inspect":
      return modal(
        "Conflicts",
        nodes(conflicts(db.events).map((x) => x.html)) || empty(),
      );
    case "copy":
      if (!e) return;
      return editor([+v], true, add(e.date, 7));
    case "copyWeek":
      return modal(
        "Copy",
        <form id="copyWeek">
          {field("Date", add(monday(day), 7), "date")}
          {field("Reason", "", "text", { pattern: ".*\\S.*" })}
          <button className="primary">{t("Draft")}</button>
        </form>,
      );
    case "edit":
      return editor([+v]);
    case "bulk":
      return selected.length
        ? editor(selected)
        : modal("Select", t("No results"));
    case "new":
      return editor([]);
    case "job": {
      const jobs = visibleJobs();
      return jobPanel(db.jobs.indexOf(jobs[+v]));
    }
    case "reject":
      if (role !== 2 || !["Draft", "Pending"].includes(db.jobs[+v]?.status))
        return;
      audit(t("Rejected") + " · " + db.jobs[+v].items[0].after.name);
      db.jobs[+v].status = "Rejected";
      return finish();
    case "publish": {
      let j = db.jobs[+v];
      if (role !== 2 || !["Draft", "Pending"].includes(j?.status)) return;
      if (blocked(j)) return jobPanel(+v);
      for (let x of j.items) {
        if (JSON.stringify(x.before) === JSON.stringify(x.after)) continue;
        x.after = {
          ...x.after,
          revision: (x.before?.revision || 0) + 1,
          updated: Date.now(),
        };
        db.events = db.events
          .filter((e) => e.id !== x.after.id)
          .concat(x.after);
        db.changes.unshift({ ...x, stamp: Date.now(), actor: role });
      }
      audit(t("Publish") + " · " + j.items[0].after.name);
      j.version = (db.version || 0) + 1;
      db.version = j.version;
      j.published = Date.now();
      j.status = "Approved";
      return finish();
    }
    case "metric":
      detail = v;
      break;
    case "print":
      window.print();
      return;
    case "csv": {
      // The byte order mark makes Excel read Polish letters correctly.
      return download(
        "schedule.csv",
        "text/csv;charset=utf-8",
        "\uFEFF" +
          [
            ["Name", "Date", "From", "To", "Hours", "Completed"].map(t),
            ...reports()
              .filter((e) => detail !== "Completed" || e.done)
              .map((e) => [
                e.name,
                e.date,
                e.start,
                e.end,
                duration(e),
                e.done ? "✓" : "",
              ]),
          ]
            .map((r) =>
              r
                .map(
                  (x) =>
                    '"' +
                    String(x)
                      .replace(/^([=+@\t\r-])/, "'$1")
                      .replaceAll('"', '""') +
                    '"',
                )
                .join(","),
            )
            .join("\r\n"),
      );
    }
    default:
      page = a;
      window.scrollTo(0, 0);
  }
  dialog.close();
  render();
  Array.from(document.querySelectorAll<HTMLElement>("[data-a]"))
    .find((x) => x.dataset.a === action)
    ?.focus({ preventScroll: true });
}
function SearchResults() {
  const [query, setQuery] = useState("");
  const items = db.events.filter(
    (x) =>
      belongs(x) || (role === 0 && x.type === "Elective" && includesStudent(x)),
  );
  return (
    <>
      <label>
        {t("Search")}
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.currentTarget.value)}
        />
      </label>
      <section id="results">
        {query && (lookup(items, places, loc(), query, t, btn) || empty())}
      </section>
    </>
  );
}
function handleChange(ev: React.FormEvent) {
  const f = ev.target as HTMLInputElement;
  if (f.closest("#requests") || f.name === "Search" || dialog.open) return;
  let v = f.value,
    n = f.name;
  if (!v && f.type === "date") return;
  if (n === "notify") {
    db.muted ??= {};
    db.muted[role] = !f.checked;
    save();
  } else if (n === "membership") {
    db.studentGroup = v;
    filters = {};
    save();
  } else if (n === "Appearance") localStorage.theme = theme = v;
  else if (dialog.open) return;
  else if (n.startsWith("filter-")) {
    filters[n.slice(7)] = v;
    // Classes hidden by a filter must not stay selected for a bulk edit.
    selected = [];
  } else if (n === "From") from = v;
  else if (n === "To") to = v;
  else if (f.dataset.id) {
    let id = +f.dataset.id;
    selected = f.checked
      ? selected.concat(id)
      : selected.filter((i) => i !== id);
    render();
    return;
  }
  render();
  document.getElementsByName(n)[0]?.focus();
}
window.onstorage = (ev) => {
  // Language, theme and feedback also live in localStorage; ignore those.
  if (ev.key !== null && ev.key !== "campus") return;
  db = store.read() || seed(today);
  loadCatalogs();
  selected = selected.filter((id) => get(id));
  dialog.close();
  render();
};
matchMedia("(prefers-color-scheme:dark)").onchange = render;
render();
appRoot.render(<Application />);

let tick = now();
setInterval(() => {
  const stamp = now();
  if (stamp === tick || dialog.open) return;
  const newDay = today !== stamp.slice(0, 10);
  if (day === today) day = stamp.slice(0, 10);
  today = stamp.slice(0, 10);
  tick = stamp;
  if (page === "Home" || page === "Calendar" || newDay) {
    const focus = (document.activeElement as HTMLElement)?.dataset.a;
    render();
    if (focus)
      Array.from(root.querySelectorAll("button"))
        .find((b) => b.dataset.a === focus)
        ?.focus({ preventScroll: true });
  }
}, 10000);
