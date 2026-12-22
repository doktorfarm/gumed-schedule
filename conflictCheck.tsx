import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
type Result = { note: ReactNode; short: string; action: string };
/**
 * Checks the form it stands in when it opens and after every change. The button
 * says what sending will do, so it depends on the result. The explanation is a
 * part of the form, above the children; only one line stays with the button, so
 * a phone with an open keyboard still shows the fields.
 */
export function ConflictCheck({
  check,
  children,
}: {
  check: (form: HTMLFormElement) => Result;
  children?: ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null),
    [{ note, short, action }, show] = useState<Result>({
      note: null,
      short: "",
      action: "",
    });
  useLayoutEffect(() => {
    const form = box.current!.closest("form")!;
    const update = () => show(check(form));
    // Choosing a group also sets the year and programme, so wait for that.
    const later = () => queueMicrotask(update);
    update();
    form.addEventListener("input", later);
    form.addEventListener("change", later);
    return () => {
      form.removeEventListener("input", later);
      form.removeEventListener("change", later);
    };
  }, []);
  return (
    <>
      <div className="conflictCheck full" tabIndex={-1} ref={box}>
        <div role="status">{note}</div>
      </div>
      {children}
      <div className="send">
        {short && (
          <button
            type="button"
            className="verdict"
            onClick={() => {
              box.current!.scrollIntoView({ block: "center" });
              box.current!.focus({ preventScroll: true });
            }}
          >
            {short}
          </button>
        )}
        <button className="primary">{action}</button>
      </div>
    </>
  );
}
