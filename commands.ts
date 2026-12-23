import { add, groups, iso, monday, types } from "./demo";
import type { Lesson } from "./domain";
import { bothNames, translate } from "./lang";

/* Turns a sentence such as "dodaj biochemię jutro 10:00, sala 104" into a
   filled form. Nothing is saved here: a person checks the form and sends it. */
export interface Draft {
  action: "create" | "change" | "cancel";
  /** The class to change; none when it is created. */
  id?: number;
  fields: Partial<Lesson>;
  weekly?: number;
}
export type Understood =
  { draft: Draft } | { problem: "how" | "which" | "what" } | null;
type Known = {
  today: string;
  /** Classes this person may change, sorted by time. */
  items: Lesson[];
  subjects: string[];
  places: string[];
  teachers: string[];
  room: (place: number) => string;
  /** Whether a class has not started yet. */
  ahead: (e: Lesson) => boolean;
};

export const plain = (s: string) =>
  s
    .toLowerCase()
    .replaceAll("ł", "l")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[–—]/g, "-");
const words = (s: string): string[] => plain(s).match(/[a-z0-9/]+/g) || [];
/** Polish endings change, so a longer word only has to begin the same way. */
const same = (word: string, name: string) =>
  name.length < 4
    ? word === name
    : word.length > 2 &&
      word.startsWith(name.slice(0, Math.max(4, name.length - 2)));
function score(text: string[], name: string) {
  let points = 0,
    last = -2;
  for (const part of words(name)) {
    // A single letter counts only next to its name, as in "Szpital B".
    const at =
      part.length < 3
        ? text[last + 1] === part
          ? last + 1
          : -1
        : text.findIndex((w) => same(w, part));
    if (at >= 0) {
      points++;
      last = at;
    }
  }
  return points;
}
/** The one name that fits best; none when two fit equally well. */
function best(text: string[], names: string[], forms = bothNames) {
  const list = names
    .map((name) => ({
      name,
      points: Math.max(...forms(name).map((f) => score(text, f))),
    }))
    .sort((a, b) => b.points - a.points);
  return list[0]?.points && list[0].points !== list[1]?.points
    ? list[0].name
    : undefined;
}

/** Whether every word is there, with any ending: "fizjologię" finds
    "Fizjologia", and the beginning of a word is enough while typing. */
export function mentions(query: string, texts: string[]) {
  const there = words(texts.join(" "));
  const wanted = words(query);
  return (
    wanted.length > 0 &&
    wanted.every((w) => there.some((x) => x.startsWith(w) || same(w, x)))
  );
}

const weekdays = [
  /\b(poniedzial\w*|monday)\b/,
  /\b(wtor\w*|tuesday)\b/,
  /\b(srod[aeyo]\w*|wednesday)\b/,
  /\b(czwart\w*|thursday)\b/,
  /\b(piat(ek|ku|kow\w*)|friday)\b/,
  /\b(sobot\w*|saturday)\b/,
  /\b(niedziel\w*|sunday)\b/,
];
const months = "sty|lut|mar|kwi|maj|cze|lip|sie|wrz|paz|lis|gru".split("|");
const english = "jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec".split("|");
/** Finds a date and returns the text without it, so 22.12 is no time. */
function takeDate(text: string, today: string) {
  let date: string | undefined;
  const real = (y: number, m: number, d: number) => {
    const value = new Date(y, m - 1, d, 12);
    return value.getMonth() === m - 1 && value.getDate() === d
      ? iso(value)
      : undefined;
  };
  // Without a year the nearest such day ahead is meant.
  const near = (m: number, d: number) => {
    const y = Number(today.slice(0, 4)),
      value = real(y, m, d);
    return value && value < today ? real(y + 1, m, d) : value;
  };
  const cut = (
    pattern: RegExp,
    read: (m: RegExpMatchArray) => string | undefined,
  ) => {
    const m = date ? null : text.match(pattern);
    const value = m && read(m);
    if (!m || !value) return;
    date = value;
    text = text.replace(m[0], " ");
  };
  cut(/\b(\d{4})-(\d\d)-(\d\d)\b/, (m) => real(+m[1], +m[2], +m[3]));
  cut(
    /(?<!\b(?:o|od|do|at|from)\s)(?<![\d:-])\b(\d{1,2})\.(\d{1,2})(?:\.(\d{4}))?\b(?!\s*-)/,
    (m) => (m[3] ? real(+m[3], +m[2], +m[1]) : near(+m[2], +m[1])),
  );
  cut(/\b(\d{1,2})\s+([a-z]{3})[a-z]*\b/, (m) => {
    const month = Math.max(months.indexOf(m[2]), english.indexOf(m[2])) + 1;
    return month ? near(month, +m[1]) : undefined;
  });
  cut(/\b(pojutrz\w*|day after tomorrow)\b/, () => add(today, 2));
  cut(/\b(jutr\w*|tomorrow)\b/, () => add(today, 1));
  cut(/\b(dzis\w*|today)\b/, () => today);
  cut(/\b(za tydzien|in a week)\b/, () => add(today, 7));
  weekdays.forEach((pattern, i) =>
    cut(pattern, () => {
      const day = add(monday(today), i);
      if (/\b(przyszl\w*|next)\b/.test(text)) return add(day, 7);
      return day > today ? day : add(day, 7);
    }),
  );
  return { date, text };
}
const clock = (minutes: number) =>
  String(Math.floor(minutes / 60)).padStart(2, "0") +
  ":" +
  String(minutes % 60).padStart(2, "0");
