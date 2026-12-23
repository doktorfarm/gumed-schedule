import { useId, useRef, useState, type ReactNode } from "react";
import type { Translate } from "./ui";
/** One line under the field: a class, a free room, a command or a question. */
export type Option = {
  key: string;
  /** The heading it stands under, a key of the texts. */
  group: string;
  icon?: ReactNode;
  text: string;
  note?: string;
  /** Puts this text into the field instead of doing something. */
  write?: string;
  act?: () => void;
};
/** One field at the bottom of the calendar: finds things and takes commands. */
export function CommandBar({
  find,
  hint,
  icon,
  t,
}: {
  find: (query: string) => Option[];
  hint: string;
  icon: (name: string) => ReactNode;
  t: Translate;
}) {
  const [query, write] = useState(""),
    [open, setOpen] = useState(false),
    [at, setAt] = useState(0),
    field = useRef<HTMLInputElement>(null),
    id = useId();
  const options = open ? find(query) : [],
    marked = Math.min(at, options.length - 1);
  const type = (text: string) => {
    write(text);
    setAt(0);
    setOpen(true);
  };
  const choose = (x: Option) => {
    if (x.write !== undefined) {
      type(x.write);
      field.current?.focus();
      return;
    }
    type("");
    setOpen(false);
    field.current?.blur();
    x.act?.();
  };
  const key = (ev: React.KeyboardEvent) => {
    const by = { ArrowDown: 1, ArrowUp: -1 }[ev.key];
    if (by) {
      ev.preventDefault();
      if (!open) return setOpen(true);
      if (!options.length) return;
      const next = (marked + by + options.length) % options.length;
      setAt(next);
      document
        .getElementById(id + next)
        ?.scrollIntoView({ block: "nearest", behavior: "instant" });
    } else if (ev.key === "Enter" && !ev.nativeEvent.isComposing) {
      ev.preventDefault();
      if (options[marked]) choose(options[marked]);
    } else if (ev.key === "Escape") {
      if (query) type("");
      else setOpen(false);
    }
  };
  return (
    <div
      className="command"
      role="search"
      // Its field is not one of the filters of the calendar.
      onChange={(ev) => ev.stopPropagation()}
      onBlur={(ev) =>
        ev.currentTarget.contains(ev.relatedTarget) || setOpen(false)
      }
    >
      {options.length > 0 && (
        <div
          className="commandList"
          role="listbox"
          id={id}
          aria-label={t("Results")}
          // The field keeps the focus, also in Safari.
          onMouseDown={(ev) => ev.preventDefault()}
        >
          {[...new Set(options.map((x) => x.group))].map((group) => (
            <div role="group" aria-label={t(group)} key={group}>
              <span aria-hidden="true">{t(group)}</span>
              {options.map(
                (x, i) =>
                  x.group === group && (
                    <div
                      role="option"
                      key={x.key}
                      id={id + i}
                      data-option={x.key}
                      aria-selected={i === marked}
                      onMouseMove={() => i !== at && setAt(i)}
                      onClick={() => choose(x)}
                    >
                      {x.icon}
                      <strong>{x.text}</strong>
                      {x.note && <small>{x.note}</small>}
                    </div>
                  ),
              )}
            </div>
          ))}
        </div>
      )}
      <div className="commandField">
        {icon("Search")}
        <input
          ref={field}
          type="text"
          role="combobox"
          name="command"
          autoComplete="off"
          aria-label={hint}
          aria-expanded={options.length > 0}
          aria-controls={options.length ? id : undefined}
          aria-autocomplete="list"
          aria-activedescendant={options.length ? id + marked : undefined}
          placeholder={hint}
          value={query}
          onChange={(ev) => type(ev.target.value)}
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
          onKeyDown={key}
        />
        <kbd aria-hidden="true">/</kbd>
      </div>
    </div>
  );
}
