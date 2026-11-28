import {
  Camera,
  Cog,
  Pencil,
  MapPin,
  GlassWater,
  Gamepad2,
  Gavel,
  MessageCircle,
  Moon,
  ScanFace,
  Sparkles,
  Thermometer,
} from "lucide-react";
import type { CatalogGameId } from "@/domain/game-catalog";
import styles from "./game-catalog.module.css";
export function GameCover({ game, large = false }: { game: CatalogGameId; large?: boolean }) {
  const Icon =
    game === "clocktower"
      ? Cog
      : game === "snap-pang"
        ? Camera
        : game === "mafia"
          ? Moon
          : game === "drawing"
            ? Pencil
            : game === "clue"
              ? MapPin
              : game === "temperature"
                ? Thermometer
                : game === "toast"
                  ? GlassWater
                  : game === "auction"
                    ? Gavel
                    : game === "word-liar"
                      ? ScanFace
                      : game === "lobby"
                        ? Gamepad2
                        : MessageCircle;
  return (
    <div
      className={`${styles.cover} ${large ? styles.largeCover : ""}`}
      data-game={game}
      aria-hidden="true"
    >
      <span className={styles.coverGrid} />
      <span className={styles.orbit} />
      <span className={styles.coverBadge}>
        <Sparkles size={12} /> SLIPER ORIGINAL
      </span>
      <span className={styles.tileBack}>
        {game === "clocktower"
          ? "3D GEAR"
          : game === "snap-pang"
            ? "3D CAM"
            : game === "mafia"
              ? "NIGHT"
              : game === "drawing"
                ? "문장 →"
                : game === "clue"
                  ? "WHERE?"
                  : game === "temperature"
                    ? "0 → 100"
                    : game === "toast"
                      ? "건배?"
                      : game === "mbti-intro"
                        ? "ISTJ"
                        : game === "auction"
                          ? "VALUE ?"
                          : game === "word-liar"
                            ? "진짜?"
                            : "LET’S"}
      </span>
      <span className={styles.iconTile}>
        <Icon strokeWidth={1.65} />
      </span>
      <span className={styles.tileFront}>
        {game === "clocktower"
          ? "드롭 3D"
          : game === "snap-pang"
            ? "팡! 3D"
            : game === "mafia"
              ? "MAFIA?"
              : game === "drawing"
                ? "그림!"
                : game === "clue"
                  ? "PIN!"
                  : game === "temperature"
                    ? "77?"
                    : game === "toast"
                      ? "몇 명?"
                      : game === "mbti-intro"
                        ? "ENFP"
                        : game === "auction"
                          ? "140 G"
                          : game === "word-liar"
                            ? "의심 +1"
                            : "PLAY"}
      </span>
      <span className={styles.coverDot} />
    </div>
  );
}
