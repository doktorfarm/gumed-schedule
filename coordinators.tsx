import { useEffect, useState, type ReactNode } from "react";
import { AuthError } from "./auth";
import type { Confirmation } from "./cloud";
import type { Translate } from "./ui";
import {
  academicOf,
  yearName,
  type Colleague,
  type Coordinator,
} from "./years";

/** The year to confirm: from June on it is the next one. */
export const target = (today: string) =>
  academicOf(today) + +(today.slice(5, 7) >= "06" && today.slice(5, 7) < "10");
const programs = ["PL", "EN"] as const,
  studies = [1, 2, 3, 4, 5, 6];
type Props = {
  years: Coordinator[];
  today: string;
  /** Changes with every change of the timetable, so the list is read again. */
  version?: number;
  /** An administrator also gives the right to the whole timetable. */
  admin: boolean;
  load: () => Promise<Colleague[]>;
  confirm: (academic: number, given: Confirmation[]) => void;
  give: (person: string, on: boolean) => void;
  icon: (name: string) => ReactNode;
  t: Translate;
  tn: Translate;
};
/** Who arranges which year of studies, for one academic year at a time. */
export function Coordinators({
  years,
  today,
  version,
  admin,
  load,
  confirm,
  give,
  icon,
  t,
  tn,
}: Props) {
  const current = academicOf(today),
    [academic, setAcademic] = useState(target(today)),
    [people, setPeople] = useState<Colleague[]>(),
    [problem, tell] = useState("");
  useEffect(() => {
    let here = true;
    load().then(
      (list) => {
        if (!here) return;
        setPeople(list);
        tell("");
      },
      (error) =>
        here &&
        tell(error instanceof AuthError ? error.message : "Server error"),
    );
    return () => void (here = false);
  }, [version]);
  const list = years.filter((x) => x.academic === academic),
    at = (from: Coordinator[], year: number, program: string) =>
      from.filter((x) => x.year === year && x.program === program),
    // Last year's people are only suggested; the right never renews by itself.
    suggested = years.filter(
      (x) =>
        x.academic === academic - 1 &&
        !at(list, x.year, x.program).length &&
        (!people || people.some((p) => p.id === x.person)),
    );
  const nameOf = (p: Colleague) => tn(p.teacher) || p.name;
  /** With the name on the account, so that a wrong claim is easy to notice. */
  const full = (p: Colleague) =>
    p.teacher && nameOf(p) !== p.name ? `${nameOf(p)} (${p.name})` : nameOf(p);
  const change = ({ person, program, year }: Coordinator, on: boolean) =>
    confirm(academic, [{ person, program, year, on }]);
  const choose = (list: Colleague[]) => (
    <label>
      {t("Person")}
      <select name="person" required>
        {list.map((p) => (
          <option key={p.id} value={p.id}>
            {full(p)}
          </option>
        ))}
      </select>
    </label>
  );
  const submit =
    (work: (v: Record<string, string>) => void) =>
    (ev: React.FormEvent<HTMLFormElement>) => {
      ev.preventDefault();
      work(
        Object.fromEntries(new FormData(ev.currentTarget)) as Record<
          string,
          string
        >,
      );
    };
  const everything = people?.filter((p) => p.whole) || [],
    without = people?.filter((p) => !p.whole) || [];
  const drop = (label: string, act: () => void) => (
    <button type="button" className="drop" aria-label={label} onClick={act}>
      {icon("X")}
    </button>
  );
  return (
    <div className="keepers" onChange={(ev) => ev.stopPropagation()}>
      <article className="panel">
        <p className="lead">{t("Coordinators hint")}</p>
        <div className="switch" role="group" aria-label={t("Academic year")}>
          {[current, current + 1].map((x) => (
            <button
              type="button"
              key={x}
              aria-pressed={x === academic}
              className={x === academic ? "active" : ""}
              onClick={() => setAcademic(x)}
            >
              {yearName(x)}
            </button>
          ))}
        </div>
        {problem && <p role="alert">{t(problem)}</p>}
        {people && !people.length && <p>{t("No staff yet")}</p>}
        {suggested.length > 0 && (
          <div className="suggested">
            <p>
              {t("Suggested from")} {yearName(academic - 1)}
            </p>
            <button
              type="button"
              className="primary"
              onClick={() =>
                confirm(
                  academic,
                  suggested.map(({ person, program, year }) => ({
                    person,
                    program,
                    year,
                    on: true,
                  })),
                )
              }
            >
              {t("Confirm all of them")} ({suggested.length})
            </button>
          </div>
        )}
        <table>
          <thead>
            <tr>
              <th scope="col">{t("Year")}</th>
              {programs.map((p) => (
                <th scope="col" key={p}>
                  {p}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {studies.map((year) => (
              <tr key={year}>
                <th scope="row">{year}</th>
                {programs.map((program) => {
                  const mine = at(list, year, program),
                    maybe = at(suggested, year, program),
                    track = `${t("Year").toLowerCase()} ${year} ${program}`;
                  return (
                    <td key={program}>
                      {mine.map((x) => (
                        <span className="keeper" key={x.person}>
                          {tn(x.name)}
                          {drop(
                            `${t("Take the year back")}: ${tn(x.name)}, ${track}`,
                            () => change(x, false),
                          )}
                        </span>
                      ))}
                      {maybe.map((x) => (
                        <span className="keeper maybe" key={x.person}>
                          {tn(x.name)}
                          <button
                            type="button"
                            className="outline"
                            aria-label={`${t("Confirm")}: ${tn(x.name)}, ${track}`}
                            onClick={() => change(x, true)}
                          >
                            {t("Confirm")}
                          </button>
                        </span>
                      ))}
                      {!mine.length && !maybe.length && (
                        <small>{t("No coordinator")}</small>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </article>
      {people && people.length > 0 && (
        <article className="panel">
          <h2>{t("Add a coordinator")}</h2>
          <p>{t("Deputy hint")}</p>
          <form
            id="coordinator"
            className="form"
            onSubmit={submit((v) =>
              confirm(academic, [
                {
                  person: v.person,
                  program: v.program as "PL" | "EN",
                  year: +v.study,
                  on: true,
                },
              ]),
            )}
          >
            {choose(people)}
            <div className="pair">
              <label>
                {t("Year")}
                <select name="study">
                  {studies.map((y) => (
                    <option key={y}>{y}</option>
                  ))}
                </select>
              </label>
              <label>
                {t("Program")}
                <select name="program">
                  {programs.map((p) => (
                    <option key={p}>{p}</option>
                  ))}
                </select>
              </label>
            </div>
            <button className="primary">
              {t("Confirm for")} {yearName(academic)}
            </button>
          </form>
        </article>
      )}
      {admin && people && people.length > 0 && (
        <article className="panel">
          <h2>{t("Whole timetable")}</h2>
          <p>{t("Whole hint")}</p>
          {everything.map((p) => (
            <span className="keeper" key={p.id}>
              {full(p)}
              {drop(`${t("Take the right back")}: ${nameOf(p)}`, () =>
                give(p.id, false),
              )}
            </span>
          ))}
          {without.length > 0 && (
            <form
              id="whole"
              className="form"
              onSubmit={submit((v) => give(v.person, true))}
            >
              {choose(without)}
              <button className="outline">{t("Give the right")}</button>
            </form>
          )}
        </article>
      )}
    </div>
  );
}
