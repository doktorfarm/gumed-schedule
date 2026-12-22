import { useEffect, useRef, useState } from "react";

/** Something held with the mouse. `hold`: minutes from its start to the hand. */
export type Drag<T> = T & {
  x: number;
  y: number;
  hold: number;
  moving: boolean;
};
/** Dragging with a mouse or a pen. A finger scrolls the page instead. */
export function useDrag<T extends object>(drop: (d: Drag<T>) => void) {
  const [drag, setDrag] = useState<Drag<T> | null>(null);
  const latest = useRef({ drag, drop }),
    dropped = useRef(false);
  latest.current = { drag, drop };
  useEffect(() => {
    if (!drag) return;
    const move = (ev: PointerEvent) =>
      setDrag(
        (d) =>
          d && {
            ...d,
            x: ev.clientX,
            y: ev.clientY,
            moving:
              d.moving || Math.hypot(ev.clientX - d.x, ev.clientY - d.y) > 3,
          },
      );
    const up = (ev: PointerEvent) => {
      const { drag: d, drop } = latest.current;
      setDrag(null);
      if (!d?.moving) return;
      dropped.current = true;
      setTimeout(() => (dropped.current = false));
      drop({ ...d, x: ev.clientX, y: ev.clientY });
    };
    const stop = () => setDrag(null);
    const key = (ev: KeyboardEvent) => {
      if (ev.key !== "Escape") return;
      stop();
      // Letting go afterwards must not count as a click on the class.
      dropped.current = true;
      addEventListener(
        "pointerup",
        () => setTimeout(() => (dropped.current = false)),
        { once: true },
      );
    };
    // Near the edge of the window the page scrolls along.
    const edge = setInterval(() => {
      const d = latest.current.drag;
      if (!d?.moving) return;
      const by = d.y < 50 ? -12 : d.y > innerHeight - 50 ? 12 : 0,
        was = scrollY;
      if (by) scrollBy({ top: by, behavior: "instant" });
      if (scrollY !== was) setDrag((d) => d && { ...d });
    }, 16);
    addEventListener("pointermove", move);
    addEventListener("pointerup", up);
    addEventListener("pointercancel", stop);
    addEventListener("keydown", key);
    return () => {
      clearInterval(edge);
      removeEventListener("pointermove", move);
      removeEventListener("pointerup", up);
      removeEventListener("pointercancel", stop);
      removeEventListener("keydown", key);
    };
  }, [!drag]);
  const grab = (ev: React.PointerEvent, held: T, hold: number) => {
    if (ev.button || ev.pointerType === "touch") return;
    setDrag({ ...held, x: ev.clientX, y: ev.clientY, hold, moving: false });
  };
  return { drag, grab, dropped };
}

/** Says next to the hand where the class would land and if that is possible. */
export const Bubble = ({
  x,
  top,
  bad,
  title,
  text,
}: {
  x: number;
  top: number;
  bad: boolean;
  title: string;
  text: string;
}) => (
  <div
    className={"bubble" + (bad ? " bad" : "")}
    style={{
      left: Math.min(x + 16, innerWidth - 300),
      top: Math.min(top, innerHeight - 90),
    }}
  >
    <strong>{title}</strong>
    <span>{text}</span>
  </div>
);
