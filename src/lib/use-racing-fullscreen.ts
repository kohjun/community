import { useEffect, useState, useSyncExternalStore } from "react";

type WebKitDocument = Document & {
  webkitFullscreenEnabled?: boolean;
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => void;
};
type WebKitRoot = HTMLElement & { webkitRequestFullscreen?: () => void };

function currentElement() {
  return document.fullscreenElement ?? (document as WebKitDocument).webkitFullscreenElement;
}

function canEnter() {
  if (currentElement()) return false;
  const root = document.documentElement as WebKitRoot;
  return typeof root.requestFullscreen === "function"
    ? document.fullscreenEnabled !== false
    : !!root.webkitRequestFullscreen &&
        (document as WebKitDocument).webkitFullscreenEnabled !== false;
}

function subscribe(change: () => void) {
  document.addEventListener("fullscreenchange", change);
  document.addEventListener("webkitfullscreenchange", change);
  return () => {
    document.removeEventListener("fullscreenchange", change);
    document.removeEventListener("webkitfullscreenchange", change);
  };
}

export function useCanEnterFullscreen() {
  return useSyncExternalStore(subscribe, canEnter, () => false);
}

async function leaveRoot() {
  if (currentElement() !== document.documentElement) return;
  try {
    if (document.exitFullscreen) await document.exitFullscreen();
    else (document as WebKitDocument).webkitExitFullscreen?.();
  } catch {
    // The browser may already be exiting, e.g. when switching apps.
  }
}

function createSession() {
  let attempted = false;
  let owned = false;

  // Run synchronously from the local gesture, before any room request or lazy import.
  // The modal dialog itself isn't an eligible Fullscreen API target.
  async function enter() {
    attempted = true;
    if (!canEnter()) return;
    const root = document.documentElement as WebKitRoot;
    owned = true;
    try {
      if (root.requestFullscreen) await root.requestFullscreen({ navigationUI: "hide" });
      else root.webkitRequestFullscreen?.();
      if (!attempted) await leaveRoot();
    } catch {
      // Keep the viewport-sized game playable if permission is denied.
      owned = false;
    }
  }

  function exit() {
    attempted = false;
    if (owned) void leaveRoot();
    owned = false;
  }

  return {
    enter,
    exit,
    // Reloads and immediate game switches can skip the local ready button.
    // Respect a manual fullscreen exit for the remainder of this drive.
    recover() {
      if (!attempted) void enter();
    },
    subscribe() {
      return subscribe(() => {
        if (!currentElement()) owned = false;
      });
    },
  };
}

export function useRacingFullscreen() {
  const [session] = useState(createSession);
  useEffect(() => {
    const unsubscribe = session.subscribe();
    return () => {
      unsubscribe();
      session.exit();
    };
  }, [session]);
  return session;
}

export type RacingFullscreen = ReturnType<typeof useRacingFullscreen>;
