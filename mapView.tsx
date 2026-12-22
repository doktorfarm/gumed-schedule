import React, { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { translate } from "./lang";
import { lively } from "./transitions";
import type { Leg, Spot } from "./campus";
type Props = {
  lang: number;
  icon: (name: string) => React.ReactNode;
  full: boolean;
  spots: Spot[];
  legs: Leg[];
  /** The walk to show on its own. */
  leg?: number;
  chosen?: number;
  pick: (i: number) => void;
};
/** The map itself: OpenStreetMap under the buildings and the walks. */
export default function MapView(props: Props) {
  const { lang, icon, full, spots, legs, leg, chosen } = props;
  const t = translate(lang);
  const place = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<L.Map>();
  const [note, setNote] = useState("");
  const pick = useRef(props.pick);
  pick.current = props.pick;
  const shown = useRef(leg);
  // One walk with both its ends, or every building.
  const view = () => {
    const only = leg === undefined ? undefined : legs[leg];
    const at = spots.flatMap((s) =>
      s.at && (!only || s.i === only.from || s.i === only.to) ? [s.at] : [],
    );
    return L.latLngBounds(
      at.length
        ? [...at, ...(only?.path || [])]
        : [
            [54.3622, 18.6175],
            [54.3678, 18.6345],
          ],
    );
  };
  const seen = useRef(view);
  seen.current = view;
  const me = useRef<L.LayerGroup>(null);
  useEffect(() => {
    const calm = !lively();
    const m = L.map(place.current!, {
      zoomControl: false,
      zoomSnap: 0.25,
      minZoom: 12,
      maxZoom: 19,
      // On the page a swipe or the wheel scrolls the page, not the map.
      dragging: full || !L.Browser.mobile,
      scrollWheelZoom: full,
      zoomAnimation: !calm,
      fadeAnimation: !calm,
      markerZoomAnimation: !calm,
      inertia: !calm,
    });
    m.attributionControl.setPrefix(false);
    // Keeps what matters in view until the person moves the map, also when the
    // full screen gets its size only after opening.
    let moved = false;
    const fit = () => {
      const phone = m.getSize().x < 500;
      m.fitBounds(seen.current(), {
        animate: false,
        maxZoom: 17.5,
        padding: phone ? [26, 30] : [64, 48],
      });
    };
    fit();
    for (const kind of ["pointerdown", "wheel", "keydown"])
      m.getContainer().addEventListener(kind, () => (moved = true));
    let loaded = false;
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution:
        '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a>',
    })
      .on("tileload", () => {
        loaded = true;
        setNote("");
      })
      .on("tileerror", () => loaded || setNote("Map did not load"))
      .addTo(m);
    const near = () =>
      m.getContainer().classList.toggle("near", m.getZoom() >= 16.5);
    m.on("zoomend", near);
    m.on("locationfound", (e) => {
      me.current?.remove();
      me.current = L.layerGroup([
        L.circle(e.latlng, { radius: e.accuracy, weight: 1 }),
        L.circleMarker(e.latlng, { radius: 8, color: "#fff", fillOpacity: 1 }),
      ]).addTo(m);
      setNote("");
      m.setView(e.latlng, Math.max(m.getZoom(), 15), { animate: !calm });
    });
    m.on("locationerror", () => setNote("Position unavailable"));
    setMap(m);
    const size = new ResizeObserver(() => {
      m.invalidateSize({ pan: false });
      if (!moved) fit();
    });
    size.observe(place.current!);
    return () => {
      size.disconnect();
      m.stopLocate();
      m.remove();
    };
  }, [full]);
  useEffect(() => {
    if (!map) return;
    const zoom = L.control
      .zoom({
        position: "topleft",
        zoomInTitle: t("Zoom in"),
        zoomOutTitle: t("Zoom out"),
      })
      .addTo(map);
    return () => void zoom.remove();
  }, [map, lang]);
  // Only what is drawn counts: the page often renders again with equal data.
  const drawn = JSON.stringify([
    spots.map((s) => [s.at, s.number, s.name, s.tone, s.building]),
    legs.map((x) => [x.from, x.to]),
  ]);
  useEffect(() => {
    if (!map) return;
    const pins = spots.map((s) => {
      if (!s.at) return;
      const face = document.createElement("div");
      const plate = document.createElement("span");
      plate.className = "plate " + s.tone;
      plate.textContent = s.number;
      const name = document.createElement("small");
      name.textContent = s.name;
      face.append(plate, " ", name);
      const marker = L.marker(s.at, {
        icon: L.divIcon({
          className: "pin" + (s.i === chosen ? " chosen" : ""),
          html: face,
          iconSize: [48, 44],
        }),
        zIndexOffset: s.i === chosen ? 1000 : 0,
      }).addTo(map);
      const el = marker.getElement()!;
      el.dataset.pin = String(s.i);
      el.setAttribute("role", "button");
      el.setAttribute("aria-pressed", String(s.i === chosen));
      el.setAttribute(
        "aria-label",
        [s.number + " " + s.name, s.building].filter(Boolean).join(", "),
      );
      marker.on("click", () => pick.current(s.i));
      el.addEventListener("keydown", (e) => {
        if (e.key !== "Enter" && e.key !== " ") return;
        e.preventDefault();
        pick.current(s.i);
      });
      return marker;
    });
    return () => {
      // The pins are drawn again, so the keyboard keeps its place.
      const held = (document.activeElement as HTMLElement)?.dataset.pin;
      const box = map.getContainer();
      pins.forEach((x) => x?.remove());
      if (held !== undefined)
        queueMicrotask(() =>
          box
            .querySelector<HTMLElement>(`[data-pin="${held}"]`)
            ?.focus({ preventScroll: true }),
        );
    };
  }, [map, drawn, chosen]);
  useEffect(() => {
    if (!map) return;
    const lines = L.layerGroup(
      legs.flatMap((x, k) => {
        if (leg !== undefined && leg !== k) return [];
        return [
          L.polyline(x.path, { color: "#fff", weight: 9, interactive: false }),
          L.polyline(x.path, {
            color: "#2b45e6",
            weight: 5,
            interactive: false,
          }),
        ];
      }),
    ).addTo(map);
    return () => void lines.remove();
  }, [map, drawn, leg]);
  useEffect(() => {
    if (!map || shown.current === leg) return;
    shown.current = leg;
    map.flyToBounds(view(), {
      animate: lively(),
      duration: 0.5,
      padding: [48, 48],
      maxZoom: 17.5,
    });
  }, [map, leg]);
  return (
    <>
      <div ref={place} role="region" aria-label={t("Campus map")} />
      {full && "geolocation" in navigator && (
        <button
          type="button"
          className="locate"
          aria-label={t("My position")}
          title={t("My position")}
          onClick={() => map?.locate({ enableHighAccuracy: true })}
        >
          {icon("LocateFixed")}
        </button>
      )}
      <div role="status">{note && <p className="mapNote">{t(note)}</p>}</div>
    </>
  );
}
