import React from "react";
import { createRoot, type Root } from "react-dom/client";
import type { Lesson } from "./domain";
type Item = { after: Lesson; before: Lesson | null; reason: string };
type Job = {
  items: Item[];
  status: string;
  version?: number;
  published?: number;
  author?: number;
};
type Props = {
  jobs: Job[];
  admin: boolean;
  t: (s: string) => string;
  locale: string;
  merge: (ids: number[]) => void;
};
function Requests({ jobs, admin, t, locale, merge }: Props) {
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
      {!jobs.length && <p>{t("No results")}</p>}
      {jobs.map((j, i) => (
        <div className="row" key={i}>
          {admin && j.status === "Draft" && (
            <input
              type="checkbox"
              aria-label={t("Select") + " " + j.items[0].after.name}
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
          <button data-a={"job:" + i} className="between request">
            <span>
              {j.items[0].after.name} · {j.items.length}
              <small>
                {j.version
                  ? t("Version") +
                    " " +
                    j.version +
                    " · " +
                    new Date(j.published!).toLocaleString(locale)
                  : j.items[0].after.date}
              </small>
            </span>
            <span
              className={
                "tag " +
                (j.status === "Rejected"
                  ? "c5"
                  : j.status === "Approved"
                    ? "c2"
                    : "c0")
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
let root: Root | undefined;
export function clearRequests() {
  root?.unmount();
  root = undefined;
}
export function showRequests(node: HTMLElement, props: Props) {
  root = createRoot(node);
  root.render(<Requests {...props} />);
}
