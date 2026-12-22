import { en } from "./locales/en";
import { pl } from "./locales/pl";
import { polishNames } from "./locales/names";

// The position is the value stored in localStorage.language.
export const languages = ["EN", "PL"];
const texts: Record<string, string>[] = [en, pl];

/** Interface texts. An unknown key, such as a custom semester, stays as it is. */
export const translate = (lang: number) => (key: string) =>
  Object.hasOwn(texts[lang], key) ? texts[lang][key] : key;

/** Names of classes, buildings, people and programmes from the demo data. */
export const translateName = (lang: number) => (name: string) =>
  languages[lang] === "PL" && Object.hasOwn(polishNames, name)
    ? polishNames[name]
    : name;

/** Both forms of a name, so that search works whatever the language is. */
export const bothNames = (name: string) => [name, translateName(1)(name)];

const stored = new Map(Object.entries(polishNames).map(([k, v]) => [v, k]));
/** Turns a name typed or shown in Polish back into the stored one. */
export const storedName = (name: string) => stored.get(name) ?? name;

/** English uses the day-month order common in Poland. */
export const localeOf = (lang: number) =>
  languages[lang] === "PL" ? "pl" : "en-GB";
