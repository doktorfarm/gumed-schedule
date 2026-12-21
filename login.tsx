import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import React from "react";
import { createRoot } from "react-dom/client";
import { languages, translate } from "./lang";
import { seed, rooms, places, add, monday, dt, range, types } from "./demo";
import "./campus.css";
import "./welcome.css";
const glyphs = [
  "M3 5Q8 3 12 6Q16 3 21 5V20Q16 18 12 21Q8 18 3 20ZM12 6V21",
  "M8 3H16M10 3V10L4 20Q4 21 6 21H18Q20 21 20 20L14 10V3M8 14H16",
  "M3 4H21V17H14L8 21V17H3ZM7 9H17M7 12H13",
  "M3 12H7L10 4L14 20L17 12H21",
];
function SchedulePreview({ lang, today }: { lang: number; today: string }) {
  const t = translate(lang);
  const locale = languages[lang].toLowerCase();
  const [date, pick] = React.useState(today);
  const [open, expand] = React.useState<number | null>(null);
  const data = React.useMemo(() => seed(today), [today]);
  const lessons = data.events.filter((e) => e.date === date);
  const format = (d: string, opts: Intl.DateTimeFormatOptions) =>
    dt(d).toLocaleDateString(locale, opts);
  return (
    <section className="livePlan" aria-label={t("Daily agenda")}>
      <div className="orbit">
        <div className="calendarHead">
          <strong aria-live="polite">
            {format(date, { weekday: "long", day: "numeric", month: "long" })}
          </strong>
          <span>Demo</span>
        </div>
        <div className="days">
          {range(7).map((i) => {
            const d = add(monday(today), i);
            return (
              <button
                key={d}
                aria-label={format(d, { dateStyle: "full" })}
                aria-pressed={d === date}
                onClick={() => {
                  pick(d);
                  expand(null);
                }}
              >
                {format(d, { weekday: "short" })}
                <b>{dt(d).getDate()}</b>
              </button>
            );
          })}
        </div>
        <div className="lessonList" key={date}>
          {!lessons.length && (
            <div className="dayOff">
              <b>{t("No classes today")}</b>
              <button className="outline" onClick={() => pick(today)}>
                {t("Today")}
              </button>
            </div>
          )}
          {lessons.map((e) => {
            const k = types.indexOf(e.type);
            return (
              <button
                key={e.id}
                aria-expanded={open === e.id}
                onClick={() => expand(e.id === open ? null : e.id)}
              >
                <span className="lessonTime">
                  {e.start}
                  <small>{e.end}</small>
                </span>
                <b className={"tile c" + k}>
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <path d={glyphs[k % 4]} />
                  </svg>
                </b>
                <span>
                  <strong>{e.name}</strong>
                  <small>
                    {t(e.type)} · {e.place}
                  </small>
                  {open === e.id && (
                    <small>
                      {e.teacher} · {e.group} · {t("Room")}{" "}
                      {rooms[places.indexOf(e.place)]}
                    </small>
                  )}
                </span>
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                >
                  <path d="M6 9L12 15L18 9" />
                </svg>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}
function Login() {
  const [theme, setTheme] = React.useState(localStorage.theme || "System");
  const [lang, setLang] = React.useState(Number(localStorage.language ?? 1));
  const t = translate(lang);
  const today = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Europe/Warsaw",
  }).format(new Date());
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
          scale: 0.94,
          opacity: 0,
          ease: "none",
          scrollTrigger: {
            trigger: ".intro",
            start: "top top",
            end: "bottom top",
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
    if (["#how", "#plan", "#demo", "#start"].includes(location.hash))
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
  }, [lang, theme]);
  return (
    <main className="landing" data-paused={paused}>
      <div className="intro" id="start">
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
            <i>
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                aria-hidden="true"
              >
                <rect x="3" y="5" width="18" height="16" rx="3" />
                <path d="M3 10H21M8 3V7M16 3V7M9 15H15M12 12V18" />
              </svg>
            </i>{" "}
            GUMed Schedule
          </strong>

          <a className="jump" href="#plan">
            {t("Daily agenda")}
          </a>
          <a className="jump" href="#how">
            {t("How it works")}
          </a>
          <button
            className="themePick"
            title={t("Appearance") + " · " + t(theme)}
            aria-label={t("Appearance") + " · " + t(theme)}
            onClick={() => {
              const next =
                theme === "System"
                  ? "Dark"
                  : theme === "Dark"
                    ? "Light"
                    : "System";
              localStorage.theme = next;
              setTheme(next);
            }}
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              aria-hidden="true"
            >
              <path
                d={
                  theme === "System"
                    ? "M3 4H21V17H3ZM12 17V21M7 21H17"
                    : theme === "Dark"
                      ? "M20 15A9 9 0 0 1 9 4A9 9 0 1 0 20 15Z"
                      : "M17 12A5 5 0 1 0 7 12A5 5 0 1 0 17 12M12 1V4M12 20V23M1 12H4M20 12H23M4 4L6 6M18 18L20 20M4 20L6 18M18 6L20 4"
                }
              />
            </svg>
          </button>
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
        <div className="welcome">
          <div className="pitch">
            <div className="signature">
              <svg
                viewBox="0 0 38 24"
                fill="none"
                stroke="currentColor"
                aria-hidden="true"
              >
                <path d="M1 13H10L14 3L20 22L25 8L28 13H37" />
              </svg>
              Gdański Uniwersytet Medyczny
            </div>
            <h1>
              <span>{t("Your classes,")}</span>{" "}
              <span>{t("all in one place.")}</span>
            </h1>
            <p>
              {t(
                "Check your schedule, see room changes and find your next class.",
              )}
            </p>
            <div className="actions">
              <a href="#demo" className="glow">
                {t("Open demo")} <span aria-hidden="true">→</span>
              </a>
              <a href="#plan">{t("Daily agenda")} ↓</a>
            </div>
          </div>
          <SchedulePreview lang={lang} today={today} />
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
                      {e.teacher} · {e.group} · {t("Room")}{" "}
                      {rooms[places.indexOf(e.place)]}
                    </p>
                  </article>
                ))}
              </div>
            </div>
          </div>
          <h2>{t("Day by day, class by class.")}</h2>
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
        <div className="demoLabel">GUMed Schedule · Demo</div>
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
                <span>
                  {t(role)}
                  <small>
                    {["Anna Kowalska", "Marek Nowak", "Ewa Lis"][i]}
                  </small>
                </span>
                <span aria-hidden="true">→</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </main>
  );
}
if (
  !["#how", "#plan", "#demo", "#start"].includes(location.hash) &&
  ["0", "1", "2"].includes(sessionStorage.demo)
)
  import("./main");
else createRoot(document.getElementById("app")!).render(<Login />);
