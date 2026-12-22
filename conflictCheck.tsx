import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
/**
 * Checks the form it stands in when it opens and after every change. The button
 * says what sending will do, so it depends on the result.
 */
export function ConflictCheck({
  check,
}: {
  check: (form: HTMLFormElement) => { note: ReactNode; action: string };
}) {
  const box = useRef<HTMLDivElement>(null),
    [{ note, action }, show] = useState<{ note: ReactNode; action: string }>({
      note: null,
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
  // It can scroll on its own, so the keyboard must be able to reach it.
  return (
    <div className="send">
      <div className="conflictCheck" tabIndex={note ? 0 : -1} ref={box}>
        <div role="status">{note}</div>
      </div>
      <button className="primary">{action}</button>
    </div>
  );
}