const minutes = (v: string) => +v.slice(0, 2) * 60 + +v.slice(3);
function takeTime(text: string) {
  const at = (h: string, m?: string) =>
    +h < 24 && +(m || 0) < 60 ? +h * 60 + +(m || 0) : undefined;
  const one = String.raw`(\d{1,2})(?:[:.](\d{2}))?`;
  const range = text.match(
    new RegExp(String.raw`(?<!\d)${one}\s*(?:-|do|to|until)\s*${one}(?!\d)`),
  );
  if (range) {
    const start = at(range[1], range[2]),
      end = at(range[3], range[4]);
    if (start !== undefined && end !== undefined && start < end)
      return { start, end };
  }
  const single =
    text.match(/(?<!\d)(\d{1,2})[:.](\d{2})(?!\d)/) ||
    text.match(/\b(?:o|od|at|from|godzin\w*|godz\.?)\s+(\d{1,2})(?!\d)/);
  const start = single ? at(single[1], single[2]) : undefined;
  if (start === undefined) return {};
  const long = text.match(/(\d+)(?:[.,](\d))?\s*(min|h\b|godzin|hour)/);
  const length = long
    ? long[3] === "min"
      ? +long[1]
      : Number(long[1] + "." + (long[2] || 0)) * 60
    : undefined;
  return {
    start,
    end: length && start + length < 1440 ? start + length : undefined,
  };
}

/** When somebody wants a free room, as in "wolna sala jutro 14:00". Without a
    time it is now, or nine o'clock on another day; without an end 90 minutes. */
export function askedRoom(raw: string, stamp: string) {
  const text = plain(raw);
  if (
    !/\bwoln\w*\s+(sal|pokoj)|\bsal\w*\s+(jest\s+|sa\s+)?woln|\b(free|empty)\s+rooms?\b|\brooms?\s+(is\s+|are\s+)?free\b/.test(
      text,
    )
  )
    return null;
  const today = stamp.slice(0, 10),
    wanted = takeDate(text, today),
    date = wanted.date || today,
    hours = takeTime(wanted.text),
    // "wolna sala 14": a lone number is an hour here.
    bare = wanted.text.match(/(?<![\d:.,-])([01]?\d|2[0-3])(?![\d:.,-])/),
    start =
      hours.start ??
      (bare ? +bare[1] * 60 : date === today ? minutes(stamp.slice(11)) : 540);
  return {
    date,
    start: clock(start),
    end: clock(Math.min(hours.end ?? start + 90, 1439)),
  };
}

