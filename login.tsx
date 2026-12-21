import React from "react";
import { createRoot } from "react-dom/client";
import { languages, translate } from "./lang";
import { seed, iso } from "./demo";
import "./campus.css";
function Helix() {
  return (
    <svg
      className="helix"
      aria-hidden="true"
      viewBox="0 0 1440 680"
      preserveAspectRatio="none"
    >
      <defs>
        <linearGradient id="glass" x2=".15" y2="1">
          <stop stopColor="#f4fcff" />
          <stop offset=".24" stopColor="#91d9ff" />
          <stop offset=".7" stopColor="#0074b8" />
          <stop offset="1" stopColor="#003b70" />
        </linearGradient>
        <linearGradient id="rim">
          <stop stopColor="#003b70" />
          <stop offset=".28" stopColor="#dcfaff" />
          <stop offset=".52" stopColor="#fff" />
          <stop offset=".88" stopColor="#56bcff" />
          <stop offset="1" stopColor="#064c8f" />
        </linearGradient>
      </defs>
      {[-1, 1].map((side) =>
        Array.from({ length: 25 }, (_, i) => {
          const a = (i - 11) * 0.103,
            x = 720 + side * 600 * Math.cos(a),
            y = 270 + 500 * Math.sin(a);
          return (
            <g
              key={side + ":" + i}
              opacity={
                side < 0 ? 0.12 + i * 0.005 : Math.min(0.96, 0.18 + i * 0.052)
              }
              transform={`translate(${x} ${y}) rotate(${side * (a * 57 + 18)})`}
            >
              <ellipse
                cy="6"
                rx="149"
                ry={side < 0 ? 9 : 37}
                fill="url(#rim)"
              />
              <ellipse
                rx="149"
                ry={side < 0 ? 9 : 37}
                fill="url(#glass)"
                stroke="white"
                strokeWidth="2"
              />
            </g>
          );
        }),
      )}
    </svg>
  );
}
function Login() {
  const [lang, setLang] = React.useState(Number(localStorage.language ?? 1));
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
  }, [lang]);
  return (
    <main className="landing">
      <div className="intro">
        <Helix />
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
            {t("Open demo")} ↗
          </a>
        </div>
        <div className="pitch">
          <span>●　GUMed Campus UI</span>
          <h1>
            {t("Your classes,")}
            <br />
            {t("all in one place.")}
          </h1>
          <p>
            {t(
              "Check your schedule, see room changes and find your next class.",
            )}
          </p>
          <div>
            <a href="#how">{t("How it works")} ↓</a>
            <a href="#demo" className="glow">
              {t("Open demo")} ↗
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
          <a href="#demo">{t("Select account")} ↗</a>
        </div>
        <div>
          {["Choose your role", "Check your day", "Find the room"].map(
            (k, i) => (
              <div className="step" key={k}>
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
