import React from "react";
import { translate, languages } from "./lang";
export const initialLanguage = () => (localStorage.language === "0" ? 0 : 1);
export function LanguageSwitch({
  value,
  change,
}: {
  value: number;
  change: (i: number) => void;
}) {
  return (
    <div
      className="langSwitch"
      role="group"
      aria-label={translate(value)("Language")}
    >
      {[1, 0].map((i) => (
        <button
          type="button"
          lang={languages[i].toLowerCase()}
          key={i}
          data-lang={languages[i]}
          title={i ? "Polski" : "English"}
          aria-pressed={i === value}
          onClick={() => {
            localStorage.language = String(i);
            change(i);
          }}
        >
          {languages[i]}
        </button>
      ))}
    </div>
  );
}
