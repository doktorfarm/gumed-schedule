import React, { type ReactNode } from "react";
import type { Job } from "./domain";
type Props = {
  open: (i: number) => void;
  jobs: Job[];
  admin: boolean;
  t: (s: string) => string;
  tn: (s: string) => string;
  locale: string;
  merge: (ids: number[]) => void;
  difference: (j: Job) => ReactNode;
};
export function Requests({
  open,
  jobs,
  admin,
  t,
  tn,
  locale,
  merge,
  difference,
}: Props) {
  const [chosen, setChosen] = React.useState<number[]>([]);
  // One draft has nothing to be merged with, so there is nothing to tick.
  const mergeable =
    admin && jobs.filter((j) => j.status === "Draft").length > 1;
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
      {jobs.map((j, i) => (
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
          <button
            data-a={"job:" + i}
            className="between request"
            onClick={() => open(i)}
          >
            <span>
              <strong>
                {tn(j.items[0].after.name)}
                {j.items.length > 1 ? " +" + (j.items.length - 1) : ""}
              </strong>
              {difference(j)}
              {j.version && (
                <small>
                  {t("Version")} {j.version},{" "}
                  {new Date(j.published!).toLocaleString(locale)}
                </small>
              )}
            </span>
            <span
              className={
                "tag " +
                (["Rejected", "Withdrawn", "Undone"].includes(j.status)
                  ? "red"
                  : j.status === "Approved"
                    ? "green"
                    : "amber")
              }
            >
              {t(j.status)}
            </span>
          </button>
        </div>
      ))}
    </>
  );
}
