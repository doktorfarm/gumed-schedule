import { gsap } from "gsap";
import React from "react";

// Every colour keeps white text readable (at least 4.5:1). A blend of two of
// them is never lighter than the lighter one, so the moving gradient is safe.
export const flows = {
  start: ["#2b45e6", "#0a62d0", "#007590", "#1426a8", "#6a2be0"],
  scenes: [
    ["#2b45e6", "#0a62d0", "#1426a8", "#6a2be0", "#007590"],
    ["#8527c9", "#4a2bd6", "#b01e8e", "#5b1a9e", "#a3219f"],
    ["#00786a", "#00697f", "#0b5546", "#1b7436", "#005a78"],
    ["#c0400a", "#a3222f", "#a84c00", "#8c2408", "#b5311c"],
    ["#0f1a3a", "#1d2f7a", "#3a1f6e", "#0b4558", "#152352"],
  ],
};

/** Draws while the canvas is on the screen, at most `rate` times a second. */
function whileVisible(
  canvas: HTMLCanvasElement,
  draw: () => void,
  rate: number,
) {
  // Scenes stay stuck under the ones that rose over them, still "visible".
  const cover = canvas.closest(".scene")?.nextElementSibling;
  let last = 0;
  const tick = (time: number) => {
    // Half a frame of tolerance keeps the rhythm even on any screen.
    if (time - last < 1 / rate - 0.004) return;
    last = time;
    if (cover?.matches(".scene") && cover.getBoundingClientRect().top <= 0)
      return;
    draw();
  };
  const observer = new IntersectionObserver(([entry]) => {
    gsap.ticker.remove(tick);
    if (entry.isIntersecting) gsap.ticker.add(tick);
  });
  observer.observe(canvas);
  return () => {
    observer.disconnect();
    gsap.ticker.remove(tick);
  };
}

/** A slow gradient: GSAP moves soft spots of colour, one follows the pointer. */
export function Flow({
  colors,
  moving,
}: {
  colors: string[];
  moving: boolean;
}) {
  const ref = React.useRef<HTMLCanvasElement>(null);
  const key = colors.join();
  React.useLayoutEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext("2d")!;
    const [base, ...spots] = key.split(",");
    // The picture is tiny and stretched by CSS, which costs almost nothing.
    const { width, height } = canvas;
    const places = [
      { x: 0.12, y: 0.1, r: 0.62 },
      { x: 0.92, y: 0.2, r: 0.6 },
      { x: 0.25, y: 1, r: 0.6 },
      { x: 0.85, y: 0.95, r: 0.5 },
    ];
    const draw = () => {
      ctx.globalAlpha = 1;
      ctx.fillStyle = base;
      ctx.fillRect(0, 0, width, height);
      places.forEach(({ x, y, r }, i) => {
        const spot = ctx.createRadialGradient(
          x * width,
          y * height,
          0,
          x * width,
          y * height,
          r * width,
        );
        spot.addColorStop(0, spots[i]);
        spot.addColorStop(0.35, spots[i] + "b8");
        spot.addColorStop(1, spots[i] + "00");
        ctx.fillStyle = spot;
        ctx.fillRect(0, 0, width, height);
      });
    };
    draw();
    if (!moving) return;
    const context = gsap.context(() => {
      const far = [
        { x: 0.6, y: 0.55, r: 0.5 },
        { x: 0.4, y: 0.8, r: 0.75 },
        { x: 0.75, y: 0.35, r: 0.5 },
      ];
      far.forEach((to, i) =>
        gsap.to(places[i], {
          ...to,
          duration: [9, 11, 13][i],
          ease: "sine.inOut",
          repeat: -1,
          yoyo: true,
        }),
      );
    });
    const toX = gsap.quickTo(places[3], "x", { duration: 1.4, ease: "power3" });
    const toY = gsap.quickTo(places[3], "y", { duration: 1.4, ease: "power3" });
    const follow = (ev: PointerEvent) => {
      const box = canvas.getBoundingClientRect();
      toX((ev.clientX - box.left) / box.width);
      toY((ev.clientY - box.top) / box.height);
    };
    addEventListener("pointermove", follow, { passive: true });
    // The colours need about ten seconds to move, so 30 pictures are enough.
    const stop = whileVisible(canvas, draw, 30);
    return () => {
      stop();
      removeEventListener("pointermove", follow);
      gsap.killTweensOf(places);
      context.revert();
    };
  }, [key, moving]);
  return (
    <canvas
      className="flow"
      width="160"
      height="100"
      ref={ref}
      aria-hidden="true"
    />
  );
}

