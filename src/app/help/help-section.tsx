"use client";

import { useEffect, useRef, type ReactNode } from "react";

/** Keep existing links to specific instructions usable even when the section starts closed. */
export function HelpSection({ id, children }: { id: string; children: ReactNode }) {
  const section = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    function reveal() {
      if (location.hash !== "#" + id || !section.current) return;
      section.current.open = true;
      section.current.scrollIntoView({ block: "start" });
    }
    reveal();
    window.addEventListener("hashchange", reveal);
    return () => window.removeEventListener("hashchange", reveal);
  }, [id]);
  return (
    <details ref={section} id={id}>
      {children}
    </details>
  );
}
