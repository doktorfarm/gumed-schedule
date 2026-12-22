import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
/** Checks the form it stands in when it opens and after every change. */
export function ConflictCheck({
  check,
}: {
  check: (form: HTMLFormElement) => ReactNode;
}) {
  const box = useRef<HTMLDivElement>(null),
    [result, show] = useState<ReactNode>(null);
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
    <div className="conflictCheck" tabIndex={result ? 0 : -1} ref={box}>
      <div role="status">{result}</div>
    </div>
  );
}
