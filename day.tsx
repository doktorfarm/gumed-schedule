import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import React from "react";
import { Flow, flows } from "./background";
import { places, rooms } from "./demo";
import type { CampusData } from "./domain";
import { localeOf, translate, translateName } from "./lang";
import { Plate } from "./timetable";

// The axis runs from 8:00 to 18:30. Each scene takes over at its own time.
const start = 480,
  end = 1110,
  scenes = [480, 630, 750, 900, 1020];
// What each scene shows when it is not driven by scrolling.
const still = [500, 680, 765, 915, 1020];
// Scroll distance between two scenes, in screen heights: one screen for the
// next scene to rise over the previous one, the rest for reading.
const reading = 0.6,
  step = 1 + reading;
const minutes = (time: string) => +time.slice(0, 2) * 60 + +time.slice(3);
const clock = (m: number) =>
  [Math.floor(m / 60), m % 60].map((x) => String(x).padStart(2, "0")).join(":");
const share = (m: number) => ((m - start) / (end - start)) * 100 + "%";

/** The time of day after scrolling a number of screens into the section. */
function timeAt(screens: number) {
  const i = Math.min(Math.floor(screens / step), scenes.length - 1);
  const rest = screens - i * step;
  const next = scenes[i + 1];
  const lead = next ? next - 15 : end;
  const time =
    rest < reading
      ? scenes[i] + ((lead - scenes[i]) * rest) / reading
      : lead + (next ? 15 * (rest - reading) : 0);
  return Math.round(Math.min(end, Math.max(start, time)));
}

const roomy = () => innerHeight >= (innerWidth > 900 ? 600 : 660);

