import { initialLanguage, LanguageSwitch } from "./LanguageSwitch";
import "./app.css";
import { Companion } from "./companion";
import { CampusMap, PlaceMap } from "./campus";
import { walk } from "./walks";
import {
  askedDay,
  askedRoom,
  mentions,
  understand,
  type Draft,
} from "./commands";
import { CommandBar, type Option } from "./commandBar";
import { Calendars, kinds, type Kind } from "./filters";
import { Tray, type Task, type Tasks } from "./tray";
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
  years,
  roles,
  names,
  seed,
} from "./demo";
import { Requests, type Stage } from "./versions";
import {
  AuthError,
  closeSession,
  current,
  refresh,
  type Account,
} from "./auth";
import { Avatar, Overview, Settings } from "./profile";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import { arrive, leave, menuMark, travel, turn } from "./transitions";
import React, { useState, type ReactNode } from "react";
import { nodes, type Translate, type Button, type Field } from "./ui";
import type { CampusData, Course, Lesson, Notice, Change, Job } from "./domain";

import { formatInTimeZone } from "date-fns-tz";
import { directory, lookup } from "./features";
import {
  assigned,
  conflicts,
  conflictsOf,
  conflictsWaiting,
  freePlaces,
  freeTimes,
  matches,
  type Conflict,
} from "./conflicts";
import { Arrange, Status, whyNot, type Tab } from "./arrange-view";
import * as arranging from "./arrange";
import { ConflictCheck } from "./conflictCheck";
import * as cloud from "./cloud";
import { Coordinators, target as yearToConfirm } from "./coordinators";
import {
  academicOf,
  firstYear,
  holds,
  lasts,
  partsOf,
  same,
  trackOf,
  tracksOf,
  yearName,
  type Coordinator,
  type Track,
} from "./years";
import {
  now,
  zone,
  upcoming,
  store,
  calendarFile,
  validTime,
  instant,
} from "./domain";
import {
  Plate,
  Timetable,
  lanes,
  minutes,
  type Look,
  type Moving,
} from "./timetable";
import {
  languages,
  localeOf,
  storedName,
  bothNames,
  translate,
  translateName,
} from "./lang";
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
  DoorOpen,
  CalendarClock,
  CalendarX,
  Maximize2,
  LocateFixed,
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
  DoorOpen,
  CalendarClock,
  CalendarX,
  Maximize2,
  LocateFixed,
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

/** An employee who also arranges a year or everything has two views: own
    classes, or the timetable as role 2. Who teaches nothing has only that one. */
const roleOf = (person: Account | null) =>
  person
    ? (person.planner || myYears().length) &&
      !(person.teacher && localStorage.getItem("gumed-scope") === "own")
      ? 2
      : person.role
    : Number(sessionStorage.demo);
/** Who arranges which year. The demo has made-up people, like all its data. */
const yearsNow = (): Coordinator[] =>
  db.years ||
  (account
    ? []
    : [1, 2, 3, 4, 5, 6].flatMap((year) =>
        (["PL", "EN"] as const).map((program, i) => ({
          person: "demo" + ((year + i) % 3),
          name: teachers[(year + i) % 3],
          program,
          year,
          academic: academicOf(today),
        })),
      ));
/** The years that the signed-in person arranges. */
const myYears = () =>
  account
    ? yearsNow().filter((x) => x.person === account!.id && lasts(x, today))
    : [];
/** Arranges every year, not only some of them. */
const whole = () =>
  role === 2 && (!account || account.role === 2 || !!account.planner);
/** A class with at least one group from the years of this person. */
const arranges = (e?: Lesson | null) =>
  role === 2 &&
  !!e &&
  (whole() || tracksOf(e).some((x) => holds(myYears(), x)));
/** The same for a group, whatever the academic year. */
const arrangesGroup = (g: string) =>
  whole() || myYears().some((x) => same(x, trackOf(g, x.academic)));
const trackName = (x: Track) =>
  x.year ? `${t("Year")} ${x.year} ${x.program}` : t("Other groups");
/** Years with the people who arrange them, in words. */
const keepers = (tracks: Track[]) =>
  tracks
    .filter((x, i) => tracks.findIndex((y) => same(x, y)) === i)
    .map((x) => {
      const people = yearsNow().filter((y) => same(x, y) && lasts(y, today));
      return `${trackName(x)}: ${
        people.map((y) => tn(y.name)).join(", ") ||
        t(x.year ? "No coordinator" : "Whole timetable").toLowerCase()
      }`;
    })
    .join("; ");
/** Why this person may only look at a class; empty when they may change it. */
const locked = (e: Lesson) =>
  role !== 2 || e.id < 0 || arranges(e)
    ? ""
    : `${t("View only")}. ${keepers(tracksOf(e))}.` +
      (e.teacher === lecturer() ? " " + t("Own class of another year") : "");
/** A coordinator starts with the own year; the filter can show the others. */
const startFilters = (): Record<string, string> => {
  const mine = myYears(),
    now = mine.filter((x) => x.academic === academicOf(today)),
    found = new Set((now.length ? now : mine).map((x) => x.year));
  return role === 2 && !whole() && found.size === 1
    ? { year: String([...found][0]) }
    : {};
};
let today = now().slice(0, 10);
// An own account shares one plan on the server; the demo keeps its own here.
let account = current(),
  db: CampusData = account
    ? cloud.cached(account.id) || cloud.empty()
    : store.read() || seed(today),
  role: number = roleOf(account),
  page = role === 2 ? "Calendar" : "Home",
  day = today,
  // Until a day is chosen by hand, Start shows the day of the next class.
  chosen = false,
  mode = "Week",
  // The same choice for the agenda on Start.
  agenda = "Day",
  lang = initialLanguage(),
  theme = localStorage.theme || "System",
  collapsed = false,
  filters: Record<string, string> = {},
  // Rooms, lecturers and groups without a tick, and which of them give colour.
  hidden: Record<Kind, string[]> = { place: [], teacher: [], group: [] },
  colours: Kind = "place",
  selected: number[] = [],
  from = add(today, -7),
  to = add(today, 7),
  detail = "",
  filterKey = 0,
  t: Translate,
  tn: Translate,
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
  units = ["Faculty of Medicine"];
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
  for (const { name } of db.events)
    if (!catalogs.subjects.includes(name)) catalogs.subjects.push(name);
  for (const [key, values] of Object.entries(db.catalogs || {}))
    if (catalogs[key])
      for (const x of values)
        if (!catalogs[key].includes(x)) catalogs[key].push(x);
}
loadCatalogs();
const yearOf = (e: Pick<Lesson, "group" | "year">) =>
  e.year || e.group.match(/^M(\d+)/)?.[1] || "2";
const programOf = (e: Pick<Lesson, "group" | "program">) =>
  e.program ||
  (trackOf(e.group, 0).program === "EN" ? programs[1] : programs[0]);
const includesStudent = (e: Lesson) =>
  assigned(e).some((g) => matches(g, studentGroup()));
const person = () => account?.name || names[role];
/** The lecturer whose classes an employee sees. */
const lecturer = () => (account ? account.teacher : teachers[0]);
/** Choices of an own account. The demo roles keep theirs in the shared data. */
const own = () =>
  account &&
  ((db.people ??= {})[account.id] ??= { joined: [], read: 0, seen: [] });
const muted = () => (account ? !!own()!.muted : !!db.muted?.[role]);
const studentGroup = () => account?.group || db.studentGroup || "M2/A/1";
function save() {
  if (account) {
    cloud.keep(account.id, db);
    void saveChoices();
    return;
  }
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
/** What the server knows about the choices of this person. */
let choicesThere = account ? JSON.stringify(own()) : "";
async function saveChoices() {
  const mine = own(),
    text = JSON.stringify(mine);
  if (!mine || text === choicesThere) return;
  const before = choicesThere;
  choicesThere = text;
  try {
    await cloud.choose(mine);
  } catch {
    // Without a connection the next save or refresh tries again.
    choicesThere = before;
  }
}
/** Takes the newest plan; an open window waits, so nothing moves under it. */
let syncing: Promise<void> | undefined;
async function sync(force = false) {
  if (!account || (!force && (dialog.open || document.hidden))) return;
  await syncing?.catch(() => {});
  syncing = (async () => {
    await saveChoices();
    if (!account || JSON.stringify(own()) !== choicesThere) return;
    const before = choicesThere,
      next = await cloud.load(account.id, loaded ? db.version : undefined);
    // Chosen while the answer was on its way: the next round sends it first.
    if (!next || JSON.stringify(own()) !== before) return;
    if (!force && dialog.open) return;
    db = next;
    choicesThere = JSON.stringify(own());
    loaded = true;
    // A right given or taken back meanwhile counts at once.
    if (account.role === 1 && next.whole !== undefined)
      account = { ...account, planner: next.whole };
    const was = role;
    role = roleOf(account);
    if (role !== was) {
      filters = startFilters();
      showAll();
    }
    cloud.keep(account.id, db);
    loadCatalogs();
    selected = selected.filter((id) => get(id));
    if (!force) render();
  })();
  try {
    await syncing;
  } finally {
    syncing = undefined;
  }
}
let loaded = false,
  sending = false;
/** Changes the shared plan; the server checks the rules once more. */
async function send(
  work: () => Promise<number | void>,
  done: (request: number) => void = () => {},
  form?: HTMLFormElement,
) {
  if (sending) return;
  sending = true;
  dialog.setAttribute("aria-busy", "true");
  try {
    const request = await work();
    // It is saved; without the newest plan now, the next round brings it.
    await sync(true).catch(() => {});
    finish();
    const i = db.jobs.findIndex((j) => j.id === request);
    if (i >= 0) done(i);
  } catch (error) {
    const text = t(error instanceof AuthError ? error.message : "Server error");
    // The plan may have changed meanwhile, so show it as it is now.
    await sync(true).catch(() => {});
    if (form?.isConnected) fail(form, text);
    else {
      render();
      modal("Not saved", <p role="alert">{text}</p>);
    }
  } finally {
    sending = false;
    dialog.removeAttribute("aria-busy");
  }
}
const decide = (j: Job, step: Parameters<typeof cloud.decide>[1]) =>
  send(
    () => cloud.decide(j.id!, step),
    (i) => step === "publish" && jobPanel(i),
  );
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
/** Opens the building of a class, with the way there from the class before. */
const placeOf = (e: Lesson) => "place:" + places.indexOf(e.place) + ":" + e.id;
const loc = () =>
  directory({
    db,
    places,
    rooms,
    field,
    btn,
    t,
    tn,
    role: whole() ? 2 : Math.min(role, 1),
  });
// Every building keeps one colour in all views, like the lines on a corridor floor.
const tone = (i: number) => (i < 0 ? "toneNone" : "tone" + (i % 6));
const look = (e: Lesson): Look => {
  const i = e.async ? -1 : places.indexOf(e.place);
  return {
    number: e.async ? "Online" : i < 0 ? "?" : loc().number(i),
    place: e.async ? "Online" : tn(e.place),
    tone: tone(i),
  };
};
/** Every room, lecturer or group; its position decides about its colour. */
const everyone = (kind: Kind) => [
  ...new Set([
    ...catalogs[
      { place: "places", teacher: "teachers", group: "groups" }[kind]
    ],
    ...db.events.map((e) => e[kind]),
  ]),
];
/** In the calendar the colours can stand for lecturers or groups instead. */
const paint = (e: Lesson): Look =>
  colours === "place" || e.async
    ? look(e)
    : {
        ...look(e),
        tone: tone(everyone(colours).indexOf(storedName(e[colours]))),
      };
const room = (e: Lesson) =>
  e.async
    ? "Online"
    : places.includes(e.place)
      ? loc().label(places.indexOf(e.place))
      : tn(e.place);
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
const field: Field = (name, value, type = "text", props = {}) => (
  <label>
    {t(name)}
    <input name={name} defaultValue={value} type={type} required {...props} />
  </label>
);
/** The same class with its names in the chosen language, for display only. */
const localized = (e: Lesson): Lesson => ({
  ...e,
  name: tn(e.name),
  teacher: tn(e.teacher),
});
const nameLists = [
  "Name",
  "Location",
  "Lecturer",
  "Group",
  "Program",
  "Unit",
  "Year",
];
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
          {nameLists.includes(s) && x !== "All" ? tn(x) : termName(x)}
        </option>
      ))}
    </select>
  </label>
);
const empty = (text = "No results") => <p className="empty">{t(text)}</p>;
const catalogLabels = [
  "Location",
  "Lecturer",
  "Group",
  "Program",
  "Year",
  "Unit",
  "Name",
];
const audit = (action: string, detail: string | number) => {
  db.audit ??= [];
  db.audit.push({
    action,
    detail: String(detail),
    user: person(),
    at: Date.now(),
  });
};
const joined = (e: Lesson) => {
  const list = (own() || db).joined;
  return list.includes(e.id) || list.includes(e.name);
};
function toggle(e: Lesson) {
  const mine = own() || db;
  mine.joined = mine.joined.flatMap((k) =>
    typeof k === "string"
      ? db.events
          .filter((x) => x.type === "Elective" && x.name === k)
          .map((x) => x.id)
      : [k],
  );
  mine.joined = joined(e)
    ? mine.joined.filter((k) => k !== e.id)
    : mine.joined.concat(e.id);
  finish(joined(e) ? "Added to your plan" : "Removed from your plan");
}
const belongs = (e: Lesson) =>
  role === 2
    ? // A coordinator may look at other years, but only in the calendar.
      ["Calendar", "Reports"].includes(page) ||
      arranges(e) ||
      e.teacher === lecturer()
    : role === 1
      ? e.teacher === lecturer()
      : includesStudent(e) && (e.type !== "Elective" || joined(e));
/** What this person can move or has to settle. */
const tasked = (e: Lesson) => (role === 2 ? arranges(e) : belongs(e));
const events = (from = db.events) =>
  from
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
            (k === "group" && assigned(e).some((g) => matches(g, v))) ||
            // A lecture for several years belongs to each of them.
            (k === "year" &&
              assigned(e).some((g) => trackOf(g, 0).year === +v)),
        ),
    )
    .filter(
      (e) =>
        !["Calendar", "Reports"].includes(page) ||
        !(
          (!e.async && hidden.place.includes(e.place)) ||
          hidden.teacher.includes(e.teacher) ||
          assigned(e).every((g) => hidden.group.includes(g))
        ),
    )
    .sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
const get = (id: string | number) => db.events.find((e) => e.id === Number(id));
/** Changes in own years matter also while own classes are open. */
const concerns = (e: Lesson) =>
  belongs(e) || (role === 1 && tracksOf(e).some((x) => holds(myYears(), x)));
const changes = () =>
  db.changes
    .map((x, i) => ({ ...x, i }))
    .filter((x) => [x.before, x.after].some((e) => e && concerns(e)))
    .sort((a, b) => urgent(b) - urgent(a));
const urgent = (x: Notice) =>
  +[x.before, x.after].some(
    (e) => e && e.date >= today && e.date <= add(today, 1),
  );
const pages: Record<string, string> = {
  Home: "House",
  Calendar: "CalendarDays",
  Campus: "MapPin",
  Notifications: "Bell",
  Requests: "ClipboardList",
  Reports: "ChartColumn",
  Years: "GraduationCap",
  Profile: "UserRound",
  Settings: "UserRound",
  Assistant: "Sparkles",
  History: "Clock3",
};
const allowed = (p: string) =>
  p in pages &&
  (p !== "Requests" || role > 0) &&
  (p !== "Years" || whole()) &&
  (p !== "History" || role > 1);
const changeLanguage = (i: number) => {
  lang = i;
  render();
};
function Shell() {
  const brand = btn(
    "landing",
    <>
      <b className="logo">{icon("CalendarDays")}</b>
      <strong>GUMed Schedule</strong>
    </>,
    "brand",
    "GUMed Schedule",
  );
  const item = (p: string) => (
    <button
      type="button"
      key={p}
      data-a={p}
      className={p === "Profile" ? "phoneOnly" : ""}
      aria-current={
        page === p || (p === "Profile" && page === "Settings")
          ? "page"
          : undefined
      }
      onClick={() => dispatch(p)}
    >
      {icon(pages[p])}
      <span>{t(p)}</span>
      {p === "Notifications" && !muted() && changes().some(unread) ? (
        <b className="dot">
          <span className="sr">{t("Unread")}</span>
        </b>
      ) : p === "Requests" && visibleJobs().some(open) ? (
        <b className="dot">
          <span className="sr">{t("To do")}</span>
        </b>
      ) : (
        ""
      )}
    </button>
  );
  return (
    <>
      <aside className="side">
        {brand}
        <nav aria-label={t("Menu")}>
          {["Home", "Calendar", "Campus", "Notifications"].map(item)}
          {role ? item("Requests") : ""}
          {role === 2 ? item("Reports") : ""}
          {whole() ? item("Years") : ""}
          {item("Profile")}
        </nav>
        <div className="navFooter">
          <LanguageSwitch value={lang} change={changeLanguage} />
        </div>
      </aside>
      <header className="top">
        {role === 2 ? btn("collapse", icon("Menu"), "collapse", "Menu") : ""}
        {brand}
        {btn(
          "search",
          <>
            {icon("Search")}
            <span>{t("Search classes, people and rooms")}</span>
          </>,
          "searchBox",
        )}
        {btn(
          "Assistant",
          <>
            {icon("Sparkles")}
            <span>{t("Assistant")}</span>
          </>,
          page === "Assistant" ? "assistant on" : "assistant",
          "Assistant",
        )}
        {btn(
          "Profile",
          <>
            <Avatar name={person()} photo={account?.photo} />
            <span>
              {person()}
              <small>
                {title()}
                {account ? "" : " (demo)"}
              </small>
            </span>
            <span className="sr">{t("Profile")}</span>
          </>,
          ["Profile", "Settings"].includes(page) ? "profile on" : "profile",
        )}
      </header>
    </>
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
      <span className={`tag type c${types.indexOf(e.type)}`}>{t(e.type)}</span>
    </>
  );
}
const whereabouts = (e: Lesson) =>
  look(e).place + (role ? ", " + assigned(e).join(", ") : "");
