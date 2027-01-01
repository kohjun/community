import { formatDateTime } from "./ui-format";
import type { CrewPage } from "../domain/crew";
export function appendCrewPage<T extends { id: string }>(
  current: CrewPage<T>,
  next: CrewPage<T>,
): CrewPage<T> {
  if (next.page <= current.page) return current;
  return {
    ...next,
    items: [...new Map([...current.items, ...next.items].map((item) => [item.id, item])).values()],
  };
}
export function crewDate(value: string | null): string {
  return formatDateTime(value) || "일정 미정";
}
