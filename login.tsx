import React from "react";
import { createRoot } from "react-dom/client";
import { languages, translate } from "./lang";
import { seed, iso } from "./demo";
import "./campus.css";
function Pointer({ name }: { name: string }) {
  return (
    <i className="pointer" aria-hidden="true">
      <svg viewBox="0 0 24 24">
        <path d="M2 2L22 11L13 14L10 22Z" stroke="white" fill="currentColor" />
      </svg>
      <b>{name}</b>
    </i>
  );
}
function Login() {
  const [lang, setLang] = React.useState(Number(localStorage.language ?? 1));
  const t = translate(lang);
  const [paused, pause] = React.useState(localStorage.motion === "off");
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
        <div className="aurora" aria-hidden="true" />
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
          <a href="#how">{t("How it works")}</a>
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
          <h1>
            <span>
              {t("Your classes,")}
              <Pointer name="Anna" />
            </span>
            <br />
            <span>
              {t("all in one place.")}
              <Pointer name="Marek" />
            </span>
          </h1>
          <p>
            {t(
              "Check your schedule, see room changes and find your next class.",
            )}
          </p>
          <div>
            <a href="#how">{t("How it works")} ↓</a>
            <a href="#demo" className="glow">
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
        </div>
      </div>
      <div className="showcase" id="demo">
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
          <h2>
            {t("Daily agenda")} <small> · Demo</small>
          </h2>
          <div className="samples">
            {seed(iso(new Date()))
              .events.filter((e) => e.date === iso(new Date()))
              .map((e) => (
                <div key={e.id}>
                  <small>
                    {e.start} – {e.end}
                  </small>
                  <b>{e.name}</b>
                  {t(e.type)} · {e.place}
                </div>
              ))}
          </div>
        </div>
      </div>
      <section id="how">
        <div>
          <small>01 — 03</small>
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
        </div>
        <div>
          {["Choose your role", "Check your day", "Find the room"].map(
            (k, i) => (
              <div className="step" key={k}>
                <svg className="sketch" aria-hidden="true" viewBox="0 0 160 80">
                  <path
                    pathLength="1"
                    d={
                      [
                        "M50 65V55Q50 40 72 40T94 55V65ZM72 34A13 13 0 1 1 72.1 34 M96 38H120V62H100 M104 48L109 53L121 39",
                        "M49 17H111V68H49ZM49 31H111M62 10V23M98 10V23M60 42H72M82 42H98M60 55H70M80 55H91",
                        "M43 55A5 5 0 1 1 43.1 55 M43 55H79Q95 55 95 65T110 73H118 M118 59Q99 36 99 26A19 19 0 1 1 137 26Q137 36 118 59ZM118 32A7 7 0 1 1 118.1 32",
                      ][i]
                    }
                  />
                </svg>
                <small>0{i + 1} / 03</small>
                <h3>{t(k)}</h3>
                <p>
                  {t(
                    [
                      "Choose a demo account to see your own view.",
                      "Open a class to see its time, group and latest changes.",
                      "Enter a destination in your profile to compare walking routes.",
                    ][i],
                  )}
                </p>
              </div>
            ),
          )}
        </div>
      </section>
    </main>
  );
}
if (["0", "1", "2"].includes(sessionStorage.demo)) import("./main");
else createRoot(document.getElementById("app")!).render(<Login />);
