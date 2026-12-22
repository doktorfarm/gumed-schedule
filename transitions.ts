import { gsap } from "gsap";

/* One idea for every move: what comes next rises from below over what was
   there, the way the scenes of the landing page do. Going back runs the other
   way. Nothing moves when the visitor paused animations or asked for less. */
export const lively = () =>
  localStorage.motion !== "off" &&
  matchMedia("(prefers-reduced-motion: no-preference)").matches;

function sheet(color: string, label: string) {
  const el = document.createElement("div");
  el.className = "curtain";
  el.setAttribute("aria-hidden", "true");
  el.style.background = color;
  el.innerHTML = '<svg viewBox="0 0 24 24"><path d="M12 4V20M4 12H20"/></svg>';
  const text = document.createElement("b");
  text.textContent = label;
  el.append(text);
  document.body.append(el);
  return el;
}

let busy = false;
/** Covers the screen, swaps what is under the sheet, then clears it. */
export async function travel(
  color: string,
  label: string,
  swap: () => unknown,
  back = false,
) {
  if (busy) return;
  if (!lively()) return void (await swap());
  busy = true;
  const el = sheet(color, label);
  const from = back ? -100 : 100;
  try {
    await gsap
      .timeline()
      .fromTo(
        el,
        { yPercent: from },
        { yPercent: 0, duration: 0.5, ease: "power3.inOut" },
      )
      .from(
        el.children,
        { y: from * 0.8, duration: 0.45, stagger: 0.05, ease: "power3.out" },
        0.2,
      )
      .from(
        el.firstChild,
        { rotation: back ? 180 : -180, duration: 0.6, ease: "power2.out" },
        0.2,
      );
    await swap();
    uncover(el, back);
  } catch (error) {
    el.remove();
    throw error;
  } finally {
    busy = false;
  }
}
function uncover(el: HTMLElement, back: boolean) {
  gsap.to(el, {
    yPercent: back ? 100 : -100,
    duration: 0.55,
    ease: "power3.inOut",
    onComplete: () => el.remove(),
  });
}

/** Leaving the app reloads the page, so the sheet continues after it. */
export function leave(color: string, label: string) {
  void travel(
    color,
    label,
    () => {
      if (lively()) sessionStorage.leaving = label;
      // The other page starts at its top, not where this one was scrolled.
      history.scrollRestoration = "manual";
      location.reload();
      // The sheet stays until the browser replaces the page.
      return new Promise(() => {});
    },
    true,
  );
}
export function continueLeaving(color: string) {
  const label = sessionStorage.leaving;
  sessionStorage.removeItem("leaving");
  document.body.style.background = "";
  // The browser moves a reloaded page until it has loaded; later it may again.
  if (history.scrollRestoration === "manual")
    addEventListener("load", () =>
      setTimeout(() => (history.scrollRestoration = "auto")),
    );
  if (label && lively()) uncover(sheet(color, label), true);
}

/** The parts of a new app screen settle one after another. */
export function arrive(direction: number, delay = 0) {
  if (!lively()) return;
  const main = document.querySelector("main");
  if (!main) return;
  const parts = [...main.children].flatMap((el) => {
    const inner = [...el.children];
    return el.className !== "heading" && inner.length > 1 && inner.length < 7
      ? inner
      : [el];
  });
  gsap.from(parts, {
    y: 36 * direction,
    opacity: 0,
    duration: 0.38,
    delay,
    stagger: 0.045,
    ease: "power3.out",
    clearProps: "transform,translate,rotate,scale,opacity",
  });
}

/** Another day, week or view: later comes from below, earlier from above. */
export function turn(direction: number) {
  if (!lively()) return;
  const parts = document.querySelectorAll(
    "main :is(.timetable, .month, .dayGroup, .panel > .empty)",
  );
  if (!parts.length) return;
  gsap.fromTo(
    parts,
    { y: 28 * direction, opacity: 0 },
    {
      y: 0,
      opacity: 1,
      duration: 0.28,
      stagger: { amount: 0.08 },
      ease: "power3.out",
      overwrite: true,
      clearProps: "transform,translate,rotate,scale,opacity",
    },
  );
}

/** A new answer comes up under the question. */
export function rise(el: Element | null | undefined) {
  if (!el || !lively()) return;
  gsap.from(el, {
    y: 24,
    opacity: 0,
    duration: 0.3,
    ease: "power3.out",
    clearProps: "transform,translate,rotate,scale,opacity",
  });
}

const marked = () =>
  document.querySelector<HTMLElement>(".side nav [aria-current]");
/** Remembers the marked menu item; the mark then slides to the new one. */
export function menuMark() {
  const old = marked()?.getBoundingClientRect();
  const index = [...document.querySelectorAll(".side nav button")].indexOf(
    marked()!,
  );
  return () => {
    const button = marked();
    const next = [...document.querySelectorAll(".side nav button")].indexOf(
      button!,
    );
    const direction = next < index ? -1 : 1;
    if (!lively() || !button || !old?.width) return direction;
    const now = button.getBoundingClientRect();
    if (!now.width || button.querySelector(".mark")) return direction;
    const mark = document.createElement("i");
    mark.className = "mark";
    button.append(mark);
    gsap.from(mark, {
      x: old.left - now.left,
      y: old.top - now.top,
      width: old.width,
      height: old.height,
      duration: 0.38,
      ease: "power3.out",
      onComplete: () => mark.remove(),
    });
    gsap.from(button, {
      color: getComputedStyle(document.body).color,
      duration: 0.2,
      clearProps: "color",
    });
    return direction;
  };
}

/** The first screen of the landing page builds up once. */
export function opening() {
  return gsap
    .timeline({ defaults: { ease: "power3.out", duration: 0.8 } })
    .from(".intro", { "--campus": "45%", duration: 1.3 }, 0)
    .from(".mast", { y: -70, duration: 0.6, clearProps: "transform" }, 0.1)
    .from(
      ".pitch h1 span",
      {
        yPercent: 105,
        clipPath: "inset(0% 0% 105% 0%)",
        stagger: 0.12,
        clearProps: "transform,clipPath",
      },
      0.1,
    )
    .from(
      ".pitch :is(.signature, p, .actions)",
      { y: 24, opacity: 0, stagger: 0.08, clearProps: "transform,opacity" },
      0.35,
    )
    .from(".livePlan", { y: 160, opacity: 0, clearProps: "all" }, 0.25)
    .from(
      ".lessonList button",
      { y: 30, opacity: 0, stagger: 0.08, clearProps: "all" },
      0.55,
    );
}
