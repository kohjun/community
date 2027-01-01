import Image from "next/image";
import type { CatalogGameId } from "@/domain/game-catalog";
import { gameCoverSrc } from "@/lib/game-cover-src";
import styles from "./game-catalog.module.css";

const cardSizes =
  "(max-width: 390px) 100vw, (max-width: 720px) 50vw, (max-width: 960px) 33vw, (max-width: 1280px) 25vw, 310px";
const detailSizes = "(max-width: 700px) 100vw, (max-width: 1280px) 50vw, 610px";

export function GameCover({
  game,
  large = false,
  eager = large,
}: {
  game: CatalogGameId;
  large?: boolean;
  eager?: boolean;
}) {
  return (
    <div
      className={`${styles.cover} ${large ? styles.largeCover : ""}`}
      data-game={game}
      aria-hidden="true"
    >
      <Image
        src={gameCoverSrc(game)}
        alt=""
        fill
        className={styles.coverImage}
        sizes={large ? detailSizes : eager ? cardSizes : `auto, ${cardSizes}`}
        loading={eager ? "eager" : "lazy"}
        fetchPriority={eager ? "high" : undefined}
      />
    </div>
  );
}
