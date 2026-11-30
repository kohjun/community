"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { registerJuiceLayer } from "@/lib/juiceHelper";
import styles from "./juice-layer.module.css";

/**
 * Non-interactive overlay host for flashes, vignettes and particles.
 *
 * - `scope="container"`: absolutely fills the nearest positioned parent (e.g. a camera viewport);
 *   effects stay clipped to that box and take priority over the page-wide layer.
 * - `scope="viewport"`: fixed full-screen layer portaled to `<body>` — used by the room shell so
 *   effects never shift sticky docks, maps or canvases inside game stages.
 */
export function JuiceLayer({ scope = "container" }: { scope?: "container" | "viewport" }) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [portalTarget, setPortalTarget] = useState<HTMLElement | null>(null);

  useEffect(() => {
    if (scope === "viewport") setPortalTarget(document.body);
  }, [scope]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    return registerJuiceLayer(el, scope === "container" ? 2 : 1);
  }, [scope, portalTarget]);

  const layer = (
    <div
      ref={ref}
      data-juice-layer=""
      aria-hidden="true"
      className={scope === "viewport" ? styles.viewport : styles.container}
    />
  );
  if (scope === "viewport") return portalTarget ? createPortal(layer, portalTarget) : null;
  return layer;
}

export type JuiceAmbientTone = "spotlight" | "night" | "danger" | "warm" | "cold";

/**
 * Persistent, softly breathing edge vignette for tense phases (mafia night, accused spotlight,
 * bidding countdown…). Fixed, non-interactive, opacity-only transitions.
 */
export function JuiceAmbient({ tone }: { tone: JuiceAmbientTone | null }) {
  const [portalTarget, setPortalTarget] = useState<HTMLElement | null>(null);
  useEffect(() => {
    setPortalTarget(document.body);
  }, []);
  if (!portalTarget) return null;
  return createPortal(
    <div aria-hidden="true" className={styles.ambient} data-tone={tone ?? undefined} />,
    portalTarget,
  );
}