function EventCard({ e }: { e: Lesson }) {
  return (
    <div className="row">
      {arranges(e) && page === "Calendar" && mode === "Agenda" ? (
        <input
          aria-label={`${t("Select")} ${tn(e.name)}`}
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
          <Plate look={page === "Calendar" ? paint(e) : look(e)} />
          <span className="grow">
            <strong className={e.cancelled ? "struck" : ""}>
              {tn(e.name)}
            </strong>
            <small>{whereabouts(e)}</small>
          </span>
          <span className="labels">
            <Badges e={e} />
          </span>
        </>,
        "event",
      )}
    </div>
  );
}
const board = (
  columns: { date: string; heading?: ReactNode }[],
  compact = false,
  moving?: Moving,
) => {
  const list = events(moving?.all);
  return (
    <Timetable
      columns={columns.map((c) => ({
        ...c,
        items: list.filter((e) => e.date === c.date).map(localized),
      }))}
      compact={compact}
      today={today}
      clock={now().slice(11)}
      movable={role === 2}
      moving={moving}
      look={page === "Calendar" ? paint : look}
      badges={(e) => <Badges e={e} />}
      detail={whereabouts}
      open={(a) =>
        // A class that is not published yet has no details to show.
        dispatch(get(a.split(":")[1]) ? a : "mode:Arrange")
      }
      t={t}
    />
  );
};
function Agenda({ d }: { d: string }) {
  const items = events().filter((e) => e.date === d);
  if (!items.length) return empty();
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
                {t("Break")}{" "}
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
const unread = (x: { i: number }) => {
  const mine = own();
  return (
    noticeId(x) > (mine ? mine.read : db.read[role]) &&
    !(mine ? mine.seen : db.seen?.[role])?.includes(noticeId(x))
  );
};
function Inbox() {
  const all = changes(),
    pending = all.filter(unread);
  return (
    <article className="panel">
      <div className="between">
        <div className="switch">
          {btn("all", t("All"), !unreadOnly ? "active" : "")}
          {btn(
            "unread",
            t("Unread") + " (" + pending.length + ")",
            unreadOnly ? "active" : "",
          )}
        </div>
        {pending.length ? btn("read", t("Mark all as read"), "link") : ""}
      </div>
      {nodes((unreadOnly ? pending : all).map(note)) ||
        empty(unreadOnly ? "You are up to date" : "No changes yet")}
    </article>
  );
}
function Week() {
  const busy = new Set(events().map((e) => e.date));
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
              <span className="sr">{fmt(d, { month: "long" })}</span>
              <i className={busy.has(d) ? "has" : ""}></i>
            </>,
            day === d ? "active" : d === today ? "today" : "",
          );
        }),
      )}
    </div>
  );
}
const Controls = () => (
  <div className="flex">
    {btn("prev", icon("ChevronLeft"), "", "Earlier")}
    {btn("today", t("Today"), "outline")}
    {btn("next", arrow, "", "Later")}
  </div>
);
/** What the calendar or the agenda on Start shows now. */
const view = () => (page === "Home" ? agenda : mode);
const Views = ({ list }: { list: string[] }) => (
  <div className="switch">
    {list.map((m) => (
      <button
        type="button"
        key={m}
        data-a={"mode:" + m}
        aria-pressed={view() === m}
        className={view() === m ? "active" : ""}
        onClick={() => dispatch("mode:" + m)}
      >
        {t(m === "Agenda" ? "List" : m)}
      </button>
    ))}
  </div>
);
/** "3 zajęcia", "5 zajęć" */
const howMany = (n: number) =>
  n +
  " " +
  t(
    { one: "class one", few: "class few" }[
      new Intl.PluralRules(locale).select(n) as string
    ] || "class many",
  );
const span = (total: number) =>
  [
    Math.floor(total / 60) ? Math.floor(total / 60) + " h" : "",
    total % 60 ? (total % 60) + " min" : "",
  ]
    .filter(Boolean)
    .join(" ");
function countdown(e: Lesson) {
  const clock = now().slice(11);
  if (e.date === today && e.start <= clock)
    return minutes(e.start) === minutes(clock)
      ? t("Starts now")
      : t("In progress, ends at") + " " + time(e.end);
  if (e.date === today)
    return t("Starts in") + " " + span(minutes(e.start) - minutes(clock));
  return (
    t("Next classes") +
    ": " +
    (e.date === add(today, 1)
      ? t("Tomorrow").toLowerCase()
      : fmt(e.date, { weekday: "long", day: "numeric", month: "long" }))
  );
}
/** The class under way, or else the next one. */
function comingNext() {
  const list = events(),
    stamp = now();
  return (
    list.find(
      (x) =>
        !x.cancelled &&
        !x.async &&
        x.date === today &&
        x.date + "T" + x.start <= stamp &&
        x.date + "T" + x.end > stamp,
    ) || list.find(upcoming)
  );
}
/** Start opens on the day of the class on its sign: once today is over, the
    plan below must not still say "Today" while the sign says "Tomorrow". */
function startDay() {
  const left = events().some(
    (x) => x.date === today && !x.async && x.date + "T" + x.end > now(),
  );
  return left ? today : comingNext()?.date || today;
}
/** For a lecturer: the next class they teach, in one quiet row. */
function NextTaught({ e }: { e: Lesson }) {
  return (
    <section className="panel nextUp">
      <Plate look={look(e)} />
      <div className="grow">
        <p className="signWhen">{countdown(e)}</p>
        <h2>{tn(e.name)}</h2>
        <p>
          {[hours(e), look(e).place, ...assigned(e)].filter(Boolean).join(", ")}
        </p>
      </div>
      <div className="flex">
        {btn("event:" + e.id, t("View details"), "outline")}
        {e.async ? "" : btn(placeOf(e), t("Directions"), "outline")}
      </div>
    </section>
  );
}
/** A student's next class as a door sign: the room first. With the whole plan
    there is no "next class" of one's own, so the tasks come first instead. */
function NextClass() {
  const list = events(),
    stamp = now(),
    e = comingNext();
  if (!e) {
    const ended = !db.events.some((x) => x.date >= today);
    return (
      <section className="sign hero toneNone">
        <div className="signText">
          <h2>{t("No upcoming classes")}</h2>
          <p>{t(ended ? "Demo plan ended" : "Check another date")}</p>
          <div className="signActions">
            {ended
              ? btn("reset", t("Reset demo"), "white")
              : btn("Calendar", t("Open calendar"), "white")}
          </div>
        </div>
      </section>
    );
  }
  if (role === 2) return null;
  if (role) return <NextTaught e={e} />;
  const l = look(e);
  // During a class the next question is where to go after it.
  const after =
    e.date + "T" + e.start <= stamp
      ? list.find((x) => upcoming(x) && x.date === e.date)
      : undefined;
  const dayList = list.filter(
      (x) => x.date === e.date && !x.async && !x.cancelled,
    ),
    from = Math.min(...dayList.map((x) => minutes(x.start))),
    to = Math.max(...dayList.map((x) => minutes(x.end))),
    at = (m: number) => (100 * (m - from)) / (to - from) + "%",
    current = minutes(stamp.slice(11)),
    // One class at a time leaves room for names on the line of the day.
    named = lanes(dayList).every((x) => x.of === 1);
  return (
    <section className={"sign hero " + l.tone}>
      <div className="signRoom">
        <span>{e.async ? "" : t("Room")}</span>
        <b className={l.number.length > 4 ? "long" : ""}>{l.number}</b>
        <span>{l.place}</span>
      </div>
      <div className="signText">
        <p className="signWhen">{countdown(e)}</p>
        <h2>{tn(e.name)}</h2>
        <p>
          <strong>{hours(e)}</strong>
        </p>
        <p>
          {t(e.type)}, {tn(e.teacher)}
        </p>
        <div className="signActions">
          {btn("event:" + e.id, t("View details"), "white")}
          {e.async ? "" : btn(placeOf(e), t("Directions"), "ghost")}
        </div>
      </div>
      {dayList.length > 1 && (
        <div className={"dayRail" + (named ? " named" : "")} aria-hidden="true">
          <b>{time(dayList.map((x) => x.start).sort()[0])}</b>
          <span>
            {dayList.map((x) => (
              <i
                key={x.id}
                className={
                  x.id === e.id
                    ? "current"
                    : x.date + "T" + x.end <= stamp
                      ? "gone"
                      : ""
                }
                style={{
                  left: at(minutes(x.start)),
                  right: `calc(100% - ${at(minutes(x.end))})`,
                }}
              >
                {named && (
                  <>
                    <strong>{tn(x.name)}</strong>
                    <small>
                      {time(x.start)}, {t("Room").toLowerCase()}{" "}
                      {look(x).number}
                    </small>
                  </>
                )}
              </i>
            ))}
            {e.date === today && current >= from && current <= to && (
              <i className="nowMark" style={{ left: at(current) }} />
            )}
          </span>
          <b>
            {time(
              dayList
                .map((x) => x.end)
                .sort()
                .at(-1)!,
            )}
          </b>
        </div>
      )}
      {after && (
        <button
          type="button"
          data-a={"event:" + after.id}
          className="afterThis"
          onClick={() => dispatch("event:" + after.id)}
        >
          <span>
            {t("Then at")} {time(after.start)}
          </span>
          <b>{look(after).number}</b>
          <span>
            <strong>{tn(after.name)}</strong> {look(after).place}
          </span>
          {arrow}
        </button>
      )}
    </section>
  );
}
/** Conflicts that this person can solve. */
const myConflicts = () =>
  conflicts(db.events).filter(({ a, b }) => arranges(a) || arranges(b));
/** Coordinators for the next year are confirmed from June on. */
function yearsDue() {
  if (!whole()) return 0;
  const academic = yearToConfirm(today),
    next = yearsNow().filter((x) => x.academic === academic);
  return yearsNow().some(
    (x) =>
      x.academic === academic - 1 &&
      !next.some((y) => y.year === x.year && y.program === x.program),
  ) || !next.length
    ? academic
    : 0;
}
function AdminDesk() {
  const count = (action: string, label: string, n: number) =>
    btn(
      action,
      <>
        <b>{n}</b>
        <span>{t(label)}</span>
      </>,
      n ? "count busy" : "count",
    );
  const due = yearsDue();
  return (
    <div className="counts">
      {due > 0 &&
        btn(
          "Years",
          <span>
            {t("Confirm the coordinators")} {yearName(due)}
          </span>,
          "count remind",
        )}
      {count(
        "Requests",
        "Requests to review",
        db.jobs.filter((j) => j.status === "Pending" && decides(j)).length,
      )}
      {count(
        "Requests",
        "Drafts to publish",
        db.jobs.filter((j) => j.status === "Draft" && decides(j)).length,
      )}
      {count("inspect", "Conflicts in the plan", myConflicts().length)}
    </div>
  );
}
/** What is left today, what comes later and, for staff, what waits for them. */
function MyWork() {
  const ahead = events().filter(
      (e) =>
        !e.cancelled &&
        (e.async ? e.date >= today : e.date + "T" + e.end > now()),
    ),
    later = ahead.filter((e) => e.date > today),
    // In the whole plan it matters whose class it is.
    whose = (e: Lesson) => (role === 2 ? ", " + tn(e.teacher) : ""),
    jobs = visibleJobs()
      .map((j, i) => ({ j, i }))
      .filter(({ j }) => open(j));
  const line = (e: Lesson, when: string) =>
    btn(
      "event:" + e.id,
      <>
        <Plate look={look(e)} />
        <span className="grow">
          <strong>{tn(e.name)}</strong>
          <small>{when}</small>
        </span>
      </>,
      "short",
    );
  const group = (name: string, count: number, rows: ReactNode, none = "") => (
    <details open className="myGroup">
      <summary>
        {t(name)} <b>{count}</b>
      </summary>
      {count ? rows : <p>{t(none)}</p>}
    </details>
  );
  const left = ahead.filter((e) => e.date === today);
  return (
    <article className="panel myWork">
      <h2>{t(role === 2 ? "Classes and tasks" : "My classes")}</h2>
      {role > 0 &&
        group(
          "To do",
          jobs.length,
          nodes(
            jobs.slice(0, 3).map(({ j, i }) => {
              const { label, tone } = stage(j);
              return btn(
                "job:" + i,
                <span className="grow">
                  <strong>{tn(j.items[0].after.name)}</strong>
                  <span className={"tag " + tone}>{t(label)}</span>
                </span>,
                "short",
              );
            }),
          ),
          "Nothing to do",
        )}
      {group(
        "Today",
        left.length,
        nodes(left.slice(0, 4).map((e) => line(e, hours(e) + whose(e)))),
        "Nothing left today",
      )}
      {group(
        "Up next",
        later.length,
        nodes(later.slice(0, 4).map((e) => line(e, shortWhen(e) + whose(e)))),
        "No upcoming classes",
      )}
    </article>
  );
}
function Home() {
  const items = events().filter((e) => e.date === day),
    // On a phone the tasks stand above the plan, not below it.
    early = useNarrow() && role === 2;
  return (
    <>
      {role === 2 ? <AdminDesk /> : ""}
      <NextClass />
      {early ? <MyWork /> : ""}
      <div className={agenda === "Day" ? "desk" : "desk broad"}>
        <article className="panel agenda">
          <div className="between">
            <h2>
              {agenda !== "Day"
                ? period()
                : day === today || day === add(today, 1)
                  ? t(day === today ? "Today" : "Tomorrow") +
                    ", " +
                    fmt(day, { day: "numeric", month: "long" }).replace(
                      " ",
                      "\u00a0",
                    )
                  : fmt(day, {
                      weekday: "long",
                      day: "numeric",
                      month: "long",
                    })}
            </h2>
            <Controls />
            <Views list={["Day", "Week", "Month"]} />
          </div>
          {agenda === "Month" ? (
            <MonthGrid />
          ) : agenda === "Week" ? (
            <WeekGrid />
          ) : (
            <>
              <Week />
              {items.length
                ? board([{ date: day }])
                : empty("No classes that day")}
            </>
          )}
        </article>
        <div>
          {early ? "" : <MyWork />}
          <article className="panel">
            <div className="between">
              <h2>{t("Recent changes")}</h2>
              {btn("Notifications", t("View all"), "link")}
            </div>
            {nodes(changes().slice(0, 3).map(note)) || empty("No changes yet")}
          </article>
          <article className="panel">
            <h2>{t("Elective courses")}</h2>
            <p>{t(role ? "Electives staff" : "Not registered")}</p>
            {btn("electives", t("Browse courses"), "outline")}
          </article>
        </div>
      </div>
    </>
  );
}
/** What a change is about, and its value before and after. */
function difference({ before: b, after: a }: Change) {
  const status = !!b && !!b.cancelled !== !!a.cancelled,
    move = !!b && !status && b.place !== a.place,
    clock = !!b && (b.start !== a.start || b.end !== a.end);
  const val = (e: Lesson) =>
    status
      ? t(e.cancelled ? "Cancelled" : "Scheduled")
      : clock
        ? time(b?.start === a.start ? e.end : e.start)
        : b && b.name !== a.name
          ? tn(e.name)
          : b && b.teacher !== a.teacher
            ? tn(e.teacher)
            : b && b.group !== a.group
              ? e.group
              : b && b.type !== a.type
                ? t(e.type)
                : fmt(e.date, { month: "short", day: "numeric" });
  const kind = !b
    ? "New event"
    : status
      ? a.cancelled
        ? "Cancelled"
        : "Scheduled"
      : move
        ? "Room changed"
        : clock
          ? "Time changed"
          : "Class changed";
  return {
    kind: t(kind),
    values: b && (
      <span className="diff">
        <s>{move ? <Plate look={look(b)} /> : val(b)}</s>
        {icon("ArrowRight")}
        {move ? (
          <>
            <Plate look={look(a)} /> {look(a).place}
          </>
        ) : (
          val(a)
        )}
      </span>
    ),
  };
}
const shortWhen = (e: Lesson) =>
  fmt(e.date, { weekday: "short", day: "numeric", month: "short" }) +
  ", " +
  (e.async ? t("Asynchronous") : time(e.start));
