import React, { lazy, Suspense, useEffect, useRef, useState } from "react";
import { translate } from "./lang";
import { Plate } from "./timetable";
import type { Point } from "./walks";
export type Spot = {
  i: number;
  name: string;
  number: string;
  tone: string;
  building?: string;
  /** Empty until someone has checked it. */
  address: string;
  at?: Point;
  /** The next class of this person in the building. */
  ahead?: string;
};
export type Leg = {
  from: number;
  to: number;
  minutes: number;
  /** Minutes between the two classes. */
  pause: number;
  path: Point[];
};
// The map library comes only with this page; without it the rest still works.
const MapView = lazy(() =>
  import("./mapView").catch(() => ({ default: () => <></> })),
);
type Props = {
  lang: number;
  icon: (name: string) => React.ReactNode;
  spots: Spot[];
  legs: Leg[];
  day: string;
  /** The building of the next class, chosen until the person picks another. */
  next?: number;
};
export function CampusMap({ lang, icon, spots, legs, day, next }: Props) {
  const t = translate(lang);
  const [picked, setPicked] = useState<number>();
  const [typed, setTyped] = useState<string>();
  const [leg, setLeg] = useState<number>();
  const [whole, setWhole] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (whole) dialog.current?.showModal();
  }, [whole]);
  const spot = spots[picked ?? next ?? -1];
  const pick = (i: number) => {
    setPicked(i);
    setTyped(undefined);
    setLeg(undefined);
  };
  const destination = typed ?? spot?.address ?? "";
  // Two buildings can share an address, so the position is the better goal.
  const goal = encodeURIComponent(
    typed === undefined && spot?.at ? spot.at.join(",") : destination.trim(),
  );
  const box = (full: boolean) => (
    <div className="mapBox">
      <div className="mapArea">
        <Suspense fallback={<div />}>
          <MapView
            lang={lang}
            icon={icon}
            full={full}
            spots={spots}
            legs={legs}
            leg={leg}
            chosen={spot?.i}
            pick={pick}
          />
        </Suspense>
      </div>
      <div className="mapSide">
        {spot ? (
          <>
            <div className="between">
              <Plate
                big
                look={{
                  number: spot.number,
                  place: spot.name,
                  tone: spot.tone,
                }}
              />
              <div>
                <h3>{spot.name}</h3>
                {spot.building && <small>{spot.building}</small>}
              </div>
            </div>
            {full && spot.address && <p>{spot.address}</p>}
            {!spot.at && <p>{t("No map position")}</p>}
            <p>
              {spot.ahead ? (
                <>
                  <small>{t("Next class here")}</small>
                  {spot.ahead}
                </>
              ) : (
                <small>{t("No classes here")}</small>
              )}
            </p>
          </>
        ) : (
          <p>{t("Choose a building on the map")}</p>
        )}
        {!full && (
          <label>
            {t("Destination")}
            {typed === undefined && spot?.address
              ? " (" + t("Verified address") + ")"
              : ""}
            <input
              value={destination}
              onChange={(e) => setTyped(e.target.value)}
              placeholder={t("Address")}
            />
          </label>
        )}
        {goal && (
          <p>
            <small>{t("Directions")}</small>
            <a
              target="_blank"
              rel="noreferrer"
              href={
                "https://www.google.com/maps/dir/?api=1&travelmode=walking&destination=" +
                goal
              }
            >
              Google Maps
            </a>
            <a
              target="_blank"
              rel="noreferrer"
              href={"https://maps.apple.com/?dirflg=w&daddr=" + goal}
            >
              Apple Maps
            </a>
          </p>
        )}
        {legs.length > 0 && (
          <div className="legs">
            <strong>{t("Walks between classes")}</strong>
            <br />
            <small>{day}</small>
            {legs.map((x, k) => (
              <button
                key={k}
                type="button"
                aria-pressed={leg === k}
                onClick={() => setLeg(leg === k ? undefined : k)}
              >
                <Plate look={{ ...spots[x.from], place: spots[x.from].name }} />
                {icon("ArrowRight")}
                <Plate look={{ ...spots[x.to], place: spots[x.to].name }} />
                <span>
                  {x.minutes} {t("Minutes on foot")}
                  <br />
                  <small className={x.pause < x.minutes ? "late" : ""}>
                    {x.pause < x.minutes
                      ? t("The break is shorter")
                      : x.pause + " " + t("Minutes of break")}
                  </small>
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
  return (
    // The page saves changed fields itself; these are not settings.
    <article id="walk" className="panel" onChange={(e) => e.stopPropagation()}>
      <div className="between">
        <h2>{t("Campus map")}</h2>
        <button
          ref={opener}
          type="button"
          className="outline"
          aria-haspopup="dialog"
          onClick={() => setWhole(true)}
        >
          {icon("Maximize2")}
          {t("Full screen")}
        </button>
      </div>
      {box(false)}
      {whole && (
        <dialog
          ref={dialog}
          className="wholeMap"
          aria-label={t("Campus map")}
          onClose={() => {
            opener.current?.focus({ preventScroll: true });
            // Gone after it has moved down.
            setTimeout(() => setWhole(false), 250);
          }}
        >
          <div className="mapFrame">
            <div className="between">
              <h2>{t("Campus map")}</h2>
              <button
                type="button"
                aria-label={t("Close the map")}
                onClick={() => dialog.current?.close()}
              >
                {icon("X")}
              </button>
            </div>
            {box(true)}
          </div>
        </dialog>
      )}
    </article>
  );
}
