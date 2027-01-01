import type { CatalogGameId } from "@/domain/game-catalog";

// Include the artwork revision in both the Next image cache key and the shared card URL.
export const gameCoverRevisions: Partial<Record<CatalogGameId, string>> = {
  "ice-brawl": "f5c498ca",
  witness: "906c9a7e",
  "secret-mission": "37b13d82",
  foley: "90ccbedc",
};

export function gameCoverSrc(game: CatalogGameId) {
  const revision = gameCoverRevisions[game];
  return `/images/game-covers/${game}.webp${revision ? "?v=" + revision : ""}`;
}
