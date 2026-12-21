import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import React from "react";
import { createRoot } from "react-dom/client";
import { languages, translate } from "./lang";
import { seed, iso } from "./demo";
import "./campus.css";
const glyphs = [
  "M3 5Q8 3 12 6Q16 3 21 5V20Q16 18 12 21Q8 18 3 20ZM12 6V21",
  "M8 3H16M10 3V10L4 20Q4 21 6 21H18Q20 21 20 20L14 10V3M8 14H16",
  "M3 4H21V17H14L8 21V17H3ZM7 9H17M7 12H13",
  "M3 12H7L10 4L14 20L17 12H21",
];
function Login() {
  const [lang, setLang] = React.useState(Number(localStorage.language ?? 1));
  const t = translate(lang);
  const today = iso(new Date());
  const agenda = React.useMemo(
    () => seed(today).events.filter((e) => e.date === today),
    [today],
  );
  const [paused, pause] = React.useState(localStorage.motion === "off");
  const [slide, selectSlide] = React.useState(0);
  const touch = React.useRef<number | null>(null);
  const track = React.useRef<HTMLDivElement>(null);
  const stepSlide = (direction: number) => {
    const next = (slide + direction + agenda.length) % agenda.length;
    const node = track.current!;
    const distance = node.offsetHeight - node.firstElementChild!.clientHeight;
    if (distance > 0)
      window.scrollBy({
        top:
          node.getBoundingClientRect().top +
          (distance * next) / (agenda.length - 1),
        behavior: "instant",
      });
    selectSlide(next);
  };
  React.useLayoutEffect(() => {
    gsap.registerPlugin(ScrollTrigger);
    const node = track.current!;
    const panel = node.querySelector<HTMLElement>(".frame")!;
    const media = gsap.matchMedia();
    if (!paused)
      media.add("(prefers-reduced-motion: no-preference)", () => {
        const path = document.querySelector<SVGPathElement>("#campusPath")!;
        const line = document.querySelector<SVGElement>(".journeyLine")!;
        const pass = document.querySelector<HTMLElement>(".journeyPass")!;
        const length = path.getTotalLength();
        const follow = ({ progress }: ScrollTrigger) => {
          const point = path.getPointAtLength(length * progress);
          pass.style.left = point.x / 10 + "%";
          pass.style.setProperty("--route-x", point.x / 25 + "%");
          pass.style.top = point.y / 16 + "%";
          pass.style.transform =
            "translate(-50%,-50%) rotate(" +
            9 * Math.sin((point.y * Math.PI) / 400) +
            "deg)";
          line.style.strokeDashoffset = String(1 - progress);
        };
        ScrollTrigger.create({
          trigger: ".journey",
          start: "top 50%",
          end: "bottom 50%",
          onUpdate: follow,
          onRefresh: follow,
        });
        gsap.to(".orbit", {
          scale: 1.16,
          opacity: 0,
          ease: "none",
          scrollTrigger: {
            trigger: ".intro",
            start: "top top",
            end: "center top",
            scrub: true,
          },
        });
        gsap
          .timeline({
            defaults: { ease: "none" },
            scrollTrigger: {
              trigger: node,
              start: "top bottom",
              end: "bottom top",
              scrub: true,
              invalidateOnRefresh: true,
            },
          })
          .fromTo(
            panel,
            { scale: 0.72, opacity: 0.35 },
            { scale: 1, opacity: 1, duration: 1 },
          )
          .to(panel, {
            scale: 1,
            duration: Math.max(0, node.offsetHeight / innerHeight - 1),
          })
          .to(panel, { scale: 0.72, opacity: 0.35, duration: 1 });
      });
    if (!paused)
      media.add(
        "(prefers-reduced-motion: no-preference) and (min-height: 560px)",
        () => {
          function sync(trigger: ScrollTrigger) {
            selectSlide(Math.round(trigger.progress * (agenda.length - 1)));
          }
          ScrollTrigger.create({
            trigger: node,
            start: "top top",
            end: () =>
              "+=" + (node.offsetHeight - node.firstElementChild!.clientHeight),
            onUpdate: sync,
            onRefresh: sync,
          });
        },
      );
    return () => media.revert();
  }, [paused, agenda.length, lang]);
  React.useLayoutEffect(() => {
    if (["#how", "#plan"].includes(location.hash))
      document
        .querySelector(location.hash)
        ?.scrollIntoView({ behavior: "instant" });
  }, []);
  React.useLayoutEffect(() => {
    const rail = track.current!.querySelector(".rail");
    const tween = gsap.to(rail, {
      xPercent: -100 * slide,
      duration:
        paused || matchMedia("(prefers-reduced-motion: reduce)").matches
          ? 0
          : 0.24,
      ease: "power2.out",
      overwrite: true,
    });
    return () => {
      tween.kill();
    };
  }, [slide, paused]);
  const motionLabel = t(paused ? "Play animation" : "Pause animation");
  React.useEffect(() => {
    if (!("IntersectionObserver" in window)) return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries)
          entry.target.classList.toggle("in-view", entry.isIntersecting);
      },
      { threshold: 0.18 },
    );
    document
      .querySelectorAll(".step")
      .forEach((step) => observer.observe(step));
    return () => observer.disconnect();
  }, []);
  React.useEffect(() => {
    document.documentElement.lang = languages[lang].toLowerCase();
    const media = matchMedia("(prefers-color-scheme:dark)");
    const sync = () =>
      document.body.classList.toggle(
        "dark",
        localStorage.theme === "Dark" ||
          ((localStorage.theme || "System") === "System" && media.matches),
      );
    sync();
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, [lang]);
  return (
    <main className="landing" data-paused={paused}>
      <div className="intro">
        <button
          className="motion"
          title={motionLabel}
          aria-label={motionLabel}
          onClick={() => {
            localStorage.motion = paused ? "on" : "off";
            pause(!paused);
          }}
        >
          <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path
              d={paused ? "M6 3L21 12L6 21Z" : "M5 4H10V20H5ZM14 4H19V20H14Z"}
            />
          </svg>
        </button>
        <div className="mast">
          <strong>
            <i>✚</i> GUMed Schedule
          </strong>

          <select
            aria-label={t("Language")}
            value={lang}
            onChange={(ev) => {
              setLang(+ev.target.value);
              localStorage.language = ev.target.value;
            }}
          >
            {languages.map((code, i) => (
              <option key={code} value={i}>
                {code}
              </option>
            ))}
          </select>
          <a className="glow" href="#demo">
            {t("Open demo")}
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
            >
              <path d="M5 19L19 5M6 5H19V18" />
            </svg>
          </a>
        </div>
        <div className="pitch">
          <div className="orbit" aria-hidden="true">
            {agenda.map((e, i) => (
              <div className="slot" key={e.id}>
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                >
                  <path d={glyphs[i]} />
                </svg>
                <div>
                  <b>{e.start}</b>
                  {t(e.type)}
                </div>
              </div>
            ))}
          </div>
          <h1>
            <span>{t("Your classes,")}</span>{" "}
            <span>{t("all in one place.")}</span>
          </h1>
          <a href="#plan" className="discover">
            {t("How it works")} ↓
          </a>
        </div>
      </div>
      <div id="plan" ref={track}>
        <section className="walkthrough">
          <div className="frame">
            <div className="between">
              <b>✚　GUMed Schedule</b>
              <small>Demo · Anna Kowalska</small>
            </div>
            <h2>
              {t("Daily agenda")} <small> · Demo</small>
            </h2>
            <div
              className="deck"
              role="group"
              aria-label={t("Daily agenda")}
              onKeyDown={(ev) => {
                if (ev.key === "ArrowLeft" || ev.key === "ArrowRight") {
                  ev.preventDefault();
                  stepSlide(ev.key === "ArrowLeft" ? -1 : 1);
                }
              }}
              onTouchStart={(ev) => {
                touch.current =
                  ev.touches.length === 1 ? ev.touches[0].clientX : null;
              }}
              onTouchCancel={() => {
                touch.current = null;
              }}
              onTouchEnd={(ev) => {
                if (touch.current === null) return;
                const dx = ev.changedTouches[0].clientX - touch.current;
                touch.current = null;
                if (Math.abs(dx) > 48) stepSlide(dx < 0 ? 1 : -1);
              }}
            >
              <div className="deckControls">
                <output aria-live="polite">
                  0{slide + 1} / 0{agenda.length}
                  <span className="deckName"> · {agenda[slide].name}</span>
                </output>
                <button
                  aria-label={t("Previous class")}
                  onClick={() => stepSlide(-1)}
                >
                  ←
                </button>
                <button
                  aria-label={t("Next class slide")}
                  onClick={() => stepSlide(1)}
                >
                  →
                </button>
              </div>
              <div className="rail">
                {agenda.map((e, i) => (
                  <article key={e.id} aria-hidden={i !== slide}>
                    <svg
                      width="36"
                      height="36"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.6"
                      strokeLinejoin="round"
                      strokeLinecap="round"
                      aria-hidden="true"
                    >
                      <path d={glyphs[i]} />
                    </svg>
                    <strong>
                      {e.start} – {e.end}
                    </strong>
                    <h3>{e.name}</h3>
                    {t(e.type)} · {e.place}
                    <p>
                      {e.teacher} · {e.group}
                    </p>
                  </article>
                ))}
              </div>
            </div>
          </div>
          <h2>
            {t(
              "Check your schedule, see room changes and find your next class.",
            )}
          </h2>
        </section>
      </div>
      <section id="how">
        <section className="journeyTitle">
          <small>01 — 04</small>
          <h2>{t("How it works")}</h2>
          <a href="#demo">
            {t("Select account")}
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
            >
              <path d="M5 19L19 5M6 5H19V18" />
            </svg>
          </a>
        </section>
        <div className="journey">
          <svg
            className="journeyRoute"
            viewBox="0 0 1000 1600"
            preserveAspectRatio="none"
            fill="none"
            aria-hidden="true"
          >
            <path
              id="campusPath"
              pathLength="1"
              d="M500 0 C500 80 640 60 640 200 C640 440 360 360 360 600 S640 760 640 1000 S360 1160 360 1400 C360 1540 500 1520 500 1600"
            />
            <use href="#campusPath" className="journeyLine" />
          </svg>
          <div className="journeyPass" aria-hidden="true">
            <b>✚ GUMed</b>
            <strong>{agenda[0].start}</strong>
            <span>{t(agenda[0].type)}</span>
            <i />
          </div>
          {[
            "Choose your role",
            "Check your day",
            "Recent changes",
            "Find the room",
          ].map((k, i) => (
            <div className="step" key={k}>
              <svg className="sketch" aria-hidden="true" viewBox="0 0 160 80">
                <path
                  pathLength="1"
                  d={
                    [
                      "M50 65V55Q50 40 72 40T94 55V65ZM72 34A13 13 0 1 1 72.1 34 M96 38H120V62H100 M104 48L109 53L121 39",
                      "M49 17H111V68H49ZM49 31H111M62 10V23M98 10V23M60 42H72M82 42H98M60 55H70M80 55H91",
                      "M56 52H104L98 44V32A18 18 0 0 0 62 32V44ZM74 60Q80 70 86 60",
                      "M43 55A5 5 0 1 1 43.1 55 M43 55H79Q95 55 95 65T110 73H118 M118 59Q99 36 99 26A19 19 0 1 1 137 26Q137 36 118 59ZM118 32A7 7 0 1 1 118.1 32",
                    ][i]
                  }
                />
              </svg>
              <small>0{i + 1} / 04</small>
              <h3>{t(k)}</h3>
              <p>
                {t(
                  [
                    "Choose a demo account to see your own view.",
                    "Open a class to see its time, group and latest changes.",
                    "Compare the old and new times before you leave.",
                    "Enter a destination in your profile to compare walking routes.",
                  ][i],
                )}
              </p>
            </div>
          ))}
        </div>
      </section>
      <div className="showcase" id="demo">
        <div className="aurora" aria-hidden="true" />
        <div className="campus-mark" aria-hidden="true" />
        <h2>{t("Select account")}</h2>
        <div className="frame">
          <div className="between">
            <b>✚　GUMed Schedule</b>
            <small>Demo　 /　 {t("Select account")}</small>
          </div>
          <div className="roles">
            {" "}
            {["Student", "Employee", "Administrator"].map((role, i) => (
              <button
                className="row"
                key={role}
                data-login={i}
                onClick={() => {
                  localStorage.language = String(lang);
                  sessionStorage.demo = String(i);
                  history.replaceState(
                    null,
                    "",
                    location.pathname + location.search,
                  );
                  location.reload();
                }}
              >
                <b className="avatar">{["AK", "MN", "EL"][i]}</b>
                {t(role)} · {["Anna Kowalska", "Marek Nowak", "Ewa Lis"][i]}
              </button>
            ))}
          </div>
        </div>
      </div>
    </main>
  );
}
if (
  !["#how", "#plan"].includes(location.hash) &&
  ["0", "1", "2"].includes(sessionStorage.demo)
)
  import("./main");
else createRoot(document.getElementById("app")!).render(<Login />);
