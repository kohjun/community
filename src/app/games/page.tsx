import { GameRoomCreate } from "@/components/game-room-create";
import { readGameCatalog } from "@/domain/game-catalog";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = new URLSearchParams();
  for (const [name, value] of Object.entries(await searchParams)) {
    const first = Array.isArray(value) ? value[0] : value;
    if (first !== undefined) params.set(name, first);
  }
  return <GameRoomCreate initial={readGameCatalog(params)} />;
}