function note(x: Notice & { i: number }) {
  const { kind, values } = difference(x);
  return btn(
    "note:" + x.i,
    <>
      <span className="grow">
        <strong>{tn(x.after.name)}</strong>
        <small>
          {kind} · {shortWhen(x.after)}
        </small>
        {values}
      </span>
      <small>{moment(x.stamp)}</small>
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
// "2026 W" is the stored filter value; people see "Winter 2026/27".
function termName(value: string) {
  const [, y, half] = value.match(/^(\d{4}) ([WS])$/) || [];
  if (!y) return t(value);
  return half === "W"
    ? t("Winter") + " " + y + "/" + String(+y + 1).slice(2)
    : t("Summer") + " " + y;
}
const narrow = matchMedia("(max-width: 760px)");
function useNarrow() {
  return React.useSyncExternalStore(
    (fn) => {
      narrow.addEventListener("change", fn);
      return () => narrow.removeEventListener("change", fn);
    },
    () => narrow.matches,
  );
}
function MonthGrid() {
  const list = events(),
    first = monday(day.slice(0, 8) + "01");
  // Leave out the last row when it belongs entirely to the next month.
  const cells = range(42)
    .map((i) => add(first, i))
    .filter((d, i) => i < 28 || monday(d).slice(0, 7) === day.slice(0, 7));
  return (
    <div className="month">
      {cells.slice(0, 7).map((d) => (
        <span className="monthDay" key={d}>
          {fmt(d, { weekday: "short" })}
        </span>
      ))}
      {cells.map((d) => {
        const items = list.filter((e) => e.date === d);
        return (
          <button
            type="button"
            key={d}
            data-a={"date:" + d}
            className={
              (d === today ? "today " : d < today ? "gone " : "") +
              (d.slice(0, 7) === day.slice(0, 7) ? "" : "outside")
            }
            onClick={() => dispatch("date:" + d)}
          >
            <b>{+d.slice(-2)}</b>
            <span className="sr">{fmt(d, { month: "long" })}</span>
            {items.slice(0, 4).map((e) => (
              <small
                key={e.id}
                className={(page === "Calendar" ? paint(e) : look(e)).tone}
              >
                <span className={e.cancelled ? "struck" : ""}>
                  {tn(e.name)}
                </span>
              </small>
            ))}
            {items.length > 4 && <em>+{items.length - 4}</em>}
          </button>
        );
      })}
    </div>
  );
}
function WeekGrid({ moving }: { moving?: Moving }) {
  const small = useNarrow();
  const [whole, showWhole] = useState(false);
  const list = events(small ? undefined : moving?.all),
    busy = new Set(list.map((e) => e.date));
  const days = range(7).map((i) => add(monday(day), i));
  // An empty week is still a place to drag classes to.
  if (!days.some((d) => busy.has(d)) && (small || !moving))
    return empty("No classes this week");
  if (small) {
    // The current week opens on today; the days before it are one tap away.
    const gone = days.filter(
      (d) => days.includes(today) && d < today && busy.has(d),
    );
    const left = days.filter(
      (d) => busy.has(d) && (whole || !gone.includes(d)),
    );
    return (
      <>
        {gone.length > 0 && !whole && (
          <button
            type="button"
            className="outline earlier"
            onClick={() => showWhole(true)}
          >
            {t("Show earlier days")} ({gone.length})
          </button>
        )}
        {left.length ? "" : empty("No more classes this week")}
        {left.map((d) => (
          <section className="dayGroup" key={d}>
            <h3>
              {fmt(d, { weekday: "long", day: "numeric", month: "long" })}
            </h3>
            <Agenda d={d} />
          </section>
        ))}
      </>
    );
  }
  return board(
    days
      .filter((d, i) => i < 5 || busy.has(d))
      .map((d) => ({
        date: d,
        heading: btn(
          "date:" + d,
          <>
            <span>
              {fmt(d, { weekday: "short" })} <b>{+d.slice(-2)}</b>
              <span className="sr">{fmt(d, { month: "long" })}</span>
            </span>
            <small>
              {howMany(list.filter((e) => e.date === d && !e.cancelled).length)}
            </small>
          </>,
          d === today ? "today" : "",
        ),
      })),
    true,
    moving,
  );
}
function period() {
  if (view() === "Month") return fmt(day, { month: "long", year: "numeric" });
  if (!["Week", "Arrange"].includes(view()))
    return fmt(day, { weekday: "long", day: "numeric", month: "long" });
  const a = dt(monday(day)),
    b = dt(add(monday(day), 6));
  return new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "long",
    year: "numeric",
  }).formatRange(a, b);
}
function Calendar() {
  // The person who arranges the timetable can move classes in it at once.
  // On a narrow screen the week is a list, with nothing to drag onto.
  const small = useNarrow(),
    moving =
      role && (mode === "Day" || (mode === "Week" && !small))
        ? movingHere()
        : undefined,
    tasks = moving && !small ? waitingTasks(moving.all) : undefined,
    list = events(moving?.all);
  if (moving && tasks && trayOpen)
    moving.tray = (grab, over) => (
      <Tray
        tasks={tasks}
        grab={grab}
        over={over}
        close={() => showTray(false)}
        icon={icon}
        t={t}
      />
    );
  const reopen = tasks && !trayOpen && (
    <button type="button" className="outline" onClick={() => showTray(true)}>
      {t("Waiting")} ({kindsOfTasks.reduce((n, k) => n + tasks[k].length, 0)})
    </button>
  );
  const days = [
    ...new Set(list.filter((e) => e.date >= day).map((e) => e.date)),
  ];
  return (
    <article className="panel calendar">
      <Scope />
      <div className="between">
        <h2>{period()}</h2>
        <Controls />
        <Views
          list={[
            "Day",
            "Week",
            "Month",
            "Agenda",
            ...(role === 2 ? ["Arrange"] : []),
          ]}
        />
      </div>
      {moving && role === 2 && <Moves>{reopen}</Moves>}
      {moving && role === 1 && (
        <div className="arrange moves between">
          <p className="hint">{t("Drag to move")}</p>
          {reopen}
        </div>
      )}
      {mode === "Arrange" ? (
        <Arranging />
      ) : mode === "Month" ? (
        <MonthGrid />
      ) : mode === "Week" ? (
        <WeekGrid moving={moving} />
      ) : mode === "Day" ? (
        <>
          <Week />
          {list.some((e) => e.date === day) || moving?.tray
            ? board([{ date: day }], false, moving)
            : empty("No classes that day")}
        </>
      ) : (
        <>
          {role === 2 ? (
            <div className="bulk">
              <p>{t("Bulk hint")}</p>
              {btn(
                "bulk",
                t("Edit selected") + " (" + selected.length + ")",
                "outline",
              )}
            </div>
          ) : (
            ""
          )}
          {nodes(
            days.map((d) => (
              <section className="dayGroup">
                <h3>
                  {fmt(d, { weekday: "long", day: "numeric", month: "long" })}
                </h3>
                <Agenda d={d} />
              </section>
            )),
          ) || empty("No classes from this day on")}
        </>
      )}
      <div className="legend" hidden={mode === "Arrange"}>
        {everyone(colours)
          .map((p, i) => ({ p, i }))
          .filter(({ p }) => list.some((e) => !e.async && e[colours] === p))
          .map(({ p, i }) => (
            <button
              type="button"
              key={p}
              className={tone(i)}
              onClick={() =>
                colours === "place" ? dispatch("place:" + i) : only(colours, p)
              }
            >
              {tn(p)}
            </button>
          ))}
      </div>
      {mode !== "Arrange" && (
        <CommandBar
          key={lang}
          find={options}
          hint={t(role ? "Command field staff" : "Command field")}
          icon={icon}
          t={t}
        />
      )}
    </article>
  );
}
/** Unsaved changes of the person who arranges the timetable. They survive a
    reload of the tab, but nobody else sees them before they become a draft. */
type Work = { who: string; items: Change[]; past: Change[][] };
let work: Work | undefined;
const mineWork = (): Work => {
  const who = account?.id || "demo";
  if (work?.who !== who) {
    try {
      work = JSON.parse(sessionStorage.arranging);
    } catch {
      // Nothing saved in this tab.
    }
    if (work?.who !== who) work = { who, items: [], past: [] };
  }
  return work;
};
function setWork(items: Change[], past: Change[][]) {
  work = { who: mineWork().who, items, past: past.slice(-30) };
  try {
    sessionStorage.arranging = JSON.stringify({ ...work, past: [] });
  } catch {
    // Without room the changes last until the tab is closed or reloaded.
  }
  render();
}
/** The groups that have no smaller groups inside. */
const leaves = () => {
  const all = [
    ...new Set([...catalogs.groups, ...db.events.flatMap(assigned)]),
  ].sort();
  return all.filter((g) => !all.some((x) => x.startsWith(g + "/")));
};
/** In the details: what the person changed but nobody saved yet. */
const unsaved = (id: number) => {
  const e = mineWork().items.find((x) => x.after.id === id)?.after;
  return (
    e && (
      <p>
        <b>{t("Unsaved change")}:</b>{" "}
        {e.cancelled
          ? t("Cancelled")
          : `${longDay(e.date)}, ${e.start}–${e.end}, ${room(e)}`}
      </p>
    )
  );
};
/** Whether the later classes of a series move along. */
let weekly = true,
  arrangeTab: Tab | undefined;
const setWeekly = (on: boolean) => {
  weekly = on;
  render();
};
/** The unsaved changes and what can be done with them, in every view. */
function useWork() {
  const { items: saved, past } = mineWork(),
    items = arranging.current(saved, db.events),
    lost = saved.length > items.length;
  // Somebody else changed these classes; the server would refuse the draft.
  React.useEffect(() => {
    if (!lost) return;
    setWork(items, []);
    modal("Not saved", <p role="alert">{t("Changed by others")}</p>);
  }, [lost]);
  return {
    items,
    past,
    undoable: past.length > 0,
    undo: () =>
      past.length && setWork(past[past.length - 1], past.slice(0, -1)),
    discard: () => setWork([], [...past, items]),
    save: () => {
      if (!items.length || conflictsOf(items, db.events).length) return;
      if (account)
        return void send(
          () => cloud.propose(items, true),
          (i) => {
            setWork([], []);
            page = "Requests";
            render();
            jobPanel(i);
          },
        );
      db.jobs.unshift({
        items,
        author: role,
        who: person(),
        status: "Draft",
      });
      setWork([], []);
      page = "Requests";
      finish("Draft saved");
      jobPanel(0);
    },
  };
}
/** Classes put aside until they get another time. They stay in the timetable;
    the list lasts as long as the tab and forgets a class once it was moved. */
type Aside = { who: string; id: number; date: string; start: string };
let trayOpen = localStorage.getItem("gumed-tray") !== "closed";
const kindsOfTasks = ["conflicts", "roomless", "aside"] as const;
function showTray(on: boolean) {
  trayOpen = on;
  localStorage.setItem("gumed-tray", on ? "open" : "closed");
  render();
}
const asideList = (): Aside[] => {
  try {
    return JSON.parse(sessionStorage.aside).filter(
      (x: Aside) => x.who === (account?.id || "demo" + role),
    );
  } catch {
    return [];
  }
};
function setAside(list: Aside[]) {
  sessionStorage.aside = JSON.stringify(list);
  render();
}
const putAside = ({ id, date, start }: Lesson) =>
  setAside([
    ...asideList().filter((x) => x.id !== id),
    { who: account?.id || "demo" + role, id, date, start },
  ]);
const withWork = () =>
  arranging.changed(
    db.events,
    role === 2 ? arranging.current(mineWork().items, db.events) : [],
  );
/** Everything ahead that needs another time or a room. */
function waitingTasks(all: Lesson[]): Tasks {
  const ahead = all.filter(
      (e) => !e.async && !e.cancelled && !arranging.fixed(e, now()),
    ),
    days = new Map<string, Lesson[]>();
  for (const e of ahead) days.set(e.date, [...(days.get(e.date) || []), e]);
  const show = (e: Lesson) => () => {
    chosen = true;
    day = e.date;
    render();
    dispatch("event:" + e.id);
  };
  const card = (e: Lesson, key: string, lines: string[]): Task => ({
    key,
    title: tn(e.name),
    lines: [shortWhen(e) + "–" + time(e.end), ...lines],
    e,
    open: show(e),
  });
  const wants = needsHere();
  return {
    conflicts: [
      ...[...days]
        .sort(([a], [b]) => a.localeCompare(b))
        .flatMap(([, list]) => conflicts(list))
        .filter(({ a, b }) => tasked(a) || tasked(b))
        .map((x) => {
          const [e, other] = tasked(x.b) ? [x.b, x.a] : [x.a, x.b];
          return {
            ...card(e, x.a.id + "-" + x.b.id, [
              collision([{ ...x, a: e, b: other }]),
            ]),
            tone: "clash",
          };
        }),
      // A change that waits because of a conflict has its own way out.
      ...visibleJobs()
        .filter(
          (j) =>
            (role === 1 || mayPublish(j)) &&
            open(j) &&
            conflictsOf(j.items, db.events).length,
        )
        .map((j) => ({
          key: "job" + db.jobs.indexOf(j),
          title: tn(j.items[0].after.name),
          lines: [
            t(stage(j).label),
            collision(conflictsOf(j.items, db.events)),
          ],
          tone: "clash",
          open: () => dispatch("solve:" + db.jobs.indexOf(j)),
        })),
    ],
    roomless: [
      ...ahead
        .filter((e) => tasked(e) && !places.includes(e.place))
        .map((e) => card(e, "e" + e.id, [])),
      // Courses from the requirements have neither a room nor a time yet.
      ...(role === 2 ? wants.courses : [])
        .map((c) => ({
          c,
          ...arranging.left(
            { needs: wants } as arranging.World,
            c,
            all.filter((e) => term(e.date) === term(day)),
          ),
        }))
        .filter((x) => x.left)
        .map(({ c, done, all }) => ({
          key: "c" + c.id,
          title: tn(c.name),
          lines: [
            `${t(c.type)}, ${c.group}, ${c.length} min`,
            `${t("Arranged")}: ${done} / ${all}`,
          ],
          e: arranging.lesson(c),
          open: () => dispatch("mode:Arrange"),
        })),
    ],
    aside: asideList().flatMap((x) =>
      ahead
        .filter(
          (e) =>
            e.id === x.id &&
            e.date === x.date &&
            e.start === x.start &&
            tasked(e),
        )
        .map((e) => ({
          ...card(e, "a" + e.id, []),
          drop: () => setAside(asideList().filter((y) => y.id !== e.id)),
        })),
    ),
  };
}
/** The panel stands only next to the day and the week of a wide calendar. */
const canPutAside = () =>
  page === "Calendar" && ["Day", "Week"].includes(mode) && !narrow.matches;
const needsNow = () =>
  db.needs || (account ? arranging.noNeeds() : arranging.demoNeeds());
/** Courses from before the academic years belong to the first one. */
const courseYear = (c: Course) =>
  c.academic ?? (account ? firstYear : academicOf(today));
/** The requirements of the open academic year that this person looks after. */
const needsHere = (academic = academicOf(day)) => {
  const all = needsNow();
  return {
    ...all,
    courses: all.courses.filter(
      (c) => courseYear(c) === academic && arrangesGroup(c.group),
    ),
  };
};
const worldNow = (): arranging.World => ({
  needs: needsHere(),
  places,
  leaves: leaves(),
  walk: (a, b) => walk(places.indexOf(a), places.indexOf(b))?.minutes,
  tn,
});
/** A class without a room gets a suitable one that is free at that time. */
const fit = (all: Lesson[]) => {
  let world: arranging.World | undefined;
  return (e: Lesson) =>
    places.includes(e.place)
      ? e
      : { ...e, place: arranging.roomFor((world ??= worldNow()), all, e) };
};
const longDay = (d: string) =>
  fmt(d, { weekday: "long", day: "numeric", month: "long" });
