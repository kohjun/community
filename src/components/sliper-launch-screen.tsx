"use client";

import { useEffect, useRef } from "react";
import {
  SLIPER_LAUNCH_LOCKUP_VIEWBOX,
  SLIPER_LAUNCH_SLIPPER_TRANSFORM,
  SLIPER_LAUNCH_WORDMARK_PATH,
  SLIPER_SLIPPER_PATH,
} from "@/domain/sliper-brand";
import styles from "./sliper-launch-screen.module.css";

export function SliperLaunchScreen() {
  const cover = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!window.matchMedia("(display-mode: standalone)").matches) return;
    const element = cover.current;
    if (!element) return;
    let dismiss = 0;
    // Let the first frame paint even if the app hydrates immediately.
    const paint = requestAnimationFrame(() => {
      dismiss = requestAnimationFrame(() => {
        element.dataset.dismissed = "true";
      });
    });
    return () => {
      cancelAnimationFrame(paint);
      cancelAnimationFrame(dismiss);
    };
  }, []);

  return (
    <div ref={cover} className={styles.cover} data-sliper-launch aria-hidden="true">
      <svg className={styles.lockup} viewBox={SLIPER_LAUNCH_LOCKUP_VIEWBOX} focusable="false">
        <path d={SLIPER_SLIPPER_PATH} transform={SLIPER_LAUNCH_SLIPPER_TRANSFORM} />
        <path d={SLIPER_LAUNCH_WORDMARK_PATH} />
      </svg>
    </div>
  );
}
