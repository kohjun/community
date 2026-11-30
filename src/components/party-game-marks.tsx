import type { MafiaRole } from "@/domain/mafia-game";
import { GAME_GLYPHS, type GameGlyph } from "@/domain/game-glyphs";

export function GameMark({ name, size = 22 }: { name: GameGlyph; size?: number }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      style={{ flexShrink: 0, verticalAlign: "middle" }}
    >
      <path d={GAME_GLYPHS[name]} />
    </svg>
  );
}

const roleMarks: Record<MafiaRole, string> = {
  mafia: "M3 9l9-5 9 5-2 7-7 4-7-4z M6 11l4 1-2 2z M18 11l-4 1 2 2z",
  police: "M12 3l7 3v6c0 4-3 7-7 9-4-2-7-5-7-9V6z M8 12h8 M12 8v8",
  doctor: "M8 4h8l4 4v8l-4 4H8l-4-4V8z M12 7v10 M7 12h10",
  jester: "M12 3l8 9-8 9-8-9z M12 8l2 4-2 4-2-4z M3 5v2m18 10v2",
  citizen: "M4 11l8-7 8 7v8H4z M9 19v-6h6v6 M2 12l2-1m16 0 2 1",
};

export function MafiaRoleMark({ role }: { role: MafiaRole }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="24"
      height="24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinejoin="round"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <path d={roleMarks[role]} />
    </svg>
  );
}

export function ClocktowerMark() {
  return (
    <svg
      viewBox="0 0 32 36"
      width="34"
      height="38"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinejoin="round"
      strokeLinecap="round"
      aria-hidden="true"
    >
      <path d="M4 33h24M7 30V12l9-9 9 9v18M4 13h24M13 30v-5h6v5" />
      <circle cx="16" cy="16.5" r="5" />
      <path d="M16 13.5v3l2 1.5" />
    </svg>
  );
}