/** Whether the visitor's system allows animations; follows changes. */
export function useWelcomeMotion() {
  const query = "(prefers-reduced-motion: no-preference)";
  const [allowed, allow] = React.useState(() => matchMedia(query).matches);
  React.useEffect(() => {
    const media = matchMedia(query);
    const sync = () => allow(media.matches);
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);
  return allowed;
}

/** Scenes move only if motion is welcome and one fits on the screen. */
function useScenes(lively: boolean) {
  const [fits, fit] = React.useState(roomy);
  React.useEffect(() => {
    // Phone browsers change the height while scrolling as their bars hide.
    // Only a new width, such as a rotated phone, may change the layout.
    let width = innerWidth;
    const resized = () => {
      if (innerWidth === width && matchMedia("(pointer: coarse)").matches)
        return;
      width = innerWidth;
      fit(roomy());
    };
    addEventListener("resize", resized);
    return () => removeEventListener("resize", resized);
  }, []);
  return fits && lively;
}

/** One class day that passes as the visitor scrolls. */
export function DayStory({
  lang,
  today,
  data,
  lively,
  open,
}: {
  lang: number;
  today: string;
  data: CampusData;
  lively: boolean;
  open: (page: string, color: string) => void;
}) {
  const t = translate(lang);
  const tn = translateName(lang);
  const moving = useScenes(lively);
  const box = React.useRef<HTMLElement>(null);
  const [now, setNow] = React.useState(start);
  const lessons = data.events.filter((e) => e.date === today);
  const nextDate = data.events
    .map((e) => e.date)
    .filter((d) => d > today)
    .sort()[0];
  const nextDay = data.events.filter((e) => e.date === nextDate);
  const change = data.changes.find((c) => c.after.id === lessons[2].id);
  const room = (place: string) => rooms[places.indexOf(place)];
  const look = (place: string) => ({
    number: room(place),
    place,
    tone: "tone" + places.indexOf(place),
  });

  React.useLayoutEffect(() => {
    if (!moving) return;
    const node = box.current!;
    // Measured on a scene: on phones it is taller than the visible window.
    const screen = () =>
      node.querySelector<HTMLElement>(".scene")!.offsetHeight;
    const context = gsap.context(() => {
      const sync = (self: ScrollTrigger) =>
        setNow(timeAt((self.progress * (self.end - self.start)) / screen()));
      ScrollTrigger.create({
        trigger: node,
        start: "top top",
        end: "bottom bottom",
        onUpdate: sync,
        onRefresh: sync,
      });
      // The card steps back while the next scene rises over it.
      const cards = gsap.utils.toArray<HTMLElement>(".sceneCard", node);
      cards.slice(0, -1).forEach((card, i) => {
        const top = () => node.offsetTop + (i * step + reading) * screen();
        gsap.to(card, {
          scale: 0.88,
          ease: "none",
          scrollTrigger: {
            start: top,
            end: () => top() + screen(),
            scrub: true,
            invalidateOnRefresh: true,
          },
        });
      });
    }, node);
    return () => context.revert();
  }, [moving]);

  const active = scenes.filter((s) => now >= s).length - 1;
  const jump = (i: number) => {
    const node = box.current!;
    const screen = node.querySelector<HTMLElement>(".scene")!.offsetHeight;
    scrollTo({ top: node.offsetTop + i * step * screen + 1 });
  };

  const status = (i: number, at: number) => {
    const from = minutes(lessons[i].start),
      to = minutes(lessons[i].end);
    const done = Math.min(1, Math.max(0, (at - from) / (to - from)));
    return (
      <div className="sceneStatus">
        <b>
          {at < from
            ? `${t("Starts in")} ${from - at} min`
            : at < to
              ? `${t("In progress, ends at")} ${lessons[i].end}`
              : t("Class ended")}
        </b>
        <i style={{ "--done": done } as React.CSSProperties} />
      </div>
    );
  };
  const sign = (i: number) => {
    const e = lessons[i];
    return (
      <>
        <div className="doorTop">
          <span>{tn(e.place)}</span>
          <span>{t(e.type)}</span>
        </div>
        <div className="doorRoom">
          <span>{t("Room")}</span>
          <strong>{room(e.place)}</strong>
        </div>
        <h3>{tn(e.name)}</h3>
      </>
    );
  };

  const content: [string, string, (at: number) => React.ReactNode][] = [
    [
      t("Start in the right room"),
      t("Your next class shows its room like a door sign and counts down."),
      (at) => (
        <>
          {sign(0)}
          {status(0, at)}
        </>
      ),
    ],
    [
      t("See who is teaching"),
      t("Open a class to see its time, group and latest changes."),
      (at) => (
        <>
          {sign(1)}
          <dl>
            {[
              [t("Lecturer"), tn(lessons[1].teacher)],
              [t("Group"), lessons[1].group],
              [t("Hours"), lessons[1].start + "–" + lessons[1].end],
            ].map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
          {status(1, at)}
        </>
      ),
    ],
    [
      t("Know about a change before you leave"),
      t("The old and new time stand side by side, with the reason."),
      (at) => (
        <>
          <div className="doorTop">
            <span>{t("Time changed")}</span>
            <Plate look={look(lessons[2].place)} />
          </div>
          <div className="timeChange">
            <span>
              <small>{t("Previous")}</small>
              <s>{change?.before?.start}</s>
            </span>
            <span>
              <small>{t("Updated")}</small>
              <strong>{lessons[2].start}</strong>
            </span>
          </div>
          <h3>{tn(lessons[2].name)}</h3>
          <p>
            {t("Reason")}: {tn(change?.reason ?? "")}
          </p>
          {status(2, at)}
        </>
      ),
    ],
    [
      t("Get to the next building"),
      t(
        "Each building has its own colour. Campus lets you compare walking routes.",
      ),
      (at) => {
        const walked = Math.min(1, Math.max(0, (at - 900) / 30));
        return (
          <>
            <div className="route">
              <svg
                viewBox="0 0 400 190"
                preserveAspectRatio="none"
                fill="none"
                aria-hidden="true"
              >
                <path
                  className="streets"
                  d="M0 52H400M0 138H400M92 0V190M214 0V190M322 0V190"
                />
                <path
                  className="walk"
                  pathLength="1"
                  strokeDashoffset={1 - walked}
                  d="M48 138H198Q214 138 214 122V68Q214 52 230 52H352"
                />
              </svg>
              <Plate look={look(lessons[2].place)} />
              <Plate look={look(lessons[3].place)} />
            </div>
            <div className="doorTop">
              <span>{tn(lessons[2].place)}</span>
              <span>{tn(lessons[3].place)}</span>
            </div>
            <h3>{tn(lessons[3].name)}</h3>
            {status(3, at)}
          </>
        );
      },
    ],
    [
      t("Finish today, look at what is next"),
      t("After the last class, Home shows the next one, even on another day."),
      () => (
        <>
          <h3 className="nextDay">
            {new Date(nextDate + "T12:00").toLocaleDateString(localeOf(lang), {
              weekday: "long",
              day: "numeric",
              month: "long",
            })}
          </h3>
          <ul>
            {nextDay.map((e) => (
              <li key={e.id}>
                <span>{e.start}</span>
                <Plate look={look(e.place)} />
                <span>
                  <b>{tn(e.name)}</b>
                  <small>
                    {t(e.type)}, {tn(e.place)}
                  </small>
                </span>
              </li>
            ))}
          </ul>
        </>
      ),
    ],
  ];

  const links = [
    ["Home", t("Open Home")],
    ["Calendar", t("Open calendar")],
    ["Notifications", t("Open notifications")],
    ["Campus", t("Open Campus")],
    ["Calendar", t("See the next days in the calendar")],
  ];

  return (
    <section
      className={"day" + (moving ? " moving" : "")}
      id="plan"
      ref={box}
      aria-label={t("Daily agenda")}
    >
      {moving && (
        <div className="dayAxis">
          <div className="dayInner">
            <output className="dayClock" aria-hidden="true">
              {[...clock(now)].map((c, i) =>
                c === ":" ? c : <b key={i}>{c}</b>,
              )}
            </output>
            <nav className="axis" aria-label={t("Classes")}>
              {[8, 10, 12, 14, 16, 18].map((h) => (
                <small
                  key={h}
                  aria-hidden="true"
                  style={{ "--at": share(h * 60) } as React.CSSProperties}
                >
                  {h}
                </small>
              ))}
              {lessons.map((e, i) => (
                <button
                  key={e.id}
                  aria-label={`${e.start} ${tn(e.name)}, ${t("Room")} ${room(e.place)}`}
                  aria-current={i === active ? "step" : undefined}
                  onClick={() => jump(i)}
                  style={
                    {
                      "--at": share(minutes(e.start)),
                      "--long": share(
                        start + minutes(e.end) - minutes(e.start),
                      ),
                    } as React.CSSProperties
                  }
                >
                  {room(e.place)}
                </button>
              ))}
              <i style={{ "--at": share(now) } as React.CSSProperties} />
            </nav>
            <a className="skipDay" href="#demo">
              {t("Skip the day")}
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
        </div>
      )}
      {content.map(([title, text, card], i) => {
        const at = moving
          ? Math.min(Math.max(now, scenes[i]), scenes[i + 1] ?? end)
          : still[i];
        return (
          <article
            key={i}
            className={
              "scene " +
              (lessons[i]
                ? "tone" + places.indexOf(lessons[i].place)
                : "evening")
            }
          >
            <Flow colors={flows.scenes[i]} moving={lively} />
            <div className="dayInner">
              <div className="sceneText">
                <time className={moving ? "sr" : "dayClock"}>
                  {clock(still[i])}
                </time>
                <h2>{title}</h2>
                <p>{text}</p>
                <button
                  className="sceneLink"
                  onClick={() => open(links[i][0], flows.scenes[i][0])}
                >
                  {links[i][1]}
                </button>
              </div>
              <div className="sceneCard">{card(at)}</div>
            </div>
          </article>
        );
      })}
    </section>
  );
}
