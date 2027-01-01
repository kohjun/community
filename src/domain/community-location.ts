import { DISCUSSION_TYPES } from "./discussions";
import type { FeedQuery } from "./community";
import { CATEGORY_SLUGS } from "./categories";
import { z } from "zod";

const calendarDate = z.iso.date();
const price = z
  .string()
  .regex(/^\d{1,8}$/)
  .transform(Number)
  .pipe(z.number().int().max(10_000_000));

function publicEventFilters(params: URLSearchParams): FeedQuery {
  const from = calendarDate.safeParse(params.get("fromDate")).data;
  const to = calendarDate.safeParse(params.get("toDate")).data;
  const min = price.safeParse(params.get("minPriceKRW")).data;
  const max = price.safeParse(params.get("maxPriceKRW")).data;
  return {
    ...(params.get("eventOnly") === "true" ? { eventOnly: true } : {}),
    ...(params.get("availableOnly") === "true" ? { availableOnly: true } : {}),
    ...(from && (!to || from <= to) ? { fromDate: from } : {}),
    ...(to && (!from || from <= to) ? { toDate: to } : {}),
    ...(min !== undefined && (max === undefined || min <= max) ? { minPriceKRW: min } : {}),
    ...(max !== undefined && (min === undefined || min <= max) ? { maxPriceKRW: max } : {}),
  };
}

/** Shareable listing state; device coordinates are deliberately not persisted in URLs. */
export function communityLocation(
  params: URLSearchParams,
  stories = false,
  now = Date.now(),
): FeedQuery {
  const category = params.get("category"),
    kind = params.get("kind"),
    sort = params.get("sort"),
    period = params.get("period"),
    view = params.get("view");
  const at = params.get("rankingAt"),
    page = Number(params.get("page") ?? 1);
  const discussion = params.get("discussionType"),
    focus = params.get("focus"),
    meetupType = params.get("meetupType");
  const selectedKind =
    kind && ["모집", "이야기", "후기", "투표"].includes(kind)
      ? (kind as FeedQuery["kind"])
      : undefined;
  const eventType =
    !stories && (meetupType === "event" || meetupType === "lightning") ? meetupType : undefined;
  const discussionType =
    !eventType &&
    selectedKind !== "투표" &&
    discussion &&
    (DISCUSSION_TYPES as readonly string[]).includes(discussion)
      ? (discussion as FeedQuery["discussionType"])
      : undefined;
  return {
    ...(stories ? { board: "stories" as const } : publicEventFilters(params)),
    discussionType,
    focus:
      !eventType && (focus === "interests" || (focus === "unanswered" && selectedKind !== "투표"))
        ? focus
        : undefined,
    ...(category && (CATEGORY_SLUGS as readonly string[]).includes(category)
      ? { category: category as FeedQuery["category"] }
      : {}),
    kind: eventType
      ? "모집"
      : stories && (discussionType || (focus === "unanswered" && selectedKind !== "투표"))
        ? "이야기"
        : stories && selectedKind === "모집"
          ? undefined
          : stories && selectedKind === "후기"
            ? "이야기"
            : selectedKind,
    ...(eventType ? { meetupType: eventType } : {}),
    sort: sort === "popular" || (!sort && view === "popular") ? "popular" : "latest",
    period: period === "week" || period === "month" || period === "all" ? period : "today",
    ...(at &&
    /^\d{4}-\d{2}-\d{2}T/.test(at) &&
    Number.isFinite(Date.parse(at)) &&
    Date.parse(at) <= now
      ? { rankingAt: new Date(at).toISOString() }
      : {}),
    view: view === "popular" || view === "bookmarks" || view === "mine" ? view : "home",
    page: Number.isInteger(page) && page >= 1 && page <= 1000000 ? page : 1,
    search: params.get("search")?.slice(0, 100) || undefined,
    topic: params.get("topic")?.slice(0, 64) || undefined,
    tag: params.get("tag")?.slice(0, 24) || undefined,
    limit: 20,
  };
}
export function communityLocationUrl(current: string, query: FeedQuery, page: number) {
  const url = new URL(current);
  for (const key of ["latitude", "longitude", "radiusKm"]) url.searchParams.delete(key);
  for (const key of [
    "category",
    "kind",
    "sort",
    "period",
    "rankingAt",
    "view",
    "search",
    "topic",
    "discussionType",
    "focus",
    "tag",
    "meetupType",
    "eventOnly",
    "availableOnly",
    "fromDate",
    "toDate",
    "minPriceKRW",
    "maxPriceKRW",
  ] as const) {
    const value = query[key];
    if (value !== undefined) url.searchParams.set(key, String(value));
    else url.searchParams.delete(key);
  }
  url.searchParams.set("page", String(page));
  return url.pathname + url.search + url.hash;
}
