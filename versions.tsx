import React from "react";
import { dt } from "./demo";
import type { Job } from "./domain";
type Props = {
  open: (i: number) => void;
  jobs: Job[];
  admin: boolean;
  t: (s: string) => string;
  tn: (s: string) => string;
  locale: string;
  merge: (ids: number[]) => void;
};
export function Requests({ open, jobs, admin, t, tn, locale, merge }: Props) {
  const [chosen, setChosen] = React.useState<number[]>([]);
  return (
    <>
      {admin && jobs.filter((j) => j.status === "Draft").length > 1 && (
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
          {admin && j.status === "Draft" && (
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
              <small>
                {j.version
                  ? t("Version") +
                    " " +
                    j.version +
                    ", " +
                    new Date(j.published!).toLocaleString(locale)
                  : dt(j.items[0].after.date).toLocaleDateString(locale, {
                      dateStyle: "full",
                    })}
              </small>
            </span>
            <span
              className={
                "tag " +
                (j.status === "Rejected"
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