const verbs = {
  create: /\b(dodaj|stworz|utworz|zaplanuj|zaproponuj|wstaw|add|create)\b/,
  change: /\b(przenies|przeloz|przesun|zmien|move|reschedule|change|shift)\b/,
  cancel: /\b(odwolaj|anuluj|skasuj|usun|cancel|remove|delete)\b/,
};
/** Starts like a question; "how" is left out, as it asks about commands. */
const question =
  /^\W*(co|czy|kiedy|gdzie|kto|ktor\w*|jak(i|a|ie|ich)|ile|what|when|where|who|which|is|are|did|does|do)\b/;
/** The day a question is about, such as "co mam w piątek". */
export const askedDay = (raw: string, today: string) =>
  takeDate(plain(raw), today).date;
export function understand(raw: string, known: Known): Understood {
  const text = plain(raw);
  if (question.test(text)) return null;
  const verb = (["cancel", "change", "create"] as const).find((v) =>
    verbs[v].test(text),
  );
  if (!verb)
    return /\b(jak|how)\b.*\b(doda|stworz|utworz|przen|zmien|odwol|manipul|add|create|move|change|cancel)/.test(
      text,
    ) || /\b(nowe zajecia|new class)\b/.test(text)
      ? { problem: "how" }
      : null;
  const { today, items, places } = known;
  // "Move X from Tuesday TO Friday": what stands after the last "na" is new.
  const cutAt =
    verb === "change"
      ? Math.max(text.lastIndexOf(" na "), text.lastIndexOf(" to "))
      : -1;
  const before = cutAt < 0 ? text : text.slice(0, cutAt),
    after = cutAt < 0 ? (verb === "change" ? "" : text) : text.slice(cutAt + 4);

  const wanted = takeDate(after, today),
    hours = takeTime(wanted.text);
  const place = (part: string) => {
    const list = words(part);
    const number = places.findIndex((_, i) =>
      list.includes(plain(known.room(i))),
    );
    return number >= 0 ? places[number] : best(list, places);
  };
  const fields: Partial<Lesson> = {};
  if (wanted.date) fields.date = wanted.date;
  const target = place(wanted.text);
  if (target) fields.place = target;

  if (verb === "create") {
    const list = words(wanted.text);
    const name = best(list, known.subjects);
    const model = known.items.find((e) => e.name === name);
    const type = best(list, [...types], (x) => [
      translate(0)(x),
      translate(1)(x),
    ]);
    const group = groups.find((g) => list.includes(plain(g)));
    const teacher = best(list, known.teachers, (x) => [x.split(" ").at(-1)!]);
    const weeks = text.match(/\b(?:przez|for)\s+(\d{1,2})\s+(?:tyg|week)/);
    const start = hours.start ?? 540;
    return {
      draft: {
        action: verb,
        weekly: weeks ? Math.min(52, Math.max(1, +weeks[1])) : undefined,
        fields: {
          ...(model && {
            type: model.type,
            group: model.group,
            place: model.place,
          }),
          ...fields,
          name: name || "",
          date: fields.date || today,
          start: clock(start),
          end: clock(hours.end ?? Math.min(start + 90, 1439)),
          ...(type && { type }),
          ...(group && { group }),
          ...(teacher && { teacher }),
        },
      },
    };
  }

  const which = takeDate(before, today),
    list = words(which.text),
    from = takeTime(which.text).start;
  const name = best(list, [...new Set(items.map((e) => e.name))]);
  const room = verb === "cancel" || cutAt >= 0 ? place(which.text) : undefined;
  if (!name && !which.date && !room) return { problem: "which" };
  const found = items.find(
    (e) =>
      known.ahead(e) &&
      (!name || e.name === name) &&
      (!which.date || e.date === which.date) &&
      (from === undefined || e.start === clock(from)) &&
      (!room || e.place === room),
  );
  if (!found) return { problem: "which" };
  if (verb === "cancel")
    return {
      draft: { action: verb, id: found.id, fields: { cancelled: true } },
    };
  if (hours.start !== undefined) {
    const length = minutes(found.end) - minutes(found.start);
    fields.start = clock(hours.start);
    fields.end = clock(hours.end ?? Math.min(hours.start + length, 1439));
  }
  if (!Object.keys(fields).length) return { problem: "what" };
  return { draft: { action: verb, id: found.id, fields } };
}
