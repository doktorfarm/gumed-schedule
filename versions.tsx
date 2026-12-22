import React, { type ReactNode } from "react";
import type { Job } from "./domain";
/** Where a change is now and what this person can do about it. */
export type Stage = {
  label: string;
  tone: "green" | "amber" | "";
  next?: string;
  /** The one step that moves it on: the action and the text of its button. */
  step?: [string, string];
};
type Props = {
  open: (i: number) => void;
  act: (action: string) => void;
  jobs: Job[];
  admin: boolean;
  t: (s: string) => string;
  tn: (s: string) => string;
  when: (at: number) => string;
  merge: (ids: number[]) => void;
  stage: (j: Job) => Stage;
  difference: (j: Job) => ReactNode;
};
export function Requests({
  open,
  act,
  jobs,
  admin,
  t,
  tn,
  when,
  merge,
  stage,
  difference,
}: Props) {
  const [chosen, setChosen] = React.useState<number[]>([]);
  // One draft has nothing to be merged with, so there is nothing to tick.
  const mergeable =
    admin && jobs.filter((j) => j.status === "Draft").length > 1;
  const row = (j: Job, i: number) => {
    const { label, tone, next, step } = stage(j);
    return (
      <div className="row" key={i}>
        {mergeable && j.status === "Draft" && (
          <input
            type="checkbox"
            aria-label={t("Select") + " " + tn(j.items[0].after.name)}
            checked={chosen.includes(i)}
            onChange={(ev) =>
              setChosen(
                ev.target.checked
                  ? [...chosen, i]
                  : chosen.filter((n) => n !== i),
              )
            }
          />
        )}
        <div className="oneChange">
          <button
            data-a={"job:" + i}
            className="request"
            onClick={() => open(i)}
          >
            <span className={"tag " + tone}>{t(label)}</span>
            <strong>
              {tn(j.items[0].after.name)}
              {j.items.length > 1 ? " +" + (j.items.length - 1) : ""}
            </strong>
            {difference(j)}
            {j.version && (
              <small>
                {t("Version")} {j.version}, {when(j.published!)}
              </small>
            )}
          </button>
          {next && (
            <div className="nextStep">
              <p>{t(next)}</p>
              {step && (
                <button
                  className="primary"
                  data-a={"next:" + step[0]}
                  onClick={() => act(step[0])}
                >
                  {t(step[1])}
                </button>
              )}
            </div>
          )}
        </div>
      </div>
    );
  };
  const all = jobs.map((j, i) => [j, i] as const),
    isOpen = (j: Job) => ["Draft", "Pending"].includes(j.status),
    todo = all.filter(([j]) => isOpen(j)),
    past = all.filter(([j]) => !isOpen(j));
  return (
    <>
      {mergeable && (
        <button
          className="outline"
          disabled={chosen.length < 2}
          onClick={() => merge(chosen)}
        >
          {t("Merge drafts")} ({chosen.length})
        </button>
      )}
      {!jobs.length && <p className="empty">{t("No requests yet")}</p>}
      {todo.length > 0 && (
        <section>
          <h2>{t("To do")}</h2>
          {todo.map(([j, i]) => row(j, i))}
        </section>
      )}
      {past.length > 0 && (
        <section>
          <h2>{t("Settled changes")}</h2>
          {past.map(([j, i]) => row(j, i))}
        </section>
      )}
    </>
  );
}