/** Moving classes straight in the day and the week. */
function movingHere(): Moving {
  // Own classes go through the usual form, with the new time filled in.
  if (role === 1)
    return {
      all: db.events,
      now: now(),
      why: (there) => whyNot(db.events, there, now(), t, tn),
      room,
      date: longDay,
      changed: new Map(),
      fit: fit(db.events),
      aside: putAside,
      place: ({ id, date, start, end, place }) =>
        editor([id], false, date, { start, end, place }),
    };
  const { items: saved, past } = mineWork(),
    items = arranging.current(saved, db.events),
    all = arranging.changed(db.events, items);
  return {
    all,
    now: now(),
    why: (there) => whyNot(all, there, now(), t, tn),
    room,
    date: longDay,
    changed: new Map(
      items.map(({ after: e }) => [
        e.id,
        !e.cancelled && arranging.against(all, e).length > 0,
      ]),
    ),
    fit: fit(all),
    aside: putAside,
    locked,
    place: (there) => {
      const course = needsNow().courses.find((c) => c.id === -there.id);
      if (course)
        return setWork(
          arranging.plant(
            worldNow(),
            db.events,
            items,
            course,
            there,
            weekly,
            term,
          ).work,
          [...past, items],
        );
      const e = all.find((x) => x.id === there.id)!;
      setWork(
        arranging.move(
          db.events,
          items,
          e,
          there,
          weekly
            ? arranging.later(db.events, items, e, following(e), now())
            : [],
        ),
        [...past, items],
      );
    },
  };
}
function Moves({ children }: { children?: ReactNode }) {
  const { items, ...work } = useWork();
  return (
    <div className="arrange moves" onChange={(ev) => ev.stopPropagation()}>
      <Status
        count={items.length}
        blocking={conflictsOf(items, db.events).length}
        solve={() => {
          arrangeTab = "issues";
          dispatch("mode:Arrange");
          arrangeTab = undefined;
        }}
        {...work}
        t={t}
      >
        <label className="check">
          <input
            type="checkbox"
            checked={weekly}
            onChange={(ev) => setWeekly(ev.target.checked)}
          />
          {t("Also the following weeks")}
        </label>
        {children}
      </Status>
    </div>
  );
}
function Arranging() {
  const { items, past, ...work } = useWork(),
    needs = needsHere(),
    known = needsNow().courses;
  const year = filters.year === "All" ? "" : filters.year,
    groupRows = leaves();
  const world = React.useMemo<arranging.World>(worldNow, [
    JSON.stringify(needs),
    groupRows.join(),
    places.length,
    lang,
  ]);
  const week = range(7).map((i) => add(monday(day), i));
  return (
    <Arrange
      world={world}
      plan={db.events}
      work={items}
      {...work}
      weekly={weekly}
      setWeekly={setWeekly}
      opening={arrangeTab}
      dates={week.filter(
        (d, i) =>
          i < 5 ||
          d === day ||
          [...db.events, ...items.map((x) => x.after)].some(
            (e) => e.date === d,
          ),
      )}
      day={day}
      now={now()}
      rows={{
        groups: groupRows.filter(
          (g) =>
            !hidden.group.includes(g) &&
            (!year || yearOf({ group: g }) === year),
        ),
        rooms: places.filter((p) => !hidden.place.includes(p)),
        teachers: everyone("teacher").filter(
          (x) => !hidden.teacher.includes(x),
        ),
      }}
      types={types.filter((x) => x !== "Elective")}
      names={catalogs.subjects}
      look={paint}
      room={room}
      date={(d, long) =>
        fmt(
          d,
          long
            ? { weekday: "long", day: "numeric", month: "long" }
            : { weekday: "short", day: "numeric" },
        )
      }
      following={following}
      semester={term}
      setDay={(d) => {
        chosen = true;
        day = d;
        render();
      }}
      change={(next) => setWork(next, [...past, items])}
      locked={locked}
      mine={whole() ? undefined : arrangesGroup}
      fresh={{
        id: Math.max(0, ...known.map((c) => c.id)) + 1,
        academic: academicOf(day),
      }}
      older={needsHere(academicOf(day) - 1).courses}
      saveNeeds={(next) => {
        // Courses of other years are not in this form and stay as they are.
        db.needs = {
          ...next,
          courses: [
            ...known.filter((c) => !needs.courses.some((x) => x.id === c.id)),
            ...next.courses,
          ],
        };
        if (account) return void send(() => cloud.configure(db));
        finish();
      }}
      details={(id) => dispatch("event:" + id)}
      t={t}
      tn={tn}
    />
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
/** The rooms, lecturers and groups of the classes this person sees. */
const listed = (kind: Kind) => {
  const used = new Set(
    withWork()
      .filter(belongs)
      .flatMap((e) => (kind === "group" ? assigned(e) : [e[kind]])),
  );
  return everyone(kind).filter((x) => used.has(x));
};
function hide(kind: Kind, list: string[]) {
  hidden = { ...hidden, [kind]: list };
  // Classes hidden by a filter must not stay selected for a bulk edit.
  selected = [];
  render();
}
/** One room or lecturer; for a group also the lectures it has with others. */
const only = (kind: Kind, value: string) =>
  hide(
    kind,
    listed(kind).filter((x) =>
      kind === "group" ? !matches(x, value) : x !== value,
    ),
  );
const showAll = () => (hidden = { place: [], teacher: [], group: [] });
function Filters() {
  const active =
    Object.values(filters).filter((v) => v !== "All").length +
    kinds.filter((k) => hidden[k].length).length;
  return (
    <details className="filters" key={filterKey}>
      <summary>
        {t("Filters")}
        {active ? " (" + active + ")" : ""}
      </summary>
      <div className="filterGrid">
        <Calendars
          lists={{
            place: listed("place"),
            teacher: listed("teacher"),
            group: listed("group"),
          }}
          hidden={hidden}
          colours={colours}
          tone={(kind, x) => tone(everyone(kind).indexOf(x))}
          name={(kind, x) =>
            kind === "place" && places.includes(x)
              ? tn(x) + ", " + loc().number(places.indexOf(x))
              : tn(x) || t("Unknown")
          }
          only={only}
          change={hide}
          paint={(kind) => {
            colours = kind;
            render();
          }}
          t={t}
        />
        <CommonFilters />
        {active ? btn("clearFilters", t("Clear filters"), "link") : ""}
      </div>
    </details>
  );
}
/** What the assistant and the field under the calendar know about the plan. */
const commandsKnow = () => ({
  today,
  items: mine().sort((a, b) =>
    (a.date + a.start).localeCompare(b.date + b.start),
  ),
  subjects: catalogs.subjects,
  places,
  teachers: role === 2 ? teachers : [],
  room: (i: number) => loc().number(i),
  ahead: upcoming,
});
const vacant = (w: { date: string; start: string; end: string }) =>
  places.filter(
    (place) =>
      !db.events.some(
        (e) =>
          e.place === place &&
          e.date === w.date &&
          !e.async &&
          !e.cancelled &&
          e.start < w.end &&
          e.end > w.start,
      ),
  );
/** Free rooms in words, for the assistant. */
function vacancies(text: string) {
  const w = askedRoom(text, now());
  if (!w) return null;
  const found = vacant(w);
  return (
    `${t("Free rooms")}, ${longDay(w.date)}, ${w.start}–${w.end}:\n` +
    (found
      .map((p) => loc().label(places.indexOf(p)).replace(" · ", ", "))
      .join("\n") || t("No free room then"))
  );
}
/** What a command would do, in words. */
function inWords({ id, fields: f }: Draft) {
  const e = id === undefined ? undefined : get(id);
  return [
    e && shortWhen(e),
    f.date && f.date !== e?.date && "→ " + longDay(f.date),
    f.start && f.start + "–" + f.end,
    f.place && room({ place: f.place } as Lesson).replace(" · ", ", "),
  ]
    .filter(Boolean)
    .join(", ");
}
let question = "";
/** What the field under the calendar offers for the typed text. */
function options(query: string): Option[] {
  const q = query.trim();
  if (!q)
    return [
      "Example room",
      "Example day",
      ...(role ? ["Example move", "Example create"] : []),
    ].map((k) => ({ key: k, group: "Try typing", text: t(k), write: t(k) }));
  const found: Option[] = [],
    command = role ? understand(q, commandsKnow()) : null,
    wanted = askedRoom(q, now());
  if (command && "draft" in command) {
    const { draft } = command,
      kind = { create: "New event", change: "Move", cancel: "Cancel class" }[
        draft.action
      ];
    found.push({
      key: "command",
      group: "Command",
      icon: icon(
        { create: "Plus", change: "CalendarClock", cancel: "CalendarX" }[
          draft.action
        ],
      ),
      text: `${t(kind)}: ${tn(
        (draft.id === undefined ? "" : get(draft.id)?.name) ||
          draft.fields.name ||
          "",
      )}`.replace(/: $/, ""),
      note: inWords(draft),
      act: () => propose(draft),
    });
  } else if (wanted) {
    const free = vacant(wanted);
    for (const place of free)
      found.push({
        key: "room:" + place,
        group: "Free rooms",
        icon: <Plate look={look({ place } as Lesson)} />,
        text: tn(place),
        note: `${longDay(wanted.date)}, ${wanted.start}–${wanted.end}`,
        act: () =>
          role
            ? editor([], false, "", { place, ...wanted })
            : dispatch("place:" + places.indexOf(place)),
      });
    if (!free.length)
      found.push({
        key: "none",
        group: "Free rooms",
        text: t("No free room then"),
        note: `${longDay(wanted.date)}, ${wanted.start}–${wanted.end}`,
      });
  } else {
    const date = askedDay(q, today),
      // In "sala 208" only the number says which one.
      names = q.replace(/^(sal[aięy]|room)\s+(?=\S)/i, ""),
      hits = commandsKnow().items.filter(
        (e) =>
          upcoming(e) &&
          mentions(names, [
            ...bothNames(e.name),
            ...bothNames(e.teacher),
            ...bothNames(e.place),
            look(e).number,
            ...assigned(e),
          ]),
      );
    if (date)
      found.push({
        key: "day",
        group: "Calendar",
        icon: icon("CalendarDays"),
        text: longDay(date),
        note: howMany(
          commandsKnow().items.filter((e) => e.date === date && !e.cancelled)
            .length,
        ),
        act: () => dispatch("date:" + date),
      });
    for (const e of hits.slice(0, 4))
      found.push({
        key: "event:" + e.id,
        group: "Schedule",
        icon: <Plate look={look(e)} />,
        text: tn(e.name),
        note: shortWhen(e),
        act: () => {
          chosen = true;
          day = e.date;
          render();
          dispatch("event:" + e.id);
        },
      });
    for (const kind of kinds)
      for (const x of listed(kind)
        .filter((x) =>
          mentions(names, [
            ...bothNames(x),
            kind === "place" ? loc().number(places.indexOf(x)) : "",
          ]),
        )
        .slice(0, 2))
        found.push({
          key: kind + ":" + x,
          group: "Show only",
          icon: icon(
            { place: "MapPin", teacher: "UserRound", group: "Users" }[kind],
          ),
          text: tn(x),
          act: () => only(kind, x),
        });
  }
  found.push({
    key: "ask",
    group: "Assistant",
    icon: icon("Sparkles"),
    text: `${t("Ask the assistant")}: „${q}”`,
    act: () => {
      question = q;
      dispatch("Assistant");
      question = "";
    },
  });
  return found;
}
// "/" goes to the field from anywhere in the calendar.
document.addEventListener("keydown", (ev) => {
  if (ev.key !== "/" || ev.ctrlKey || ev.metaKey || ev.altKey || dialog.open)
    return;
  if ((ev.target as HTMLElement).closest?.("input, select, textarea")) return;
  const field = root.querySelector<HTMLElement>(".command input");
  if (!field) return;
  ev.preventDefault();
  field.focus();
});
function Toolbar() {
  // On a phone staff keep one row of buttons, so the plan starts higher.
  const folded = useNarrow() && role > 0;
  const minor = (style = "") => (
    <>
      {role === 2
        ? btn("inspect", t("Conflicts"), style)
        : btn("electives", t("Elective courses"), style)}
      {btn("export", t("Export"), style)}
    </>
  );
  return (
    <div className="toolbar">
      {role ? (
        <>
          {btn(
            "new",
            <>
              {icon("Plus")}
              {t("New event")}
            </>,
            "primary",
          )}
        </>
      ) : (
        ""
      )}
      {folded ? "" : minor("outline")}
      <Filters />
      {role === 2 || folded ? (
        <details
          className="more"
          onClick={(ev) => {
            if ((ev.target as HTMLElement).closest("button"))
              ev.currentTarget.open = false;
          }}
        >
          <summary>{t("More")}</summary>
          <div>
            {folded ? minor() : ""}
            {role === 2 ? (
              <>
                {btn("copyWeek", t("Copy week"))}
                {whole() ? btn("resources", t("Resources")) : ""}
              </>
            ) : (
              ""
            )}
          </div>
        </details>
      ) : (
        ""
      )}
    </div>
  );
}
const external = (url: string | undefined, label: string) =>
  url && /^https?:\/\//.test(url) ? (
    <a href={url} target="_blank" rel="noopener">
      {t(label)}
    </a>
  ) : (
    ""
  );
function factRows(e: Lesson): [string, ReactNode][] {
  return [
    ["Date", fmt(e.date)],
    ["Time", hours(e)],
    ["Location", room(e).replace(" · ", ", ")],
    ["Lecturer", tn(e.teacher)],
    ["Group", assigned(e).join(", ")],
    ["Rotation", e.rotation],
    [
      "Program",
      tn(programOf(e)) + ", " + t("Year").toLowerCase() + " " + yearOf(e),
    ],
    ["Semester", termName(term(e.date))],
    ["Unit", tn(e.unit || units[0])],
    ["Notes", e.notes],
    [
      "Links",
      nodes([
        external(e.registration, "Registration link"),
        external(e.url, "Online link"),
      ]),
    ],
  ];
}
/** Everybody needs the first rows; the formal ones are one press away. */
const formal = ["Program", "Semester", "Unit"];
function facts(e: Lesson) {
  const list = (rare: boolean) => (
    <dl>
      {factRows(e)
        .filter(([k, v]) => v && formal.includes(k) === rare)
        .map(([k, v]) => (
          <div key={k}>
            <dt>{t(k)}</dt>
            <dd>{v}</dd>
          </div>
        ))}
    </dl>
  );
  return (
    <>
      {list(false)}
      <details className="formal">
        <summary>{t("Formal details")}</summary>
        {list(true)}
      </details>
    </>
  );
}
function summary(e: Lesson) {
  return (
    <div className="summary">
      <h3>{tn(e.name)}</h3>
      <div className="labels">
        <Badges e={e} />
      </div>
      {facts(e)}
    </div>
  );
}
/** Only what differs, the old value beside the new one. */
function changedRows(before: Lesson, after: Lesson) {
  const rows = (e: Lesson): [string, ReactNode][] => [
    ["Name", tn(e.name)],
    ["Type", t(e.type)],
    ["Status", t(e.cancelled ? "Cancelled" : "Scheduled")],
    ...factRows(e).filter(([k]) => k !== "Links"),
    ["Registration link", e.registration],
    ["Online link", e.url],
  ];
  const old = new Map(rows(before));
  return rows(after)
    .map(([k, v]) => [k, old.get(k) || "–", v || "–"] as const)
    .filter(([, a, b]) => a !== b);
}
function compare(x: Change) {
  const { before, after } = x;
  return (
    <>
      {before ? (
        <section className="compare">
          <h3>{tn(after.name)}</h3>
          <p>
            {shortWhen(before)}, {look(before).place},{" "}
            {assigned(before).join(", ")}
          </p>
          <dl>
            {changedRows(before, after).map(([k, a, b]) => (
              <div key={k}>
                <dt>{t(k)}</dt>
                <dd>
                  <span className="sr">{t("Previous")}: </span>
                  <s>{a}</s>
                  {icon("ArrowRight")}
                  <span className="sr">{t("Updated")}: </span>
                  <strong>{b}</strong>
                </dd>
              </div>
            ))}
          </dl>
          <details>
            <summary>{t("All details after the change")}</summary>
            {facts(after)}
          </details>
        </section>
      ) : (
        summary(after)
      )}
      <p>
        {t("Reason")}: {tn(x.reason)}
      </p>
      {x.stamp ? (
        <p>
          {t("Published")}: {moment(x.stamp)}
        </p>
      ) : (
        ""
      )}
    </>
  );
}
/** What two classes both need, in words. */
const sharedBy = ({ a, place, teacher, groups }: Conflict) =>
  (
    [
      ["Same room", place && room(a).replace(" · ", ", ")],
      ["Same lecturer", teacher && tn(a.teacher)],
      ["Same group", groups.length && groups.join(", ")],
    ] as const
  ).filter(([, value]) => value);
/** The class in the way, or both classes when neither is being changed. */
const clash = (both: boolean) => (x: Conflict) => (
  <div className="danger">
    <strong>
      {both
        ? [x.a, x.b].map((e) => tn(e.name)).join(", ")
        : t("Collides with") + ": " + tn(x.b.name)}
    </strong>
    <p>
      {fmt(x.b.date, { weekday: "long", day: "numeric", month: "long" })},{" "}
      {(both ? [...new Set([x.a, x.b].map(hours))] : [hours(x.b)]).join(" / ")}
    </p>
    <ul>
      {sharedBy(x).map(([label, value]) => (
        <li key={label}>
          {t(label)}: {value}
        </li>
      ))}
    </ul>
  </div>
);
/** The first conflicts in full and the number of the others. */
const clashes = (found: Conflict[]) =>
  nodes([
    ...found.slice(0, 4).map(clash(false)),
    found.length > 4 && (
      <p>
        {t("More conflicts")}: {found.length - 4}
      </p>
    ),
  ]);
/** The same in one line, for lists and next to the button. */
const collision = (found: Conflict[]) =>
  found.length
    ? t("Collides with") +
      ": " +
      tn(found[0].b.name) +
      ", " +
      hours(found[0].b) +
      (found.length > 1 ? " (+" + (found.length - 1) + ")" : "")
    : "";
/** Requests nobody decided on yet. Staff do not see the drafts of others. */
const undecided = (except?: Job) =>
  db.jobs.filter(
    (j) =>
      j !== except &&
      (j.status === "Pending" || (role === 2 && j.status === "Draft")),
  );
const waiting = (items: Change[], except?: Job) => {
  const found = conflictsWaiting(items, db.events, undecided(except));
  return found.length ? (
    <>
      <p>{t("Conflicts with requests")}</p>
      {clashes(found)}
    </>
  ) : null;
};
/** Free rooms and times that fill in the form with one press. */
function alternatives(form: HTMLFormElement, items: Change[]) {
  const e = items[0].after;
  const fill = (values: Record<string, string>) => {
    for (const [name, value] of Object.entries(values))
      form.querySelector<HTMLInputElement>(`[name=${name}]`)!.value = value;
    form.dispatchEvent(new Event("input", { bubbles: true }));
    // The pressed button is gone. A field would open the keyboard of a phone,
    // so the result of the check takes the focus.
    form
      .querySelector<HTMLElement>(".conflictCheck")!
      .focus({ preventScroll: true });
  };
  const group = (
    label: string,
    options: { text: string; values: Record<string, string> }[],
  ) =>
    options.length > 0 && (
      <div className="free">
        <span>{t(label)}</span>
        {options.map(({ text, values }) => (
          <button
            key={text}
            type="button"
            className="outline"
            onClick={() => fill(values)}
          >
            {text}
          </button>
        ))}
      </div>
    );
  const rooms = freePlaces(items, db.events, places).slice(0, 3),
    times = freeTimes(items, db.events, now());
  if (!rooms.length && !times.length) return <p>{t("Nothing free")}</p>;
  return (
    <>
      {group(
        "Free rooms",
        rooms.map((place) => ({
          text: room({ ...e, place }).replace(" · ", ", "),
          values: { Location: place },
        })),
      )}
      {group(
        "Free times",
        times.map((x) => ({
          text:
            (x.date === e.date ? "" : fmt(x.date) + ", ") +
            hours({ ...e, ...x }),
          values: { Date: x.date, From: x.start, To: x.end },
        })),
      )}
    </>
  );
}
/** What the open form would collide with, before anything is sent. */
function liveCheck(form: HTMLFormElement) {
  const items =
      form.id === "copyWeek"
        ? copiedWeek(form)
        : form.id === "quick"
          ? quickChanges(form)
          : proposed(form),
    found = items ? conflictsOf(items, db.events) : [];
  return {
    note: liveNote(form, items, found),
    short: form.dataset.kind === "cancel" ? "" : collision(found),
    action: t(
      role !== 1
        ? "Save draft"
        : found.length
          ? "Send to administrator"
          : form.dataset.kind === "cancel"
            ? "Cancel class"
            : "Publish change",
    ),
  };
}
function liveNote(
  form: HTMLFormElement,
  items: Change[] | null,
  found: Conflict[],
) {
  if (
    !items?.length ||
    items.some(({ after: x }) => !x.async && x.start >= x.end)
  )
    return null;
  if (form.dataset.kind === "cancel")
    return <p className="clear">{t("Cancel hint")}</p>;
  const others = waiting(items);
  if (!found.length && !others)
    return <p className="clear">{t("No conflicts")}</p>;
  return (
    <>
      {clashes(found)}
      {found.length > 0 && (
        <>
          {/* The short room form already lists every room. */}
          {form.id !== "copyWeek" &&
            form.dataset.kind !== "room" &&
            editing.length < 2 &&
            alternatives(form, items)}
          <p>{t(role === 1 ? "Conflict sent" : "Conflict draft")}</p>
        </>
      )}
      {others}
    </>
  );
}
function mergeDrafts(ids: number[]) {
  const items = ids.flatMap((i) => db.jobs[i].items);
  if (new Set(items.map((x) => x.after.id)).size !== items.length)
    return modal("Conflicts", <p>{t("Same class twice")}</p>);
  if (account)
    return void send(
      () => cloud.merge(ids.map((i) => db.jobs[i].id!)),
      jobPanel,
    );
  db.jobs = db.jobs.filter((_, i) => !ids.includes(i));
  db.jobs.unshift({ author: 2, status: "Draft", items });
  audit("Merge drafts", items.length);
  finish("Drafts merged");
  jobPanel(0);
}
function review(j: Job) {
  let errors = j.items.some(
    ({ after: x }) =>
      !x.async &&
      (!validTime(x.date, x.start) ||
        !validTime(x.date, x.end) ||
        x.start >= x.end),
  )
    ? t("Invalid time")
    : clashes(conflictsOf(j.items, db.events));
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
/** Took effect in another room or at another time than it was sent with. */
const settled = (j: Job) =>
  ["Rejected", "Withdrawn"].includes(j.status) &&
  j.items.every((x) =>
    db.changes.some(
      (c) =>
        c.after.id === x.after.id &&
        c.reason === x.reason &&
        JSON.stringify(c.before) === JSON.stringify(x.before),
    ),
  );
const open = (j?: Job) => !!j && ["Draft", "Pending"].includes(j.status);
/** Sent by the signed-in employee. */
const sentByMe = (j: Job) =>
  (role === 1 || (role === 2 && !!account)) &&
  j.author === 1 &&
  (j.by || "") === (account?.id || "");
/** This person arranges a year that the change concerns. */
const decides = (j: Job) =>
  whole() || j.items.some((x) => arranges(x.before) || arranges(x.after));
/** Years whose coordinators have not agreed yet. */
const lacking = (j: Job, agreed: string[]) => {
  const held = yearsNow().filter(
      (x) => agreed.includes(x.person) && lasts(x, today),
    ),
    found = partsOf(j.items).flat();
  return found.filter((x) => !holds(held, x));
};
/** What is still missing when this person agrees; nothing for own classes. */
const others = (j: Job) =>
  whole() || !account || (sentByMe(j) && j.status === "Pending")
    ? []
    : lacking(j, [...(j.agreed || []), account.id]);
/** Staff publish changes to their own classes, and who arranges the years also
    the changes of others. */
const mayPublish = (j?: Job): j is Job =>
  !!j &&
  open(j) &&
  (decides(j) ||
    (sentByMe(j) &&
      j.items.every(
        (x) =>
          ((x.before && get(x.before.id)) || x.before || x.after).teacher ===
          lecturer(),
      )));
/** One class or a series; a set of different classes has no common free time. */
const solvable = (j?: Job): j is Job =>
  mayPublish(j) &&
  (sentByMe(j) ||
    j.items.every((x) => arranges(x.before) || arranges(x.after))) &&
  j.items.every(({ after: x }) =>
    (["name", "place", "start", "end"] as const).every(
      (k) => x[k] === j.items[0].after[k],
    ),
  );
/** Where a change is, in plain words, and the one step that moves it on. */
function stage(j: Job): Stage {
  const i = db.jobs.indexOf(j);
  if (j.status === "Approved") return { label: "Approved", tone: "green" };
  if (settled(j) && j.status === "Rejected")
    return {
      label: "Agreed differently",
      tone: "",
      next: "Another one was chosen",
    };
  if (!open(j))
    return { label: j.status, tone: j.status === "Rejected" ? "red" : "" };
  const { errors, stale } = review(j),
    mine = mayPublish(j);
  if (stale)
    return {
      label: "Out of date",
      tone: "amber",
      next: "Class changed meanwhile",
      step: decides(j)
        ? ["reject:" + i, "Reject"]
        : sentByMe(j)
          ? ["withdraw:" + i, "Withdraw"]
          : undefined,
    };
  if (!errors && decides(j) && others(j).length)
    return j.agreed?.includes(account!.id)
      ? { label: "Waits for others", tone: "amber", next: "Other years too" }
      : {
          label: "Needs your agreement",
          tone: "blue",
          next: "Other years too",
          step: ["publish:" + i, "Agree"],
        };
  if (!errors)
    return {
      label: "Ready to publish",
      tone: "blue",
      next: mine ? "Nothing collides" : undefined,
      step: mine ? ["publish:" + i, "Publish"] : undefined,
    };
  return {
    label:
      j.status === "Draft"
        ? "Draft"
        : decides(j)
          ? "Needs your decision"
          : "Not in the plan yet",
    tone: "amber",
    next: !solvable(j)
      ? "Conflict in a set"
      : j.status === "Draft"
        ? "Conflict in a draft"
        : decides(j)
          ? "Conflict from an employee"
          : "Conflict of my own",
    step: solvable(j)
      ? ["solve:" + i, "Find a free room or time"]
      : ["panel:" + i, "See what collides"],
  };
}
type Choice = { days: number; place?: string; start?: string; end?: string };
/** The same change with another room or another time. */
const picked = (j: Job, { days, ...rest }: Choice): Change[] =>
  j.items.map((x) => ({
    ...x,
    after: { ...x.after, ...rest, date: add(x.after.date, days) },
  }));
/** Free rooms at the wanted time and free times in the wanted room. */
function solvePanel(i: number) {
  const j = db.jobs[i];
  if (!solvable(j)) return jobPanel(i);
  const e = j.items[0].after,
    changesSomething = ({ pick }: { pick: Choice }) =>
      picked(j, pick).some(
        ({ before: b, after: a }) =>
          !b ||
          (["place", "date", "start", "end"] as const).some(
            (k) => a[k] !== b[k],
          ) ||
          b.name !== a.name,
      );
  const lists = [
    {
      title: "Same time, free room",
      options: freePlaces(j.items, db.events, places).map((place) => ({
        text: room({ ...e, place }).replace(" · ", ", "),
        pick: { days: 0, place } as Choice,
      })),
    },
    {
      title: "Same room, free time",
      options: freeTimes(j.items, db.events, now()).map((x) => ({
        text:
          fmt(x.date, { weekday: "long", day: "numeric", month: "long" }) +
          ", " +
          hours({ ...e, ...x }),
        pick: {
          days: Math.round((+dt(x.date) - +dt(e.date)) / 86400000),
          start: x.start,
          end: x.end,
        } as Choice,
      })),
    },
  ]
    .map((x) => ({ ...x, options: x.options.filter(changesSomething) }))
    .filter((x) => x.options.length);
  modal(
    "Find a free room or time",
    <>
      <div className="about">
        <Plate look={look(e)} />
        <span>
          <strong>{tn(e.name)}</strong>
          <small>
            {fmt(e.date, { weekday: "long", day: "numeric", month: "long" })},{" "}
            {hours(e)}
          </small>
          <small>
            {j.who || (j.author == null ? "" : names[j.author])}
            {j.items.length > 1 && ` (${j.items.length})`}
          </small>
        </span>
      </div>
      {clashes(conflictsOf(j.items, db.events))}
      {lists.length ? (
        <form id="solve" data-index={i} className="form">
          {lists.map(({ title, options }) => (
            <fieldset className="full roomChoice" key={title}>
              <legend>{t(title)}</legend>
              {options.map(({ text, pick }) => (
                <label key={text}>
                  <input
                    type="radio"
                    name="pick"
                    value={JSON.stringify(pick)}
                    required
                  />
                  <span>{text}</span>
                </label>
              ))}
            </fieldset>
          ))}
          <div className="send">
            <button className="primary">{t("Publish with this choice")}</button>
          </div>
        </form>
      ) : (
        <p>{t("Nothing free")}</p>
      )}
    </>,
  );
}
function solve(form: HTMLFormElement) {
  const i = Number(form.dataset.index),
    j = db.jobs[i];
  if (!solvable(j)) return;
  const items = picked(j, JSON.parse(formValues(form).pick)),
    { errors, stale } = review({ ...j, items });
  if (stale || errors)
    return fail(form, t(stale ? "Outdated" : "Has conflict"));
  if (account)
    return void send(
      () => cloud.solve(j.id!, items, whole() || !sentByMe(j)),
      (n) => {
        page = "Requests";
        render();
        jobPanel(n);
      },
      form,
    );
  j.items = items;
  publish(j);
  page = "Requests";
  finish("Now in the timetable");
  jobPanel(i);
}
const mayUndo = (j?: Job): j is Job =>
  !!j &&
  j.status === "Approved" &&
  (whole() ||
    sentByMe(j) ||
    (role === 2 && !!account && !lacking(j, [account.id]).length)) &&
  // Later changes or finished classes must not be overwritten.
  j.items.every(
    (x) => JSON.stringify(get(x.after.id)) === JSON.stringify(x.after),
  ) &&
  j.items.some(({ after: x }) => x.date + "T" + x.end > now());
/** Going back. A class that did not exist before is cancelled, not erased. */
const reversed = (j: Job): Change[] =>
  j.items.map(({ before, after }) => ({
    before: after,
    after: before || { ...after, cancelled: true },
    reason: "Change undone",
  }));
/** Puts the changes into the plan and into the notifications. */
function apply(items: Change[]) {
  for (const x of items) {
    if (JSON.stringify(x.before) === JSON.stringify(x.after)) continue;
    x.after = {
      ...x.after,
      revision: (x.before?.revision || 0) + 1,
      updated: Date.now(),
    };
    db.events = db.events.filter((e) => e.id !== x.after.id).concat(x.after);
    db.changes.unshift({ ...x, stamp: Date.now(), actor: role });
  }
  db.version = (db.version || 0) + 1;
}
function publish(j: Job) {
  apply(j.items);
  audit("Published", j.items[0].after.name);
  j.version = db.version;
  j.published = Date.now();
  j.status = "Approved";
}
function jobPanel(i: number) {
  const j = db.jobs[i],
    { stale } = review(j),
    { label, tone, next, step } = stage(j),
    back = mayUndo(j) && clashes(conflictsOf(reversed(j), db.events));
  modal(
    "Details of the change",
    <>
      {/* First where it is and what to do, then what exactly changes. */}
      <div className="stage">
        <span className={"tag " + tone}>{t(label)}</span>
        {next && <p>{t(next)}</p>}
        {j.status === "Approved" && <p>{t("In the plan")}</p>}
        {open(j) && decides(j) && !whole() && others(j).length > 0 && (
          <p>
            {t("Waits for")}: {keepers(others(j))}
          </p>
        )}
      </div>
      {open(j) && !stale && clashes(conflictsOf(j.items, db.events))}
      {open(j) && waiting(j.items, j)}
      {nodes(j.items.map(compare))}
      {mayPublish(j) ? (
        <div className="send">
          {step &&
            !/^(panel|reject|withdraw)/.test(step[0]) &&
            btn(step[0], t(step[1]), "primary")}
          {decides(j)
            ? btn("reject:" + i, t("Reject"), "outline")
            : btn("withdraw:" + i, t("Withdraw"), "outline")}
        </div>
      ) : mayUndo(j) ? (
        back ? (
          <>
            <p>{t("Undo blocked")}</p>
            {back}
          </>
        ) : (
          btn("undo:" + i, t("Undo change"), "outline")
        )
      ) : (
        ""
      )}
    </>,
  );
}
/** Anybody can choose "Employee", so the shared plan asks for a code once. */
let afterCode = () => {};
function staffCode(then: () => void) {
  afterCode = then;
  modal(
    "Staff code",
    <>
      <p>{t("Staff code hint")}</p>
      {!account?.verified && (
        <p>
          {t("Lecturer in the timetable")}:{" "}
          <strong>{tn(account?.teacher || "") || t("I do not teach")}</strong>.{" "}
          {t("Lecturer check")}
        </p>
      )}
      <form id="staffCode" className="form">
        {field("Staff code", "", "text", { autoComplete: "off" })}
        <button className="primary">{t("Confirm")}</button>
      </form>
    </>,
  );
}
async function confirmCode(form: HTMLFormElement, code: string) {
  if (sending) return;
  sending = true;
  try {
    await cloud.confirmStaff(code);
    account = (await refresh()) || account;
    afterCode();
  } catch (error) {
    fail(form, t(error instanceof AuthError ? error.message : "Server error"));
  } finally {
    sending = false;
  }
}
/** Says why nothing can be changed here, when that is so. */
function refused(list: Lesson[]) {
  const why =
    role === 1 && !lecturer()
      ? t("No lecturer hint")
      : list.map(locked).find(Boolean);
  if (why) modal("View only", <p>{why}</p>);
  return !!why;
}
let editing: Lesson[] = [],
  copying = false;
/** Opens the form the assistant filled in; it is sent only by the person. */
function propose({ id, fields, weekly }: Draft) {
  if (id !== undefined) {
    const e = get(id);
    if (!e) return;
    if (!e.async)
      return quick(
        fields.cancelled
          ? "cancel"
          : fields.date || fields.start
            ? "move"
            : "room",
        id,
        fields,
      );
  }
  editor(id === undefined ? [] : [id], false, "", fields, weekly);
}
function editor(
  ids: number[],
  copy = false,
  target = "",
  fields: Partial<Lesson> = {},
  weekly = 1,
) {
  if (account?.role === 1 && !account.verified)
    return staffCode(() => editor(ids, copy, target, fields, weekly));
  copying = copy;
  editing = ids.map(get).filter((x): x is Lesson => !!x);
  if (refused(editing)) return;
  // A coordinator adds classes only for the own years.
  const own = editing[0]?.group,
    offered =
      whole() || role !== 2
        ? groups
        : groups.filter((g) => g === own || arrangesGroup(g));
  let e: Partial<Lesson> & {
      name: string;
      date: string;
      start: string;
      end: string;
    } = {
      ...(editing[0] || {
        name: "",
        date: day < today ? today : day,
        start: "09:00",
        end: "10:30",
        // Staff propose their own classes, so the lecturer is known.
        teacher: role === 1 ? lecturer() : undefined,
      }),
      ...fields,
    },
    multi = ids.length > 1;
  // An empty form should not start with a conflict nobody chose.
  if (!ids.length && !fields.start && !fields.date) {
    const wanted = {
      ...e,
      id: 0,
      place: e.place || places[0],
      group: e.group || offered[0],
      teacher: e.teacher || teachers[0],
      type: e.type || types[0],
      async: false,
    };
    const free = freeTimes(
      [{ before: null, after: wanted, reason: "" }],
      db.events,
      now(),
    )[0];
    e = { ...e, ...free };
  }
  modal(
    !ids.length || copy ? "New event" : role === 1 ? "Request change" : "Edit",
    <>
      {multi ? (
        <ul>
          {editing.map((x) => (
            <li key={x.id}>
              {tn(x.name)}, {fmt(x.date)}, {hours(x)}
            </li>
          ))}
        </ul>
      ) : (
        ""
      )}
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
            <option key={n} value={tn(n)} />
          ))}
        </datalist>
        {multi ? (
          ""
        ) : (
          <>
            <div className="full">
              {field("Name", tn(e.name), "text", {
                list: "subjects",
                disabled: copy && role === 1,
                pattern: ".*\\S.*",
              })}
            </div>
            <div className="pair">
              {select("Type", types, e.type, "Type", copy && role === 1)}
              {select("Group", offered, e.group)}
            </div>
            {field("Date", target || e.date, "date")}
            <div className="pair">
              {field("From", e.start, "time")}
              {field("To", e.end, "time")}
            </div>
          </>
        )}
        {select("Location", places, e.place)}
        {/* An employee adds only own classes, so there is nothing to choose. */}
        {role === 1 && (copy || !ids.length)
          ? ""
          : select("Lecturer", teachers, e.teacher)}
        {!ids.length ? (
          field("Weekly", weekly, "number", { min: 1, max: 52 })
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
        <ConflictCheck check={liveCheck}>
          <Reason ready={ids.length && !copy ? [] : ["Extra class"]} />
          {/* Rarely needed; open at once when the class already uses them. */}
          {multi ? (
            ""
          ) : (
            <details
              className="rest"
              open={
                !!(
                  e.extra?.length ||
                  e.rotation ||
                  e.registration ||
                  e.notes ||
                  e.url ||
                  e.async
                )
              }
            >
              <summary>{t("More details")}</summary>
              <div className="form">
                {select(
                  "Program",
                  programs,
                  programOf({ ...e, group: e.group || offered[0] }),
                )}
                {select(
                  "Year",
                  years,
                  yearOf({ ...e, group: e.group || offered[0] }),
                )}
                {select("Unit", units, e.unit)}
                {field("Rotation", e.rotation || "", "text", {
                  required: false,
                })}
                {field("Registration link", e.registration || "", "url", {
                  pattern: "https?://.+",
                  required: false,
                })}
                {field("Online link", e.url || "", "url", {
                  pattern: "https?://.+",
                  required: false,
                })}
                <div className="full">
                  {field("Notes", e.notes || "", "text", { required: false })}
                </div>
                <label className="full">
                  <input
                    name="async"
                    type="checkbox"
                    defaultChecked={e.async}
                  />
                  {t("Asynchronous")}
                </label>
                <fieldset className="full extraGroups">
                  <legend>{t("Additional groups")}</legend>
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
                </fieldset>
              </div>
            </details>
          )}
        </ConflictCheck>
      </form>
    </>,
  );
}
/** Why the class changes; the usual reasons take one press. */
function Reason({ ready }: { ready: string[] }) {
  const box = React.useRef<HTMLDivElement>(null);
  return (
    <div className="full" ref={box}>
      {field("Reason", "", "text", {
        pattern: ".*\\S.*",
        placeholder: t("Reason hint"),
      })}
      {ready.length > 0 && (
        <div className="reasons">
          {ready.map((text) => (
            <button
              type="button"
              key={text}
              className="outline"
              onClick={() => {
                const input = box.current!.querySelector("input")!;
                input.value = tn(text);
                input.dispatchEvent(new Event("input", { bubbles: true }));
              }}
            >
              {tn(text)}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
/** The three most common changes, each with only the fields it needs. */
type Quick = "room" | "move" | "cancel";
const quickForms: Record<
  Quick,
  { title: string; icon: string; reasons: string[] }
> = {
  room: {
    title: "Change room",
    icon: "DoorOpen",
    reasons: ["Room maintenance", "Larger room needed"],
  },
  move: {
    title: "Move",
    icon: "CalendarClock",
    reasons: ["Lecturer unavailable", "Staff meeting"],
  },
  cancel: {
    title: "Cancel class",
    icon: "CalendarX",
    reasons: ["Lecturer unavailable", "Room maintenance"],
  },
};
const unfinished = (e: Lesson) =>
  !e.done &&
  !e.cancelled &&
  (e.async ? e.date >= today : e.date + "T" + e.end > now());
/** This class, then the later ones of its series; the past stays as it was. */
const following = (e: Lesson) =>
  e.series
    ? db.events
        .filter(
          (a) =>
            a.id !== e.id &&
            a.series === e.series &&
            a.date >= e.date &&
            !a.cancelled &&
            !locked(a),
        )
        .sort((a, b) => a.date.localeCompare(b.date))
    : [];
const moved = (time: string, by: number) => {
  const m = Math.min(minutes(time) + by, 1439);
  return [Math.floor(m / 60), m % 60]
    .map((x) => String(x).padStart(2, "0"))
    .join(":");
};
function quick(kind: Quick, id: number, fields: Partial<Lesson> = {}) {
  const e = get(id);
  if (!role || !e) return;
  if (account?.role === 1 && !account.verified)
    return staffCode(() => quick(kind, id, fields));
  if (refused([e])) return;
  copying = false;
  editing = [e];
  modal(
    quickForms[kind].title,
    <QuickForm kind={kind} e={e} fields={fields} />,
  );
}
function QuickForm({
  kind,
  e,
  fields,
}: {
  kind: Quick;
  e: Lesson;
  fields: Partial<Lesson>;
}) {
  const [series, setSeries] = useState(false);
  const later = following(e);
  return (
    <>
      <div className="about">
        <Plate look={look(e)} />
        <span>
          <strong>{tn(e.name)}</strong>
          <small>
            {fmt(e.date, { weekday: "long", day: "numeric", month: "long" })},{" "}
            {hours(e)}
          </small>
          <small>{whereabouts(e)}</small>
        </span>
      </div>
      <form
        id="quick"
        data-kind={kind}
        className="form"
        // Before the conflict check reads the form: the class keeps its length.
        onInputCapture={(ev) => {
          const from = ev.target as HTMLInputElement;
          if (from.name === "From" && from.value)
            ev.currentTarget.querySelector<HTMLInputElement>(
              "[name=To]",
            )!.value = moved(from.value, minutes(e.end) - minutes(e.start));
        }}
      >
        {kind === "room" && (
          <RoomChoice
            items={series ? [e, ...later] : [e]}
            first={fields.place}
          />
        )}
        {kind === "move" && (
          <>
            {field("Date", fields.date || e.date, "date")}
            <div className="pair">
              {field("From", fields.start || e.start, "time")}
              {field("To", fields.end || e.end, "time")}
            </div>
            <div className="full">
              {select("Location", places, fields.place || e.place)}
            </div>
          </>
        )}
        {later.length > 0 && (
          <label className="full">
            <input
              type="checkbox"
              name="series"
              checked={series}
              onChange={(ev) => setSeries(ev.target.checked)}
            />
            {t("Later classes too")} ({later.length})
          </label>
        )}
        <ConflictCheck check={liveCheck}>
          <Reason ready={quickForms[kind].reasons} />
        </ConflictCheck>
      </form>
    </>
  );
}
/** Every other room, the free ones first, with what takes the rest. */
function RoomChoice({ items, first }: { items: Lesson[]; first?: string }) {
  const options = places
    .filter((place) => place !== items[0].place)
    .map((place) => ({
      place,
      taken: conflictsOf(
        items.map((a) => ({ before: a, after: { ...a, place }, reason: "" })),
        db.events,
      ).find((x) => x.place)?.b,
    }))
    .sort((a, b) => +!!a.taken - +!!b.taken);
  return (
    <fieldset className="full roomChoice">
      <legend>{t("New room")}</legend>
      {options.map(({ place, taken }) => {
        const l = look({ ...items[0], place });
        return (
          <label key={place}>
            <input
              type="radio"
              name="Location"
              value={place}
              defaultChecked={place === first}
              required
            />
            <Plate look={l} />
            <span>
              <strong>{l.place}</strong>
              <small className={taken ? "clashing" : ""}>
                {taken
                  ? t("Taken") + ": " + tn(taken.name) + ", " + hours(taken)
                  : t("Free")}
              </small>
            </span>
          </label>
        );
      })}
    </fieldset>
  );
}
/** What the short form would send; null when a series is not theirs. */
function quickChanges(form: HTMLFormElement): Change[] | null {
  const v = formValues(form),
    kind = form.dataset.kind as Quick,
    e = editing[0],
    sources = v.series ? [e, ...following(e)] : [e];
  if (role === 1 && sources.some((a) => !belongs(a))) return null;
  if (kind === "room" && !v.Location) return [];
  if (kind === "move" && !(v.Date && v.From && v.To)) return [];
  const days =
    kind === "move" ? Math.round((+dt(v.Date) - +dt(e.date)) / 86400000) : 0;
  return sources
    .map((a) => ({
      before: a,
      after: {
        ...a,
        ...(kind === "cancel" && { cancelled: true }),
        ...(kind === "room" && { place: v.Location }),
        ...(kind === "move" && {
          date: add(a.date, days),
          start: v.From,
          end: v.To,
          // An untouched room must not move the rest of the series.
          place: v.Location === e.place ? a.place : v.Location,
        }),
      },
      reason: storedName(v.Reason.trim()),
    }))
    .filter(({ before, after }) =>
      (["cancelled", "place", "date", "start", "end"] as const).some(
        (k) => before[k] !== after[k],
      ),
    );
}
const formValues = (form: HTMLFormElement) =>
  Object.fromEntries(new FormData(form)) as Record<string, string>;
const freeId = () =>
  Math.max(
    Date.now(),
    ...db.jobs.flatMap((j) => j.items.map((x) => x.after.id + 100)),
    ...db.events.map((x) => x.id + 100),
  );
/** The classes the "Copy week" form would add. */
function copiedWeek(form: HTMLFormElement): Change[] {
  const v = formValues(form),
    id = freeId();
  if (!v.Date) return [];
  return events()
    .filter(
      (a) => !a.cancelled && arranges(a) && monday(a.date) === monday(day),
    )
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
}
/** The changes the open editor would send; null when a series is not theirs. */
function proposed(form: HTMLFormElement): Change[] | null {
  const v = formValues(form),
    e = editing[0],
    id = freeId(),
    multi = editing.length > 1;
  if (!multi && !(v.Date && v.From && v.To)) return [];
  if (copying && role === 1) {
    v.Name = e.name;
    v.Type = e.type;
    v.Lecturer = e.teacher;
  }
  if (!e && role === 1) v.Lecturer = lecturer();
  let sources = copying
    ? [null]
    : v.series
      ? db.events.filter((a) => a.series === e.series)
      : e
        ? editing
        : range(Math.min(+v.Weekly || 0, 52)).map(() => null);
  if (role === 1 && sources.some((a) => a && !belongs(a))) return null;
  return sources.map((a, i) => {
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
            name: storedName(v.Name.trim()),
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
    return { before: a, after, reason: storedName(v.Reason.trim()) };
  });
}
const proposeChanges = (items: Change[], form: HTMLFormElement) =>
  send(
    () => cloud.propose(items, role === 2),
    (i) => {
      selected = [];
      page = "Requests";
      render();
      jobPanel(i);
    },
    form,
  );
/** The server refuses a draft with a class of nobody's own years. */
const notMine = (items: Change[]) =>
  role === 2 && !items.every((x) => arranges(x.before) || arranges(x.after));
function submit(ev: React.FormEvent) {
  const form = ev.target as HTMLFormElement;
  ev.preventDefault();
  const v = formValues(form),
    multi = editing.length > 1;
  if (form.id === "staffCode")
    return void confirmCode(form, v["Staff code"] || "");
  if (form.id === "solve") return solve(form);
  if (form.id === "term" && whole()) {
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
    if (account) return void send(() => cloud.configure(db));
    audit("Semester", v.Name);
    return finish();
  }
  if (form.id === "catalog" || form.id === "location") {
    if (!whole()) return;
    const k = form.dataset.key || "places",
      i = Number(form.dataset.index),
      name = storedName(v.Name.trim());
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
    if (account) return void send(() => cloud.configure(db));
    audit("Resources", name);
    return finish();
  }
  if (form.id === "copyWeek") {
    const items = copiedWeek(form);
    if (!items.length) return fail(form, t("Empty week"));
    if (notMine(items)) return fail(form, t("Not your year"));
    if (account) return void proposeChanges(items, form);
    db.jobs.unshift({ items, author: 2, status: "Draft" });
    page = "Requests";
    finish("Draft saved");
    return jobPanel(0);
  }
  if (
    !multi &&
    v.From !== undefined &&
    (!validTime(v.Date, v.From) || !validTime(v.Date, v.To) || v.From >= v.To)
  ) {
    let f = form.querySelector<HTMLInputElement>("[name=To]")!;
    f.setCustomValidity(t("Invalid time"));
    f.reportValidity();
    form.oninput = () => f.setCustomValidity("");
    return;
  }
  const items = form.id === "quick" ? quickChanges(form) : proposed(form);
  if (!items) return fail(form, t("Series problem"));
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
  if (notMine(items)) return fail(form, t("Not your year"));
  if (account) return void proposeChanges(items, form);
  const job: Job = {
    items,
    author: role,
    who: person(),
    status: role === 1 ? "Pending" : "Draft",
  };
  db.jobs.unshift(job);
  // Nobody has to approve a change to one's own class; only a conflict waits.
  if (role === 1 && mayPublish(job) && !blocked(job)) publish(job);
  selected = [];
  page = "Requests";
  finish(
    job.status === "Approved"
      ? "Now in the timetable"
      : role === 1
        ? "Request sent"
        : "Draft saved",
  );
  jobPanel(0);
}
const reports = () =>
  events().filter((e) => !e.cancelled && e.date >= from && e.date <= to);
const duration = (e: Lesson) =>
  (+instant(e.date, e.end) - +instant(e.date, e.start)) / 3600000;
function Report() {
  let data = reports();
  const [every, showEvery] = useState(false);
  const rows = data.filter((e) => detail !== "Completed" || e.done);
  const totals = (label: string, key: (x: Lesson) => string) => (
    <>
      <h3>{t(label)}</h3>
      {nodes(
        [...new Set(data.map(key))].map((k) => (
          <p>
            {tn(k)}:{" "}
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
    <article className="panel report">
      <div className="reportBar">
        {field("From", from, "date")}
        {field("To", to, "date")}
        {btn("csv", t("Download CSV"), "primary")}
        {btn("print", t("Print"), "outline")}
      </div>
      <div>
        <dl className="figures">
          {(
            [
              ["Classes", data.length],
              [
                "Elective courses",
                data.filter((x) => x.type === "Elective").length,
              ],
              ["Changes", changes().filter((x) => period(x.after)).length],
              [
                "Cancelled",
                events().filter((x) => period(x) && x.cancelled).length,
              ],
              ["Conflicts", conflicts(data).length],
            ] as const
          ).map(([k, n]) => (
            <div key={k}>
              <dt>{t(k)}</dt>
              <dd>{n}</dd>
            </div>
          ))}
        </dl>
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
      <div className="metrics">
        {nodes(
          ["Planned", "Completed"].map((m, i) =>
            btn(
              "metric:" + m,
              <>
                {t(i ? "Completed hours" : "Planned hours")}
                <strong>
                  {data
                    .reduce((s, e) => s + (!i || e.done ? duration(e) : 0), 0)
                    .toLocaleString(locale)}
                </strong>
                <small>{t(i ? "Show completed" : "Show all")}</small>
              </>,
              "metric" +
                (detail === m || (!i && detail !== "Completed")
                  ? " chosen"
                  : ""),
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
            {rows.map((e, i) => (
              // Rows that are not shown still print.
              <tr key={e.id} className={i > 9 && !every ? "extra" : ""}>
                <td>{btn("event:" + e.id, tn(e.name), "link")}</td>
                <td>
                  {fmt(e.date, {
                    weekday: "short",
                    day: "numeric",
                    month: "short",
                  })}
                </td>
                <td>{duration(e).toLocaleString(locale)}</td>
                <td>{e.done ? "✓" : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length > 10 && (
        <button
          type="button"
          className="outline showRows"
          onClick={() => showEvery(!every)}
        >
          {every
            ? t("Show fewer")
            : t("Show all rows") + " (" + rows.length + ")"}
        </button>
      )}
    </article>
  );
}
/** The person's own classes; filters of the calendar do not count here. */
const mine = () => db.events.filter(belongs);
/** Every building as the campus map shows it. */
function spots() {
  const directory = loc();
  const ahead = mine().filter(upcoming);
  return places.map((place, i) => {
    const meta = directory.meta(i);
    const first = ahead.find((e) => e.place === place);
    return {
      i,
      name: tn(place),
      number: directory.number(i),
      tone: tone(i),
      building: meta.building && tn(meta.building),
      address: meta.verified ? meta.address || "" : "",
      at: meta.at,
      ahead: first && shortWhen(first) + ": " + tn(first.name),
    };
  });
}
/** The walks between the classes of one day. The whole timetable has none:
    its classes belong to different people. */
function walksOn(date: string) {
  if (role === 2) return [];
  const day = mine().filter((e) => e.date === date && !e.async && !e.cancelled);
  const known = (i: number) => loc().meta(i).at;
  return day.slice(1).flatMap((e, k) => {
    const [from, to] = [day[k], e].map((x) => places.indexOf(x.place));
    const way = known(from) && known(to) && walk(from, to);
    const pause = minutes(e.start) - minutes(day[k].end);
    return way ? [{ ...way, from, to, pause, id: e.id }] : [];
  });
}
/** A building, where it is and how to get there, also from the class before. */
function whereIs(i: number, e?: Lesson) {
  const next = e || mine().find((x) => upcoming(x) && x.place === places[i]);
  const legs = next
    ? walksOn(next.date).filter((x) => x.id === next.id && x.to === i)
    : [];
  return loc().details(
    i,
    <PlaceMap
      lang={lang}
      icon={icon}
      spots={spots()}
      legs={legs}
      place={i}
      open={(j) => dispatch("place:" + j)}
    />,
  );
}
function Campus() {
  const [query, setQuery] = useState("");
  const directory = loc();
  // What waits for you in each building, at a glance.
  const ahead = events().filter(upcoming);
  const next = ahead[0];
  const legs = next ? walksOn(next.date) : [];
  const wanted = query.trim().toLocaleLowerCase();
  const found = places
    .map((name, i) => ({ name: tn(name), i }))
    .filter(({ i }) =>
      [directory.label(i), ...bothNames(places[i])]
        .join(" ")
        .toLocaleLowerCase()
        .includes(wanted),
    );
  return (
    <>
      <CampusMap
        lang={lang}
        icon={icon}
        spots={spots()}
        legs={legs}
        day={
          next
            ? fmt(next.date, { weekday: "long", day: "numeric", month: "long" })
            : ""
        }
        next={next && places.indexOf(next.place)}
      />
      <article className="panel">
        <div className="reportBar">
          <label>
            {t("Find a building or room")}
            <input
              type="search"
              name="Search"
              placeholder={t("Building or number")}
              value={query}
              onChange={(ev) => setQuery(ev.currentTarget.value)}
            />
          </label>
          {whole() &&
            btn(
              "locationEdit:" + places.length,
              <>
                {icon("Plus")}
                {t("Add location")}
              </>,
              "primary",
            )}
        </div>
        <div className="doors">
          {nodes(
            found.map(({ name, i }) =>
              btn(
                "place:" + i,
                <>
                  <Plate
                    big
                    look={{
                      number: directory.number(i),
                      place: name,
                      tone: tone(i),
                    }}
                  />
                  <span>
                    <strong>{name}</strong>
                    <small>
                      {t("Room")} {directory.number(i)}
                      {directory.floor(i)
                        ? ", " +
                          t("Floor").toLowerCase() +
                          " " +
                          directory.floor(i)
                        : ""}
                    </small>
                    {nodes(
                      ahead
                        .filter((e) => e.place === places[i])
                        .slice(0, 1)
                        .map((e) => (
                          <small className="ahead">
                            {shortWhen(e)}: {tn(e.name)}
                          </small>
                        )),
                    )}
                  </span>
                </>,
                "door",
              ),
            ),
          )}
        </div>
        {found.length ? "" : empty()}
      </article>
    </>
  );
}
/** The third one reads "Employee, whole timetable": no separate kind of person. */
const title = () =>
  t(
    account?.role === 1 && !account.planner && myYears().length
      ? "Year coordinator"
      : roles[role],
  );
function Scope() {
  const mine = myYears();
  if (account?.role !== 1 || !account.teacher) return null;
  if (!account.planner && !mine.length) return null;
  // "Plan roku 3 PL", or without the list when there are many.
  const names = [...new Set(mine.map((x) => `${x.year} ${x.program}`))],
    year =
      t("Timetable of the year") +
      (names.length < 3 ? " " + names.join(", ") : "");
  return (
    <div className="switch scope">
      {[
        ["own", t("My classes")],
        ["all", account.planner ? t("Whole timetable") : year],
      ].map(([scope, label]) => (
        <button
          type="button"
          key={scope}
          data-a={"scope:" + scope}
          aria-pressed={(role === 2) === (scope === "all")}
          className={(role === 2) === (scope === "all") ? "active" : ""}
          onClick={() => dispatch("scope:" + scope)}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
/** Who is signed in, above both parts of the profile. */
function Person() {
  return (
    <article className="panel person">
      <Avatar name={person()} photo={account?.photo} />
      <div>
        <h2>{person()}</h2>
        <p>
          {[
            title(),
            role === 0
              ? tn(programOf({ group: studentGroup() })) +
                ", " +
                t("Group").toLowerCase() +
                " " +
                studentGroup()
              : role === 1 && account
                ? tn(lecturer()) || t("I do not teach")
                : "",
            account ? account.email : t("Demo account"),
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
      </div>
      <div className="flex">
        {account ? "" : btn("accounts", t("Change role"), "outline")}
        {account?.role === 1 && !account.verified
          ? btn("code", t("Enter a code"), "outline")
          : ""}
        {btn("logout", t("Logout"), "outline")}
      </div>
      {/* A wide screen has the same switch under the menu. */}
      <div className="phoneLang">
        <span aria-hidden="true">{t("Language")}</span>
        <LanguageSwitch value={lang} change={changeLanguage} />
      </div>
      <div className="switch">
        {["Profile", "Settings"].map((p) => (
          <button
            type="button"
            key={p}
            data-a={p}
            aria-pressed={page === p}
            className={page === p ? "active" : ""}
            onClick={() => dispatch(p)}
          >
            {t(p === "Profile" ? "Overview" : "Preferences")}
          </button>
        ))}
      </div>
    </article>
  );
}
function Dashboard() {
  const items = events().filter((e) => !e.cancelled);
  const waiting = (status: string) =>
    visibleJobs().filter((j) => j.status === status).length;
  const news = {
    action: "Notifications",
    label: "Unread changes",
    value: changes().filter(unread).length,
  };
  return (
    <Overview
      items={items}
      campus={whole()}
      now={now()}
      term={t("Semester") + " " + termName(term(today))}
      termOf={term}
      figures={
        role === 2
          ? [
              {
                action: "Requests",
                label: "Requests to review",
                value: waiting("Pending"),
              },
              {
                action: "Requests",
                label: "Drafts to publish",
                value: waiting("Draft"),
              },
              news,
            ]
          : [
              {
                action: "Calendar",
                label: "Classes left this week",
                value: items.filter(
                  (e) => upcoming(e) && monday(e.date) === monday(today),
                ).length,
              },
              news,
              role
                ? {
                    action: "Requests",
                    label: "Requests waiting",
                    value: waiting("Pending"),
                  }
                : {
                    action: "electives",
                    label: "Electives in your plan",
                    value: items.filter((e) => e.type === "Elective").length,
                  },
            ]
      }
      t={t}
      tn={tn}
      locale={locale}
      look={look}
      open={dispatch}
    >
      <article className="panel">
        <h2>{t("More")}</h2>
        <div className="links">
          {nodes(
            (
              [
                ["electives", "GraduationCap", "Elective courses"],
                ["Reports", "ChartColumn", "Reports"],
                ...(role ? [["Campus", "MapPin", "Campus"]] : []),
                ["Assistant", "Sparkles", "Assistant"],
                ...(whole()
                  ? [
                      ["Years", "GraduationCap", "Years"],
                      ["resources", "Building2", "Resources"],
                      ["History", "Clock3", "History"],
                    ]
                  : []),
              ] as [string, string, string][]
            ).map(([a, i, label]) =>
              btn(
                a,
                <>
                  {icon(i)}
                  {t(label)}
                  {arrow}
                </>,
                "wide",
              ),
            ),
          )}
        </div>
      </article>
    </Overview>
  );
}
function Preferences() {
  return (
    <div className="settings">
      <article className="panel">
        <h2>{t("View")}</h2>
        {role === 0 && !account
          ? select("Group", groups, studentGroup(), "membership")
          : ""}
        {select("Appearance", ["System", "Light", "Dark"], theme)}
        <label className="toggle">
          <span>
            {t("Notify")}
            <small>{t("Notify hint")}</small>
          </span>
          <input
            type="checkbox"
            role="switch"
            name="notify"
            defaultChecked={!muted()}
          />
        </label>
      </article>
      {account ? (
        <Settings
          account={account}
          groups={groups}
          teachers={teachers}
          t={t}
          tn={tn}
          changed={(next) => {
            account = next;
            role = roleOf(account);
            render();
          }}
          removed={() => {
            dispatch("logout");
          }}
        />
      ) : (
        <article className="panel">
          <h2>{t("Your own account")}</h2>
          <p>{t("Own account hint")}</p>
          {btn("register", t("Create an account"), "primary")}
        </article>
      )}
      {account ? (
        ""
      ) : (
        <article className="panel">
          <h2>{t("Demo data")}</h2>
          <p>{t("Demo data hint")}</p>
          {btn("reset", t("Reset demo"), "outline")}
        </article>
      )}
    </div>
  );
}
function Body() {
  const describe = (e: Lesson) =>
    [
      tn(e.name),
      fmt(e.date),
      hours(e),
      room(e).replace(" · ", ", "),
      e.cancelled ? t("Cancelled") : "",
    ]
      .filter(Boolean)
      .join(", ");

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
          card={(e) => <EventCard e={e} />}
          tn={tn}
          icon={icon}
          open={dispatch}
          propose={propose}
          understand={(text) => understand(text, commandsKnow())}
          rooms={vacancies}
          first={question}
        />
      );
    case "Profile":
    case "Settings":
      return (
        <>
          <Person />
          {page === "Profile" ? <Dashboard /> : <Preferences />}
        </>
      );
    case "History":
      return (
        <article className="panel">
          {nodes(
            [...(db.audit || [])].reverse().map((x) => (
              <p>
                <strong>
                  {x.detail === undefined
                    ? x.action.replace(" · ", ": ")
                    : t(x.action) + ": " + tn(x.detail)}
                </strong>
                <small>
                  {x.user}, {moment(x.at)}
                </small>
              </p>
            )),
          )}
          {nodes(changes().map(note))}
        </article>
      );
    case "Reports":
      return <Report />;
    case "Years":
      return (
        <Coordinators
          years={yearsNow()}
          today={today}
          version={db.version}
          admin={account?.role === 2}
          load={
            account
              ? cloud.colleagues
              : () =>
                  Promise.resolve(
                    teachers.map((name, i) => ({
                      id: "demo" + i,
                      name,
                      teacher: name,
                      whole: false,
                    })),
                  )
          }
          confirm={(academic, given) => {
            if (account)
              return void send(() => cloud.confirmYears(academic, given));
            db.years = [
              ...yearsNow().filter(
                (x) =>
                  !given.some(
                    (y) => same(x, { ...y, academic }) && x.person === y.person,
                  ),
              ),
              ...given
                .filter((x) => x.on)
                .map(({ on: _, ...x }) => ({
                  ...x,
                  academic,
                  name: teachers[+x.person.slice(4)],
                })),
            ];
            finish();
          }}
          give={(person, on) => void send(() => cloud.giveWhole(person, on))}
          icon={icon}
          t={t}
          tn={tn}
        />
      );
    case "Requests":
      return (
        <article className="panel">
          {role === 1 ? (
            <div className="toolbar start">
              {btn(
                "new",
                <>
                  {icon("Plus")}
                  {t("New event")}
                </>,
                "primary",
              )}
              {btn("electives", t("Propose an elective date"), "outline")}
            </div>
          ) : (
            ""
          )}
          <p className="lead">
            {t(
              role === 2
                ? whole()
                  ? "Changes in the whole plan"
                  : "Changes in my years"
                : "Changes of my classes",
            )}
          </p>
          <section id="requests">
            <Requests
              jobs={visibleJobs()}
              admin={role === 2}
              t={t}
              when={moment}
              merge={mergeDrafts}
              tn={tn}
              stage={stage}
              act={dispatch}
              open={(i) => dispatch("job:" + i)}
              difference={(j) => {
                const x = j.items[0],
                  { kind, values } = difference(x);
                return (
                  <>
                    <small>
                      {kind} · {shortWhen(x.after)}
                    </small>
                    {values}
                    {open(j) &&
                      !review(j).stale &&
                      conflictsOf(j.items, db.events).length > 0 && (
                        <small className="clashing">
                          {collision(conflictsOf(j.items, db.events))}
                        </small>
                      )}
                    <small>
                      {[
                        j.who || (j.author == null ? "" : names[j.author]),
                        t("Reason").toLowerCase() + ": " + tn(x.reason),
                      ]
                        .filter(Boolean)
                        .join(", ")}
                    </small>
                  </>
                );
              }}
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
const dropDate = (target: EventTarget) => {
  const el = (target as HTMLElement).closest<HTMLElement>(
    '[data-drop],[data-a^="date:"]',
  );
  return el?.dataset.drop || el?.dataset.a?.slice(5);
};
function dragOver(ev: React.DragEvent) {
  if (role === 2 && dropDate(ev.target)) ev.preventDefault();
}
function drop(ev: React.DragEvent) {
  const target = dropDate(ev.target),
    value = ev.dataTransfer.getData("text/plain");
  if (
    role === 2 &&
    target &&
    /^event:\d+$/.test(value) &&
    get(value.slice(6))
  ) {
    ev.preventDefault();
    editor([+value.slice(6)], false, target);
  }
}
// Every page has its own address, so Back, reload and bookmarks work.
let routed = false;
function route() {
  const next = location.hash.slice(2);
  if (allowed(next)) page = next;
}
window.addEventListener("popstate", () => {
  if (!location.hash.startsWith("#/")) return;
  route();
  dialog.close();
  render();
});
function render() {
  // The right to a page may have ended in the meantime.
  if (!allowed(page)) page = "Home";
  // Own classes are changed one by one, not arranged.
  if (mode === "Arrange" && role !== 2) mode = "Week";
  if (!chosen) day = page === "Home" ? startDay() : today;
  t = translate(lang);
  tn = translateName(lang);
  locale = localeOf(lang);
  document.documentElement.lang = languages[lang].toLowerCase();
  document.title = t(page) + " | GUMed Schedule";
  if (location.hash !== "#/" + page)
    history[routed ? "pushState" : "replaceState"](null, "", "#/" + page);
  routed = true;
  document.body.className =
    (role ? "staff " : "") +
    (role === 2 ? "admin " : "") +
    (collapsed ? "mini " : "") +
    (theme === "Dark" ||
    (theme === "System" && matchMedia("(prefers-color-scheme:dark)").matches)
      ? "dark"
      : "");
  const slide = shown && shown !== page ? menuMark() : null;
  shown = page;
  flushSync(() => {
    revision++;
    notifyView?.();
  });
  if (slide) arrive(slide());
}
let shown = "";
function visibleJobs() {
  // The change that replaced this one is on the list too. Its sender still
  // sees that the planner decided differently.
  const current = db.jobs.filter(
    (j) => !settled(j) || (role === 1 && j.status === "Rejected"),
  );
  return role === 2
    ? current
    : current.filter(
        (j) =>
          (j.author === 1 && (j.by || "") === (account?.id || "")) ||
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
      className="workspace"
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
                person().split(" ")[0]
              : t(page === "Settings" ? "Profile" : page)}
          </h1>
          {page === "Calendar" ? <Toolbar /> : ""}
          {page === "Reports" ? (
            <div className="toolbar">
              <Filters />
            </div>
          ) : (
            ""
          )}
        </div>
        <Body />
      </main>
    </div>
  );
}
const toastRoot = createRoot($("#toast"));
let timer: number;
function finish(message = "Saved") {
  save();
  dialog.close();
  render();
  const toast = $("#toast");
  toastRoot.render(t(message));
  // Shown last, so it lies above a dialog that opens in the same step.
  const floats = "showPopover" in toast;
  if (floats)
    queueMicrotask(() => {
      if (toast.matches(":popover-open")) toast.hidePopover();
      toast.showPopover();
    });
  clearTimeout(timer);
  timer = window.setTimeout(
    () => (floats ? toast.hidePopover() : toastRoot.render(null)),
    3500,
  );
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
// A click on the dimmed page closes the dialog, unless a form is open in it.
dialog.addEventListener("mousedown", (ev) => {
  if (ev.target === dialog && !dialog.querySelector("form")) {
    const box = dialog.getBoundingClientRect();
    if (
      ev.clientX < box.left ||
      ev.clientX > box.right ||
      ev.clientY < box.top ||
      ev.clientY > box.bottom
    )
      dialog.close();
  }
});
document.addEventListener("click", (ev) => {
  for (const menu of root.querySelectorAll<HTMLDetailsElement>(
    ":is(.more, .filters)[open]",
  ))
    if (!ev.composedPath().includes(menu)) menu.open = false;
});
document.addEventListener("keydown", (ev) => {
  const menu =
    ev.key === "Escape" &&
    !dialog.open &&
    root.querySelector<HTMLDetailsElement>(":is(.more, .filters)[open]");
  if (!menu) return;
  menu.open = false;
  menu.querySelector("summary")!.focus();
});
// Typed data must not vanish with Escape or the close button.
let typed = false;
dialog.addEventListener("input", (ev) => {
  if ((ev.target as HTMLElement).closest("form")) typed = true;
});
function mayClose() {
  const ask = dialog.querySelector<HTMLElement>(".discard");
  if (!typed || !ask || !ask.hidden) return true;
  ask.hidden = false;
  ask.querySelector("button")!.focus();
  return false;
}
dialog.addEventListener("cancel", (ev) => {
  if (ev.target === dialog && !mayClose()) ev.preventDefault();
});
// The browser cannot point at a wrong field in a closed section.
dialog.addEventListener(
  "invalid",
  (ev) => {
    const part = (ev.target as HTMLElement).closest("details");
    if (part) part.open = true;
  },
  true,
);
let modalKey = 0;
function modal(title: string, html: ReactNode) {
  flushSync(() =>
    modalRoot.render(
      <div
        key={++modalKey}
        className="dialogBody"
        onChange={handleChange}
        onSubmit={submit}
      >
        <div className="between">
          <h2 id="title">{t(title)}</h2>
          {btn("close", icon("X"), "", "Close")}
        </div>
        {html}
        <div
          className="discard"
          role="alertdialog"
          aria-label={t("Discard?")}
          hidden
        >
          <p>{t("Discard?")}</p>
          {btn("keep", t("Keep editing"), "primary")}
          {btn("discard", t("Discard"), "outline")}
        </div>
      </div>,
    ),
  );
  typed = false;
  dialog.classList.toggle("drawer", title === "View details");
  dialog.setAttribute("aria-labelledby", "title");
  dialog.showModal();
  dialog.querySelector("button")!.focus();
}
function dispatch(action: string) {
  let [a, v] = action.split(":"),
    e = get(v);
  const seen = { page, day, mode: view() };
  switch (a) {
    case "landing":
      // The session stays, so the landing page offers the way back.
      history.replaceState(
        null,
        "",
        location.pathname + location.search + "#start",
      );
      leave("#2b45e6", "GUMed Schedule");
      return;
    case "logout":
    case "register":
      if (account) cloud.forget();
      closeSession();
      history.replaceState(
        null,
        "",
        location.pathname +
          location.search +
          (a === "register" ? "#signup" : ""),
      );
      leave("#2b45e6", "GUMed Schedule");
      return;
    case "reset":
      return modal(
        "Reset demo",
        <>
          <p>{t("Demo data hint")}</p>
          {btn("confirmReset", t("Reset demo"), "primary")}
          {btn("close", t("Cancel"))}
        </>,
      );
    case "confirmReset":
      db = seed(today);
      sessionStorage.removeItem("arranging");
      save();
      location.reload();
      return;
    case "close":
      if (mayClose()) dialog.close();
      return;
    case "discard":
      return dialog.close();
    case "keep":
      dialog.querySelector<HTMLElement>(".discard")!.hidden = true;
      dialog.querySelector<HTMLElement>("form input")?.focus();
      return;
    case "collapse":
      collapsed = !collapsed;
      break;
    case "prev":
    case "next": {
      chosen = true;
      let dir = a === "prev" ? -1 : 1;
      if (view() === "Month") {
        let x = dt(day);
        x.setMonth(x.getMonth() + dir, 1);
        day = iso(x);
      } else day = add(day, dir * (view() === "Day" ? 1 : 7));
      break;
    }
    case "today":
      chosen = true;
      day = today;
      break;
    case "date":
      chosen = true;
      day = v;
      if (page === "Calendar") mode = "Day";
      else agenda = "Day";
      break;
    case "openDay":
      chosen = true;
      day = v;
      mode = "Day";
      filters = {};
      showAll();
      page = "Calendar";
      window.scrollTo(0, 0);
      break;
    case "mode":
      if (page === "Home") {
        agenda = v;
        break;
      }
      mode = v;
      // In the evening nothing of today can be moved, so open the next classes.
      if (v === "Arrange" && day === today) {
        const free = arranging
          .changed(db.events, mineWork().items)
          .filter(
            (x) =>
              x.date >= day &&
              !x.async &&
              !x.cancelled &&
              !arranging.fixed(x, now()) &&
              !locked(x),
          )
          .map((x) => x.date)
          .sort();
        chosen = true;
        day = free[0] || day;
      }
      break;

    case "clearFilters":
      filters = {};
      showAll();
      filterKey++;
      break;
    case "accounts":
      if (account) return;
      return modal(
        "Select account",
        nodes(
          roles.map((r, i) =>
            btn(
              "role:" + i,
              <>
                <strong>
                  {t(r)}, {names[i]}
                </strong>
                <small>
                  {t(
                    [
                      "Timetable, room changes and electives",
                      "Your classes and change requests",
                      "Planning, conflicts and publishing",
                    ][i],
                  )}
                </small>
              </>,
              "row pick",
            ),
          ),
        ),
      );
    case "code":
      return staffCode(() => finish());
    case "scope":
      if (!account?.teacher) return;
      localStorage.setItem("gumed-scope", v);
      role = roleOf(account);
      dialog.close();
      filters = startFilters();
      showAll();
      selected = [];
      page = "Calendar";
      break;
    case "role": {
      if (account) return;
      const next = demoSession(v).role;
      dialog.close();
      void travel("#2b45e6", t(roles[next]), () => {
        detail = "";
        unreadOnly = false;
        role = next;
        sessionStorage.demo = v;
        page = role === 2 ? "Calendar" : "Home";
        filters = {};
        showAll();
        selected = [];
        day = today;
        chosen = false;
        mode = "Week";
        // The sheet already carries this change of page.
        shown = page;
        render();
        window.scrollTo(0, 0);
        arrive(1, 0.25);
      });
      return;
    }
    case "export":
      return modal(
        "Export to calendar",
        <>
          <p>{t("Export hint")}</p>
          {nodes(
            (
              [
                ["Week", "This week"],
                ["Month", "This month"],
                ["Semester", "This semester"],
                ["Schedule", "Whole schedule"],
                ["Elective courses", "Elective courses"],
              ] as const
            ).map(([k, label]) => btn("ics:" + k, t(label), "row pick")),
          )}
        </>,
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
      if (!items.length)
        return modal("Export to calendar", empty("No classes to export"));
      return download(
        "GUMed.ics",
        "text/calendar;charset=utf-8",
        calendarFile(items.map(localized), room),
      );
    }
    case "history":
      return modal(
        "Changes",
        nodes(
          changes()
            .filter((x) => x.after.id === +v)
            .map(compare),
        ) || empty("No changes yet"),
      );
    case "event":
      if (!e) return;
      return modal(
        "View details",
        <>
          <div className={"sign small " + look(e).tone}>
            <div className="signRoom">
              <span>{e.async ? "" : t("Room")}</span>
              <b className={look(e).number.length > 4 ? "long" : ""}>
                {look(e).number}
              </b>
              <span>{look(e).place}</span>
            </div>
          </div>
          {summary(e)}
          {role === 2 && unsaved(e.id)}
          {locked(e) && <p className="locked">{locked(e)}</p>}
          {role && !locked(e) && unfinished(e) ? (
            <div className="quick">
              {(Object.keys(quickForms) as Quick[])
                .filter((kind) => !e.async || kind === "cancel")
                .map((kind) => (
                  <React.Fragment key={kind}>
                    {btn(
                      kind + ":" + v,
                      <>
                        {icon(quickForms[kind].icon)}
                        {t(quickForms[kind].title)}
                      </>,
                    )}
                  </React.Fragment>
                ))}
            </div>
          ) : (
            ""
          )}
          <div className="actions">
            {role && !locked(e)
              ? btn(
                  "edit:" + v,
                  t(unfinished(e) ? "Edit other details" : "Edit"),
                  unfinished(e) ? "outline" : "primary",
                )
              : ""}
            {e.async
              ? ""
              : btn(
                  placeOf(e),
                  t("Directions"),
                  role && !locked(e) ? "outline" : "primary",
                )}
            {(whole() ||
              (role === 2 &&
                !lacking(
                  {
                    items: [{ before: null, after: e, reason: "" }],
                    status: "",
                  },
                  [account!.id],
                ).length)) &&
            !e.done &&
            !e.cancelled &&
            e.date + "T" + e.end <= now()
              ? btn("done:" + v, t("Mark completed"), "outline")
              : ""}
            {arranges(e) ? btn("copy:" + v, t("Copy"), "outline") : ""}
            {role && !locked(e) && unfinished(e) && !e.async && canPutAside()
              ? btn("aside:" + v, t("Put aside to move"), "outline")
              : ""}
            {btn("ics:" + v, t("Export to calendar"), "outline")}
            {btn("history:" + v, t("Changes"), "outline")}
          </div>
        </>,
      );
    case "done":
      if (!e) return;
      if (account) return void send(() => cloud.complete(e.id));
      audit("Completed", e.name);
      db.events = db.events.map((x) => (x === e ? { ...e, done: true } : x));
      return finish();
    case "place":
      return modal("Location", whereIs(+v, get(action.split(":")[2])));
    case "locationEdit":
      return modal(places[+v] ? "Location" : "Add location", loc().form(+v));
    case "electives": {
      const items = db.events
        .filter(
          (x) =>
            x.type === "Elective" &&
            !x.cancelled &&
            x.date >= today &&
            (arranges(x) ||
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
              <section className="elective">
                {summary(x)}
                {role
                  ? btn("copy:" + x.id, t("Propose a new date"), "outline")
                  : btn(
                      "join:" + x.id,
                      t(joined(x) ? "Remove from calendar" : "Add to calendar"),
                      joined(x) ? "outline" : "primary",
                    )}
              </section>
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
                {nodes(clash.map((x) => summary(x)))}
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
                {": "}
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
                t(catalogLabels[i]) + " (" + catalogs[k].length + ")",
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
            {btn("locationEdit:" + places.length, t("Add location"), "primary")}
          </>,
        );
      return modal(
        catalogLabels[Object.keys(catalogs).indexOf(v)],
        <>
          <p>{catalogs[v].map(tn).join(", ")}</p>
          <form id="catalog" data-key={v}>
            {field("Name", "")}
            <button className="primary">{t("Save")}</button>
          </form>
        </>,
      );
    }
    case "read":
      if (account) own()!.read = db.changes.length;
      else db.read[role] = db.changes.length;
      return finish("Marked as read");
    case "unread":
    case "all":
      unreadOnly = a === "unread";
      break;
    case "note": {
      const id = db.changes.length - Number(v);
      const seen = own()?.seen || (db.seen ??= [[], [], []])[role];
      if (!seen.includes(id)) seen.push(id);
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
        nodes(myConflicts().map(clash(true))) || empty("No conflicts"),
      );
    case "aside":
      if (!e || !role) return;
      trayOpen = true;
      putAside(withWork().find((x) => x.id === e.id) || e);
      break;
    case "copy":
      if (!e) return;
      return editor([+v], true, add(e.date, 7));
    case "copyWeek":
      return modal(
        "Copy week",
        <form id="copyWeek">
          <p>{t("Copy week hint")}</p>
          {field("Date", add(monday(day), 7), "date")}
          <ConflictCheck check={liveCheck}>
            <Reason ready={[]} />
          </ConflictCheck>
        </form>,
      );
    case "edit":
      return editor([+v]);
    case "room":
    case "move":
    case "cancel":
      return quick(a, +v);
    case "bulk":
      return selected.length
        ? editor(selected)
        : modal("Edit selected", <p>{t("Bulk hint")}</p>);
    case "new":
      if (!role) return;
      return editor([]);
    case "panel":
      return jobPanel(+v);
    case "solve":
      return solvePanel(+v);
    case "job": {
      const jobs = visibleJobs();
      return jobPanel(db.jobs.indexOf(jobs[+v]));
    }
    case "reject":
      if (!open(db.jobs[+v]) || !decides(db.jobs[+v])) return;
      if (account) return void decide(db.jobs[+v], "reject");
      audit("Rejected", db.jobs[+v].items[0].after.name);
      db.jobs[+v].status = "Rejected";
      return finish("Request rejected");
    case "publish": {
      const j = db.jobs[+v];
      if (!mayPublish(j)) return;
      if (blocked(j)) return jobPanel(+v);
      if (account) return void decide(j, "publish");
      publish(j);
      return finish("Now in the timetable");
    }
    case "withdraw": {
      const j = db.jobs[+v];
      if (!j || !open(j) || !sentByMe(j)) return;
      if (account) return void decide(j, "withdraw");
      j.status = "Withdrawn";
      return finish("Request withdrawn");
    }
    case "undo": {
      const j = db.jobs[+v];
      if (!mayUndo(j)) return;
      const items = reversed(j);
      if (conflictsOf(items, db.events).length) return jobPanel(+v);
      if (account) return void decide(j, "undo");
      apply(items);
      audit("Change undone", j.items[0].after.name);
      j.status = "Undone";
      return finish("Change undone");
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
                tn(e.name),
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
  // Weeks look alike, so the move shows whether time went on or back.
  if (page === seen.page && (day !== seen.day || view() !== seen.mode))
    turn(day < seen.day ? -1 : 1);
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
        <span className="sr">{t("Search")}</span>
        <input
          type="search"
          placeholder={t("Search classes, people and rooms")}
          value={query}
          onChange={(e) => setQuery(e.currentTarget.value)}
        />
      </label>
      <section id="results">
        {!query.trim() ? (
          <p className="empty">{t("Search hint")}</p>
        ) : (
          lookup(
            items,
            places,
            loc(),
            query,
            t,
            tn,
            btn,
            (d) => fmt(d, { weekday: "short", day: "numeric", month: "short" }),
            now(),
          ) || empty()
        )}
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
    if (account) own()!.muted = !f.checked;
    else (db.muted ??= {})[role] = !f.checked;
    save();
  } else if (n === "membership") {
    db.studentGroup = v;
    filters = {};
    showAll();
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
  if (account || (ev.key !== null && ev.key !== "campus")) return;
  db = store.read() || seed(today);
  loadCatalogs();
  selected = selected.filter((id) => get(id));
  dialog.close();
  render();
};
matchMedia("(prefers-color-scheme:dark)").onchange = render;
filters = startFilters();
route();
render();
appRoot.render(<Application />);
// The app opens with the saved profile; another device may have changed it.
if (account)
  void refresh().then((next) => {
    if (!account) return;
    if (!next) return dispatch("logout");
    if (JSON.stringify(next) === JSON.stringify(account)) return;
    account = next;
    role = roleOf(account);
    // An open form keeps what the person is typing.
    if (!dialog.open && !document.querySelector("#details")) render();
  });
// Changes of others arrive within half a minute, or on coming back to the tab.
if (account) {
  const newest = () => void sync().catch(() => {});
  newest();
  setInterval(newest, 20000);
  document.addEventListener("visibilitychange", newest);
  window.addEventListener("online", newest);
}

/** A tab left open keeps running the version it was opened with. Coming back
    to it opens the published one, unless something is being written. */
const running = (html: Document | Element) =>
  html
    .querySelector('script[type="module"][src]')
    ?.getAttribute("src")
    ?.split("/")
    .pop();
const version = running(document);
async function renew() {
  if (document.hidden || dialog.open || !version) return;
  const page = await fetch(location.pathname, { cache: "no-store" })
    .then((r) => (r.ok ? r.text() : ""))
    .catch(() => "");
  const next = running(new DOMParser().parseFromString(page, "text/html"));
  // Asked once for each version, so a slow server cannot cause a loop.
  if (!next || next === version || sessionStorage.version === next) return;
  if (dialog.open || document.activeElement?.matches("input, textarea")) return;
  sessionStorage.version = next;
  location.reload();
}
document.addEventListener("visibilitychange", () => void renew());
window.addEventListener("focus", () => void renew());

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
