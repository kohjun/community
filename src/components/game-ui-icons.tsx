"use client";

import type { LucideIcon } from "lucide-react";
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Award,
  Ban,
  Bomb,
  BookOpen,
  Camera,
  Check,
  Clock3,
  Coins,
  Compass,
  Eye,
  EyeOff,
  Flag,
  Flame,
  Gamepad2,
  Gavel,
  GlassWater,
  Hand,
  Headphones,
  HeartPulse,
  HelpCircle,
  Hourglass,
  ListOrdered,
  Lock,
  MapPin,
  MessageSquare,
  Mic,
  Package,
  Palette,
  Pause,
  PenLine,
  Scale,
  ScrollText,
  Search,
  Shield,
  ShieldAlert,
  Shuffle,
  SkipForward,
  Smile,
  Sparkles,
  Square,
  Target,
  Thermometer,
  Trophy,
  Users,
  Vote,
  Wallet,
  Wine,
  X,
} from "lucide-react";
import type { MafiaRole } from "@/domain/mafia-game";
import type { SnapExpressionId } from "@/domain/snap-pang";

export type GameIconName =
  | "alert"
  | "arrowDown"
  | "arrowUp"
  | "award"
  | "ban"
  | "bomb"
  | "book"
  | "camera"
  | "check"
  | "cheers"
  | "clock"
  | "coins"
  | "compass"
  | "draw"
  | "eye"
  | "eyeOff"
  | "fire"
  | "flag"
  | "gamepad"
  | "gavel"
  | "glass"
  | "hand"
  | "headphones"
  | "heartPulse"
  | "help"
  | "hourglass"
  | "lock"
  | "mapPin"
  | "message"
  | "mic"
  | "ordered"
  | "package"
  | "palette"
  | "pause"
  | "scale"
  | "scroll"
  | "search"
  | "shield"
  | "shieldAlert"
  | "shuffle"
  | "skip"
  | "smile"
  | "sparkles"
  | "stop"
  | "target"
  | "thermometer"
  | "trophy"
  | "users"
  | "vote"
  | "wallet"
  | "x";

const ICON_MAP: Record<GameIconName, LucideIcon> = {
  alert: AlertTriangle,
  arrowDown: ArrowDown,
  arrowUp: ArrowUp,
  award: Award,
  ban: Ban,
  bomb: Bomb,
  book: BookOpen,
  camera: Camera,
  check: Check,
  cheers: Wine,
  clock: Clock3,
  coins: Coins,
  compass: Compass,
  draw: PenLine,
  eye: Eye,
  eyeOff: EyeOff,
  fire: Flame,
  flag: Flag,
  gamepad: Gamepad2,
  gavel: Gavel,
  glass: GlassWater,
  hand: Hand,
  headphones: Headphones,
  heartPulse: HeartPulse,
  help: HelpCircle,
  hourglass: Hourglass,
  lock: Lock,
  mapPin: MapPin,
  message: MessageSquare,
  mic: Mic,
  ordered: ListOrdered,
  package: Package,
  palette: Palette,
  pause: Pause,
  scale: Scale,
  scroll: ScrollText,
  search: Search,
  shield: Shield,
  shieldAlert: ShieldAlert,
  shuffle: Shuffle,
  skip: SkipForward,
  smile: Smile,
  sparkles: Sparkles,
  stop: Square,
  target: Target,
  thermometer: Thermometer,
  trophy: Trophy,
  users: Users,
  vote: Vote,
  wallet: Wallet,
  x: X,
};

/** Shared SVG UI icon for Sliper web games (replaces raw Unicode emojis in product chrome). */
export function GameStageIcon({
  name,
  size = 18,
  strokeWidth = 2.1,
  className,
}: {
  name: GameIconName;
  size?: number;
  strokeWidth?: number;
  className?: string;
}) {
  const Icon = ICON_MAP[name];
  return (
    <Icon
      size={size}
      strokeWidth={strokeWidth}
      {...(className ? { className } : {})}
      aria-hidden={true}
    />
  );
}

export function MafiaRoleIcon({ role, size = 20 }: { role: MafiaRole | null; size?: number }) {
  const name: GameIconName =
    role === "mafia"
      ? "shieldAlert"
      : role === "police"
        ? "search"
        : role === "doctor"
          ? "heartPulse"
          : role === "jester"
            ? "sparkles"
            : "users";
  return <GameStageIcon name={name} size={size} />;
}

/** Crisp, platform-consistent SVG face glyphs for Snap Pang expression relay cues. */
export function SnapExpressionIcon({ expr, size = 26 }: { expr: SnapExpressionId; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="9.5" />
      {expr === "surprise" && (
        <>
          <circle cx="9" cy="9.5" r="1.2" fill="currentColor" stroke="none" />
          <circle cx="15" cy="9.5" r="1.2" fill="currentColor" stroke="none" />
          <ellipse cx="12" cy="15.5" rx="2.3" ry="2.8" />
        </>
      )}
      {expr === "wink" && (
        <>
          <circle cx="9" cy="9.5" r="1.2" fill="currentColor" stroke="none" />
          <path d="M13.5 9.8c.7-.8 2-.8 2.7 0" />
          <path d="M8.5 14.5c1.1 1.6 5.9 1.6 7 0" />
        </>
      )}
      {expr === "angry" && (
        <>
          <path d="M7.5 8.5l3 1.4" />
          <path d="M16.5 8.5l-3 1.4" />
          <circle cx="9.2" cy="11.2" r="0.9" fill="currentColor" stroke="none" />
          <circle cx="14.8" cy="11.2" r="0.9" fill="currentColor" stroke="none" />
          <path d="M9 16.2c1.2-1.3 4.8-1.3 6 0" />
        </>
      )}
      {expr === "happy" && (
        <>
          <path d="M7.6 10c.6-.9 1.8-.9 2.4 0" />
          <path d="M14 10c.6-.9 1.8-.9 2.4 0" />
          <path d="M7.8 13.8c1 3 7.4 3 8.4 0Z" />
        </>
      )}
      {expr === "pucker" && (
        <>
          <circle cx="9" cy="9.5" r="1.1" fill="currentColor" stroke="none" />
          <circle cx="15" cy="9.5" r="1.1" fill="currentColor" stroke="none" />
          <circle cx="12" cy="15.3" r="1.7" />
        </>
      )}
    </svg>
  );
}
