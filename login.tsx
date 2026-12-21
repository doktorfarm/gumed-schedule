import React from "react";
import { createRoot } from "react-dom/client";
import { languages, translate } from "./lang.js";
function Login() {
  const [lang, setLang] = React.useState(Number(localStorage.language ?? 1));
  const t = translate(lang);
  React.useEffect(() => {
    document.documentElement.lang = languages[lang].toLowerCase();
  }, [lang]);
  return (
    <main className="login">
      <article>
        <div className="hero">
          <div className="eyebrow">Demo</div>
          <h1>GUMed Schedule</h1>
        </div>
        <label>
          {t("Language")}
          <select value={lang} onChange={(ev) => setLang(+ev.target.value)}>
            {languages.map((code: string, i: number) => (
              <option key={code} value={i}>
                {code}
              </option>
            ))}
          </select>
        </label>
        <h2>{t("Select account")}</h2>
        {["Student", "Employee", "Administrator"].map((role, i) => (
          <button
            className="row"
            key={role}
            data-login={i}
            onClick={() => {
              localStorage.language = String(lang);
              sessionStorage.demo = String(i);
              location.reload();
            }}
          >
            <b className="avatar">{["AK", "MN", "EL"][i]}</b>
            {t(role)} · {["Anna Kowalska", "Marek Nowak", "Ewa Lis"][i]}
          </button>
        ))}
      </article>
    </main>
  );
}
if (["0", "1", "2"].includes(sessionStorage.demo)) import("./main.js");
else createRoot(document.getElementById("app")!).render(<Login />);