/** A field of medical crosses. A pulse turns them, and so does the pointer. */
export function Crosses({ moving }: { moving: boolean }) {
  const ref = React.useRef<HTMLCanvasElement>(null);
  React.useLayoutEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext("2d")!;
    const gap = 46,
      band = 130;
    let width = 0,
      height = 0;
    let quiet: DOMRect[] = [];
    let origin = { left: 0, top: 0 };
    const pointer = { x: -999, y: -999, on: 0 };
    const pulses = new Set<{ x: number; y: number; r: number; on: number }>();
    const draw = () => {
      ctx.clearRect(0, 0, width, height);
      ctx.strokeStyle = "#fff";
      ctx.lineWidth = 1.6;
      ctx.lineCap = "round";
      for (let y = gap / 2; y < height; y += gap)
        for (let x = gap / 2; x < width; x += gap) {
          const near = Math.hypot(x - pointer.x, y - pointer.y);
          let force = Math.max(0, 1 - near / 190) * pointer.on;
          let turn = force;
          for (const p of pulses) {
            const behind = p.r - Math.hypot(x - p.x, y - p.y);
            const wave = Math.max(0, 1 - Math.abs(behind) / band) * p.on;
            force = Math.max(force, wave);
            turn += Math.min(1, Math.max(0, (behind + band) / (2 * band)));
          }
          // Behind the texts the crosses stay faint.
          const calm = quiet.some(
            (q) =>
              x > q.left - origin.left - 14 &&
              x < q.right - origin.left + 14 &&
              y > q.top - origin.top - 14 &&
              y < q.bottom - origin.top + 14,
          );
          const size = 3 + force * 6;
          const angle = (turn * Math.PI) / 2;
          const dx = Math.cos(angle) * size,
            dy = Math.sin(angle) * size;
          ctx.globalAlpha = calm ? 0.07 : 0.2 + force * 0.6;
          ctx.beginPath();
          ctx.moveTo(x - dx, y - dy);
          ctx.lineTo(x + dx, y + dy);
          ctx.moveTo(x + dy, y - dx);
          ctx.lineTo(x - dy, y + dx);
          ctx.stroke();
        }
    };
    const measure = () => {
      const ratio = Math.min(2, devicePixelRatio);
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      canvas.width = width * ratio;
      canvas.height = height * ratio;
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      origin = canvas.getBoundingClientRect();
      quiet = [
        ...canvas.parentElement!.querySelectorAll(
          ".mast, .signature, h1, .pitch p, .actions",
        ),
      ].map((el) => el.getBoundingClientRect());
      draw();
    };
    const sized = new ResizeObserver(measure);
    sized.observe(canvas);
    measure();
    if (!moving) return () => sized.disconnect();
    const pulse = (x: number, y: number) => {
      const p = { x, y, r: -band, on: 1 };
      pulses.add(p);
      gsap.to(p, {
        r: Math.hypot(width, height),
        duration: 4,
        ease: "sine.out",
        onComplete: () => pulses.delete(p),
      });
      gsap.to(p, { on: 0, duration: 1.4, delay: 2.6 });
    };
    const context = gsap.context(() => {});
    // The heartbeat starts at the plan or the sign-in card and spreads over the campus.
    const beat = () => {
      const plan = canvas.parentElement!.querySelector(".orbit, .entryCard")!;
      const box = plan.getBoundingClientRect(),
        own = canvas.getBoundingClientRect();
      if (own.bottom > 0 && !document.hidden)
        context.add(() =>
          pulse(box.left - own.left + box.width / 2, box.top - own.top),
        );
    };
    const timer = gsap.timeline({ repeat: -1, repeatDelay: 5 });
    timer.call(beat, [], 0.6);
    const toX = gsap.quickTo(pointer, "x", { duration: 0.5, ease: "power3" });
    const toY = gsap.quickTo(pointer, "y", { duration: 0.5, ease: "power3" });
    const local = (ev: PointerEvent) => {
      const own = canvas.getBoundingClientRect();
      return [ev.clientX - own.left, ev.clientY - own.top] as const;
    };
    const move = (ev: PointerEvent) => {
      if (ev.pointerType !== "mouse") return;
      const [x, y] = local(ev);
      if (!pointer.on) {
        toX(x, x);
        toY(y, y);
      } else {
        toX(x);
        toY(y);
      }
      gsap.to(pointer, { on: 1, duration: 0.4, overwrite: "auto" });
    };
    const leave = () =>
      gsap.to(pointer, { on: 0, duration: 0.6, overwrite: "auto" });
    const press = (ev: PointerEvent) => context.add(() => pulse(...local(ev)));
    const area = canvas.parentElement!;
    area.addEventListener("pointermove", move);
    area.addEventListener("pointerleave", leave);
    area.addEventListener("pointerdown", press);
    // Between two pulses nothing moves and nothing is drawn.
    let shown = "";
    const changed = () => {
      const { x, y, on } = pointer;
      const now = pulses.size ? "" : on ? [x, y, on].join() : "still";
      if (now && now === shown) return;
      shown = now;
      draw();
    };
    const touch = matchMedia("(pointer: coarse)").matches;
    const stop = whileVisible(canvas, changed, touch ? 30 : 60);
    return () => {
      stop();
      sized.disconnect();
      timer.kill();
      gsap.killTweensOf(pointer);
      context.revert();
      area.removeEventListener("pointermove", move);
      area.removeEventListener("pointerleave", leave);
      area.removeEventListener("pointerdown", press);
    };
  }, [moving]);
  return <canvas className="crosses" ref={ref} aria-hidden="true" />;
}
