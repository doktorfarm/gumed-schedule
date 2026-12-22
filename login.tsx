import { initialLanguage, LanguageSwitch } from "./LanguageSwitch";
import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import React from "react";
import { createRoot, type Root } from "react-dom/client";
import { languages, localeOf, translate, translateName } from "./lang";
import { seed, rooms, places, names, add, monday, dt, range } from "./demo";
import { Plate } from "./timetable";
import type { CampusData } from "./domain";
import "./fonts";
import { Crosses, Flow, flows } from "./background";
import {
  arrive,
  continueLeaving,
  lively,
  opening,
  travel,
} from "./transitions";
import { DayStory, useWelcomeMotion } from "./day";
import { current, openDemo, openSession, signedIn, type Account } from "./auth";
import { Sign } from "./sign";
import "./landing.css";
function SchedulePreview({
  lang,
  today,
  data,
}: {
  lang: number;
  today: string;
  data: CampusData;
}) {
  const t = translate(lang);
  const tn = translateName(lang);
  const locale = localeOf(lang);
  const [date, pick] = React.useState(today);
  const [open, expand] = React.useState<number | null>(null);
  const lessons = data.events.filter((e) => e.date === date);
  const format = (d: string, opts: Intl.DateTimeFormatOptions) =>
    dt(d).toLocaleDateString(locale, opts);
  return (
    <section className="livePlan" aria-label={t("Schedule")}>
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
                <Plate
                  look={{
                    number: rooms[places.indexOf(e.place)],
                    place: e.place,
                    tone: "tone" + places.indexOf(e.place),
                  }}
                />
                <span>
                  <strong>{tn(e.name)}</strong>
                  <small>
                    {t(e.type)}, {tn(e.place)}
                  </small>
                  {open === e.id && (
                    <small>
                      {tn(e.teacher)}, {e.group}, {t("Room")}{" "}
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
gsap.registerPlugin(ScrollTrigger);
const anchors = ["#plan", "#demo", "#start"];
const signs = ["#signin", "#signup"];
let root: Root | undefined;
const blue = "#2b45e6";
/** Opens the app for the session that was just set, on Home or a given page. */
function enter(
  session: () => void,
  label: string,
  color = blue,
  page?: string,
) {
  void travel(color, label, async () => {
    session();
    history.replaceState(
      null,
      "",
      location.pathname + location.search + (page ? "#/" + page : ""),
    );
    root?.unmount();
    scrollTo({ top: 0, behavior: "instant" });
    try {
      await import("./main");
    } catch {
      return location.reload();
    }
    // React draws the first screen in the next frames.
    for (let i = 0; i < 60 && !document.querySelector(".workspace"); i++)
      await new Promise((done) => setTimeout(done, 16));
    arrive(1, 0.25);
  });
}
const enterDemo = (
  role: number,
  label: string,
  color?: string,
  page?: string,
) => enter(() => openDemo(role), label, color, page);
const enterAccount = (account: Account) =>
  enter(openSession, account.name.split(" ")[0]);

/** Back into the session that is already open. */
const goBack = (color?: string, page?: string) =>
  enter(
    () => {},
    current()?.name.split(" ")[0] || "GUMed Schedule",
    color,
    page,
  );

const address = (fn: () => void) => {
  addEventListener("hashchange", fn);
  return () => removeEventListener("hashchange", fn);
};
/** The landing page, or the sign-in card at its own address. */
function Front() {
  const [theme, setTheme] = React.useState(localStorage.theme || "System");
  const [lang, setLang] = React.useState(initialLanguage);
  const hash = React.useSyncExternalStore(address, () => location.hash);
  const t = translate(lang);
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
  const sign = signs.includes(hash);
  React.useLayoutEffect(() => {
    if (sign) scrollTo({ top: 0, behavior: "instant" });
    document.title =
      (sign
        ? t(hash === "#signup" ? "Create an account" : "Sign in") + " | "
        : "") + "GUMed Schedule";
  }, [sign, hash, lang]);
  const mast = (
    <div className="mast">
      <a className="home" href="#start">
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
      </a>
      {!sign && (
        <>
          <a className="jump" href="#plan">
            {t("Daily agenda")}
          </a>
          <a className="jump" href="#demo">
            {t("Demo accounts")}
          </a>
        </>
      )}
      <button
        className="themePick"
        title={t("Appearance") + " · " + t(theme)}
        aria-label={t("Appearance") + " · " + t(theme)}
        onClick={() => {
          const next =
            theme === "System" ? "Dark" : theme === "Dark" ? "Light" : "System";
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
      <LanguageSwitch value={lang} change={setLang} />
      {!sign &&
        (signedIn() ? (
          <button
            className="glow"
            aria-label={t("Open dashboard")}
            onClick={() => goBack()}
          >
            <span className="mastLong">{t("Open dashboard")}</span>
            <span className="mastShort">{t("Open dashboard short")}</span>
          </button>
        ) : (
          <a className="glow" href="#signin">
            {t("Sign in")}
          </a>
        ))}
    </div>
  );
  return sign ? (
    <main className="landing">
      <div className="intro entry">
        <Flow colors={flows.start} moving={lively()} />
        <Crosses moving={lively()} />
        {mast}
        <Sign
          mode={hash === "#signup" ? "signup" : "signin"}
          lang={lang}
          done={enterAccount}
          demo={(role) =>
            enterDemo(role, t(["Student", "Employee", "Administrator"][role]))
          }
        />
      </div>
    </main>
  ) : (
    <Landing lang={lang} mast={mast} />
  );
}
function Landing({ lang, mast }: { lang: number; mast: React.ReactNode }) {
  const t = translate(lang);
  const today = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Europe/Warsaw",
  }).format(new Date());
  const data = React.useMemo(() => seed(today), [today]);
  const [paused, pause] = React.useState(localStorage.motion === "off");
  const lively = useWelcomeMotion() && !paused;
  const opened = React.useRef(false);
  React.useLayoutEffect(() => {
    if (!lively || opened.current) return;
    opened.current = true;
    if (location.hash || scrollY) return;
    const show = opening();
    return () => void show.progress(1).kill();
  }, [lively]);
  React.useLayoutEffect(() => {
    if (!lively) return;
    // The accounts come up in turn when the day is over.
    const context = gsap.context(() => {
      gsap.from(".roles button", {
        y: 120,
        duration: 0.7,
        stagger: 0.1,
        ease: "power3.out",
        clearProps: "transform",
        scrollTrigger: { trigger: ".roles", start: "top bottom", once: true },
      });
    });
    return () => context.revert();
  }, [lively]);
  React.useLayoutEffect(() => {
    const media = gsap.matchMedia();
    if (!paused)
      media.add("(prefers-reduced-motion: no-preference)", () => {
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
      });
    return () => media.revert();
  }, [paused]);
  React.useLayoutEffect(() => {
    if (anchors.includes(location.hash))
      document
        .querySelector(location.hash)
        ?.scrollIntoView({ behavior: "instant" });
  }, []);
  const motionLabel = t(paused ? "Play animation" : "Pause animation");
  return (
    <main className="landing" data-paused={paused}>
      <div className="intro" id="start">
        <Flow colors={flows.start} moving={lively} />
        <Crosses moving={lively} />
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
        {mast}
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
              <button
                className="glow"
                onClick={() =>
                  signedIn() ? goBack() : enterDemo(0, t("Student"))
                }
              >
                {t(signedIn() ? "Open dashboard" : "Open student dashboard")}
              </button>
              {!current() && <a href="#signup">{t("Create an account")}</a>}
            </div>
            <a className="cue" href="#plan">
              {t("Scroll through a day")}
              <svg
                aria-hidden="true"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
              >
                <path d="M12 4V20M5 13L12 20L19 13" />
              </svg>
            </a>
          </div>
          <SchedulePreview lang={lang} today={today} data={data} />
        </div>
      </div>
      <DayStory
        lang={lang}
        today={today}
        data={data}
        lively={lively}
        open={(page, color) =>
          signedIn() ? goBack(color, page) : enterDemo(0, t(page), color, page)
        }
      />
      <section className="accounts" id="demo">
        <h2>{t("Open your own day")}</h2>
        {!current() && (
          <div className="join">
            <div>
              <h3>{t("A plan for your group")}</h3>
              <p>{t("Join hint")}</p>
            </div>
            <a className="glow" href="#signup">
              {t("Create an account")}
            </a>
            <a href="#signin">{t("Sign in")}</a>
          </div>
        )}
        <h3>{t("Or look around first")}</h3>
        <p>
          {t(
            "This is a demo with sample data. Choose a role, no password needed. Your changes stay in this browser.",
          )}
        </p>
        <div className="roles">
          {["Student", "Employee", "Administrator"].map((role, i) => (
            <button
              key={role}
              data-login={i}
              onClick={() => enterDemo(i, t(role))}
            >
              <b className="avatar">{["AK", "MN", "EL"][i]}</b>
              <span>
                <strong>{t(role)}</strong>
                <small>{names[i]}</small>
              </span>
              <span className="can">
                {t(
                  [
                    "Timetable, room changes and electives",
                    "Your classes and change requests",
                    "Planning, conflicts and publishing",
                  ][i],
                )}
              </span>
              <span className="go">
                {t("Open dashboard")}
                <svg
                  aria-hidden="true"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                >
                  <path d="M4 12H20M13 5L20 12L13 19" />
                </svg>
              </span>
            </button>
          ))}
        </div>
      </section>
      <footer className="foot">
        <span>GUMed Schedule</span>
        <span>{t("Demo with made-up data")}</span>
        <a href="#start">{t("Back to top")}</a>
      </footer>
    </main>
  );
}
if (![...anchors, ...signs].includes(location.hash) && signedIn())
  import("./main");
else {
  root = createRoot(document.getElementById("app")!);
  root.render(<Front />);
  continueLeaving(blue);
}
