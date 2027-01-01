"use client";
import { loginHref } from "@/domain/login-return";
import { useRouter } from "next/navigation";
import { useAdSenseContentGuard } from "./adsense-provider";
import type { FeedQuery } from "@/domain/community";
import { communityLocation } from "@/domain/community-location";
import { topicForSlug, type TopicSlug } from "@/domain/topics";
import type { PopularPeriod } from "@/domain/community-time";
import { notifyPushOnboardingMoment } from "@/lib/push-onboarding-events";

import { Fragment, useEffect, useRef, useState } from "react";
import {
  Check,
  ArrowRight,
  BellRing,
  Bookmark,
  Grid2X2,
  Home,
  List,
  Pencil,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import Link from "next/link";
import { postPath } from "@/domain/post-sharing";
import dynamic from "next/dynamic";
import { HomeSections } from "./home-sections";
import { ExampleGallery } from "./example-gallery";
import { CATEGORY_ICONS } from "./category-icons";
import { CommunityCategoryMenu } from "./community-category-menu";
import { useAudience } from "@/lib/audience";
import { homeRecruitments } from "@/domain/home-discovery";
import { HotStories } from "./home-stage";
import { HomeHero } from "./home-hero";
import { RecruitmentTypeDialog } from "./recruitment-type-dialog";
import {
  EVENT_COMPOSE_HREF,
  EVENT_RECRUITMENTS_HREF,
  LIGHTNING_COMPOSE_HREF,
  MEETUP_TYPE_LABELS,
  type MeetupType,
} from "@/domain/meetup-types";
import { OPEN_EVENT_COMPOSE_EVENT } from "@/lib/recruit-compose-events";
import { SiteHeader } from "./site-header";
import { SiteFooter } from "./site-footer";
import { DynamicHeaderSearch } from "./dynamic-search-box";
import { useMediaQuery } from "@/lib/use-media-query";
import { AdSlot } from "./ad-slot";
import { CommunitySort } from "./community-sort";
import type { GeoCoordinates } from "@/lib/use-location";
import {
  DEFAULT_DISCOVERY_FILTERS,
  EventDiscoveryButton,
  EventDiscoveryChips,
  EventDiscoveryDialog,
  hasDiscoveryFilters,
  type EventDiscoveryFilters,
} from "./event-discovery";
import { CommunityPostRow } from "./community-post-row";
import { CommunityRecruitmentCard } from "./community-recruitment-card";
import { CommunityPagination } from "./community-pagination";
import { BOARD_TOPICS } from "@/domain/boards";
import { formatDateTime, formatNumber } from "@/lib/ui-format";
import { LoadingSkeleton } from "@/components/ui/loading-skeleton";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { CATEGORIES, type CategorySlug } from "@/domain/categories";
import type { CommunitySnapshot } from "@/domain/community";
import { DISCUSSION_TYPES, DISCUSSION_LABELS } from "@/domain/discussions";
import { useCommunity } from "@/lib/use-community";
import { cn } from "@/lib/utils";
import {
  readRecruitmentLayout,
  writeRecruitmentLayout,
  type RecruitmentLayout,
} from "@/lib/recruitment-layout";

const WriteDialog = dynamic(() => import("./write-dialog").then((module) => module.WriteDialog), {
  ssr: false,
});

const icons = CATEGORY_ICONS;
const kinds = ["전체", "이야기", "모집", "투표"] as const;
const storyKinds = ["전체", "이야기", "질문", "투표"] as const;
type View = "home" | "stories" | "popular" | "bookmarks" | "mine";
type Sheet = "categories" | "guide" | null;
function discoveryFromQuery(query: FeedQuery): EventDiscoveryFilters {
  return {
    ...DEFAULT_DISCOVERY_FILTERS,
    meetupType: query.meetupType ?? "all",
    eventOnly: query.eventOnly ?? false,
    availableOnly: query.availableOnly ?? false,
    fromDate: query.fromDate ?? "",
    toDate: query.toDate ?? "",
    minPriceKRW: query.minPriceKRW ?? null,
    maxPriceKRW: query.maxPriceKRW ?? null,
  };
}
const label = (category: CategorySlug) => CATEGORIES.find((item) => item.slug === category)!.name;

export function SliperCommunity({
  initialState,
  initialView = "home",
  initialQuery = {},
  initialComposeTopic,
  initialComposeKind,
}: {
  initialState: CommunitySnapshot;
  initialView?: "home" | "stories";
  initialQuery?: FeedQuery;
  initialComposeTopic?: TopicSlug;
  initialComposeKind?: "모집" | "투표";
}) {
  const router = useRouter();
  const storyBoard = initialView === "stories";
  const meetupBoard = initialQuery.meetupType;
  function startWriting() {
    if (!store.canWrite) {
      router.push(
        loginHref(window.location.pathname + window.location.search + window.location.hash),
      );
      return;
    }
    setWriting(true);
  }
  const [view, setView] = useState<View>(
    initialQuery.view && initialQuery.view !== "home" ? initialQuery.view : initialView,
  );
  const [category, setCategory] = useState<CategorySlug | "all">(initialQuery.category ?? "all");
  const [kind, setKind] = useState<(typeof kinds)[number]>(
    initialQuery.kind === "후기" ? "이야기" : (initialQuery.kind ?? "전체"),
  );
  const [recruitmentLayout, setRecruitmentLayout] = useState<RecruitmentLayout>("list");
  useEffect(() => {
    setRecruitmentLayout(readRecruitmentLayout());
  }, []);
  const [sort, setSort] = useState<"latest" | "popular" | "nearest">(initialQuery.sort ?? "latest");
  const [period, setPeriod] = useState<PopularPeriod>(initialQuery.period ?? "today");
  const [rankingAt, setRankingAt] = useState<string | undefined>(
    initialQuery.rankingAt ?? initialState.rankingAt,
  );
  const [discovery, setDiscovery] = useState(() => discoveryFromQuery(initialQuery));
  const [discoveryOpen, setDiscoveryOpen] = useState(false);
  const [sortCoordinates, setSortCoordinates] = useState<GeoCoordinates | null>(null);
  const [query, setQuery] = useState(initialQuery.search ?? "");
  const [discussionType, setDiscussionType] = useState<FeedQuery["discussionType"]>(
    initialQuery.discussionType,
  );
  const [focus, setFocus] = useState<FeedQuery["focus"]>(initialQuery.focus ?? "all");
  const [topic, setTopic] = useState(initialQuery.topic ?? "");
  const [tag, setTag] = useState(initialQuery.tag ?? "");
  const [sheet, setSheet] = useState<Sheet>(null);
  const [composeTopic, setComposeTopic] = useState(initialComposeTopic ?? null);
  const [writing, setWriting] = useState(
    (!!initialComposeTopic || !!initialComposeKind) && initialState.canWrite,
  );
  const [composeKind, setComposeKind] = useState<"모집" | "투표" | null>(
    initialComposeKind ?? null,
  );
  const [choosingRecruitment, setChoosingRecruitment] = useState(false);
  const [audience] = useAudience();
  const wide = useMediaQuery("(min-width: 1080px)");
  useEffect(() => {
    if (!initialComposeTopic) return;
    const url = new URL(window.location.href);
    url.searchParams.delete("composeTopic");
    window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
  }, [initialComposeTopic]);
  useEffect(() => {
    if (!initialComposeKind) return;
    if (initialState.canWrite) {
      setComposeKind(initialComposeKind);
      setWriting(true);
    }
    const url = new URL(window.location.href);
    url.searchParams.delete("compose");
    window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
  }, [initialComposeKind, initialState.canWrite]);
  const openEventComposeRef = useRef<() => void>(() => {});
  useEffect(() => {
    const onOpenEventCompose = (event: Event) => {
      event.preventDefault();
      openEventComposeRef.current();
    };
    window.addEventListener(OPEN_EVENT_COMPOSE_EVENT, onOpenEventCompose);
    return () => window.removeEventListener(OPEN_EVENT_COMPOSE_EVENT, onOpenEventCompose);
  }, []);
  function changeWriting(open: boolean) {
    setWriting(open);
    if (!open) {
      setComposeTopic(null);
      setComposeKind(null);
    }
  }
  const store = useCommunity(
    initialState,
    {
      board: storyBoard ? "stories" : undefined,
      category: category === "all" ? undefined : category,
      kind: kind === "전체" ? undefined : kind,
      search: query || undefined,
      discussionType,
      focus,
      topic: topic || undefined,
      tag: tag || undefined,
      view: view === "stories" ? "home" : view,
      sort,
      period,
      rankingAt: sort === "popular" && period !== "all" ? rankingAt : undefined,
      eventOnly: discovery.eventOnly || undefined,
      meetupType:
        meetupBoard ?? (discovery.meetupType === "all" ? undefined : discovery.meetupType),
      latitude: (sort === "nearest" ? sortCoordinates : discovery.coordinates)?.latitude,
      longitude: (sort === "nearest" ? sortCoordinates : discovery.coordinates)?.longitude,
      radiusKm: discovery.radiusKm ?? undefined,
      fromDate: discovery.fromDate || undefined,
      toDate: discovery.toDate || undefined,
      minPriceKRW: discovery.minPriceKRW ?? undefined,
      maxPriceKRW: discovery.maxPriceKRW ?? undefined,
      availableOnly: discovery.availableOnly || undefined,
    },
    {
      onRankingAnchor: setRankingAt,
      initialQuery: {
        ...initialQuery,
        rankingAt: initialState.rankingAt ?? initialQuery.rankingAt,
      },
    },
  );
  const feedRef = useRef<HTMLElement>(null);
  const [feedVisible, setFeedVisible] = useState(false);
  useEffect(() => {
    const element = feedRef.current;
    if (!element) return;
    const observer = new IntersectionObserver(
      ([entry]) => setFeedVisible(!!entry?.isIntersecting),
      { rootMargin: "0px 0px -90px 0px" },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const restore = () => {
      const state = communityLocation(
        new URLSearchParams(window.location.search),
        window.location.pathname === "/stories",
        // The server validates anchors; device clocks must not discard a valid history window.
        Number.POSITIVE_INFINITY,
      );
      setCategory(state.category ?? "all");
      setKind(state.kind === "후기" ? "이야기" : (state.kind ?? "전체"));
      setSort(state.sort ?? "latest");
      setPeriod(state.period ?? "today");
      setRankingAt(state.rankingAt);
      setView(
        state.view && state.view !== "home"
          ? state.view
          : window.location.pathname === "/stories"
            ? "stories"
            : "home",
      );
      setQuery(state.search ?? "");
      setDiscussionType(state.discussionType);
      setFocus(state.focus ?? "all");
      setTopic(state.topic ?? "");
      setTag(state.tag ?? "");
      setDiscovery(discoveryFromQuery(state));
    };
    window.addEventListener("popstate", restore);
    return () => window.removeEventListener("popstate", restore);
  }, []);
  useEffect(() => {
    const params = new URLSearchParams(window.location.search),
      post = params.get("post");

    // Listing parameters are initialized by the server and restored from history.
    if (!writing && post && /^[0-9a-f-]{36}$/i.test(post)) {
      router.replace("/posts/" + post.toLowerCase());
    }
    if (initialState.canWrite)
      void fetch("/api/community/me/visit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      }).catch(() => {});
  }, []);
  const activeFilters = meetupBoard
    ? { ...discovery, eventOnly: false, meetupType: "all" as const }
    : discovery;
  const discoveryActive = hasDiscoveryFilters(activeFilters);
  const isHome =
    !storyBoard &&
    view === "home" &&
    category === "all" &&
    kind === "전체" &&
    !query &&
    !discussionType &&
    focus === "all" &&
    !topic &&
    !tag &&
    !discoveryActive;

  const filtered = store.feedPosts;
  const canResetFeed =
    category !== "all" ||
    kind !== (meetupBoard ? "모집" : "전체") ||
    !!query ||
    !!discussionType ||
    focus !== "all" ||
    !!topic ||
    !!tag ||
    sort !== "latest" ||
    discoveryActive;
  const advertisingBlocked =
    view === "mine" ||
    view === "bookmarks" ||
    writing ||
    !!sheet ||
    discoveryOpen ||
    filtered.length === 0;
  useAdSenseContentGuard(advertisingBlocked);
  const recruitmentCards = kind === "모집" && recruitmentLayout === "card";
  const questionTab = storyBoard && kind === "이야기" && discussionType === "question";
  function writeForBoard() {
    if (meetupBoard === "lightning") {
      router.push(LIGHTNING_COMPOSE_HREF);
      return;
    }
    setComposeKind(
      meetupBoard === "event" ? "모집" : storyBoard && kind === "투표" ? "투표" : null,
    );
    startWriting();
  }
  function changeRecruitmentLayout(layout: RecruitmentLayout) {
    setRecruitmentLayout(layout);
    writeRecruitmentLayout(layout);
  }
  function chooseCategory(value: CategorySlug | "all") {
    setCategory(value);
    setTopic("");
    setTag("");
    setView(storyBoard ? "stories" : "home");
    if (!storyBoard) {
      setKind(
        meetupBoard || (sort === "nearest" && sortCoordinates) || discovery.eventOnly
          ? "모집"
          : "전체",
      );
    }
    setSort((current) => (current === "nearest" && sortCoordinates ? "nearest" : "latest"));
    setQuery("");
    setSheet(null);
  }
  function resetDiscovery() {
    setDiscovery({ ...DEFAULT_DISCOVERY_FILTERS, meetupType: meetupBoard ?? "all" });
    setSort((current) => (current === "nearest" ? "latest" : current));
    setKind(meetupBoard ? "모집" : "전체");
  }
  function updateDiscovery(next: EventDiscoveryFilters) {
    setDiscovery({ ...next, meetupType: meetupBoard ?? next.meetupType });
    if (hasDiscoveryFilters(next)) {
      setFocus("all");
      setDiscussionType(undefined);
    }
    if (!next.eventOnly && sort !== "nearest")
      setKind(meetupBoard || next.meetupType !== "all" ? "모집" : "전체");
  }
  function navigate(value: View) {
    setView(value === "home" && storyBoard ? "stories" : value);
    setFocus("all");
    setDiscussionType(undefined);
    setDiscovery({ ...DEFAULT_DISCOVERY_FILTERS, meetupType: meetupBoard ?? "all" });
    setTopic("");
    setTag("");
    setCategory("all");
    setKind(meetupBoard ? "모집" : "전체");
    setSort(value === "popular" ? "popular" : "latest");
    if (value === "popular") {
      setPeriod("today");
      setRankingAt(undefined);
    }
    setQuery("");
  }
  function openPost(post: { id: string }) {
    router.push(postPath(post.id));
  }
  async function savePost(id: string) {
    const wasSaved = store.bookmarked.includes(id);
    if (await store.toggleBookmark(id)) {
      if (!wasSaved) notifyPushOnboardingMoment("bookmark");
    }
  }

  const savedMeetups = view === "bookmarks" && kind === "모집";
  // Only the format filter is set: the list is simply 이벤트·행사 or 번개·모임, not a custom search.
  const discoveryOnlyMeetupType =
    discovery.meetupType !== "all" &&
    !hasDiscoveryFilters({ ...discovery, meetupType: "all", eventOnly: false });
  const heading =
    view === "stories"
      ? "이야기"
      : view === "bookmarks"
        ? savedMeetups
          ? "찜한 모임"
          : "북마크"
        : view === "mine"
          ? "내가 쓴 글"
          : view === "popular"
            ? "인기 이야기"
            : category !== "all"
              ? `${label(category)} 모임과 이야기`
              : query
                ? `‘${query}’ 검색 결과`
                : sort === "nearest"
                  ? "주변 모임"
                  : kind === "모집" && discoveryOnlyMeetupType
                    ? MEETUP_TYPE_LABELS[discovery.meetupType as MeetupType]
                    : discoveryActive
                      ? "모임 검색 결과"
                      : kind === "모집"
                        ? "모집 중인 모임"
                        : "커뮤니티";
  const feedTitle =
    view === "bookmarks"
      ? savedMeetups
        ? "찜한 모임"
        : "북마크"
      : view === "mine"
        ? "내가 쓴 글"
        : query
          ? "검색된 글"
          : kind === "모집"
            ? "모집글"
            : questionTab
              ? "질문"
              : kind === "이야기" || kind === "투표"
                ? kind
                : storyBoard
                  ? "전체 이야기"
                  : "최근 올라온 글";
  const recruitments = homeRecruitments(store.upcoming, store.featured, filtered);
  const homeLanding = isHome && view === "home";
  // The landing page carries its own sections, so the side rail is for list views only.
  const showRail = wide !== false && !homeLanding;
  const hotStories = store.hot ?? [];
  const hotStoryIds = new Set(hotStories.map((post) => post.id));
  const sectionStories = [
    ...hotStories,
    ...filtered.filter((post) => post.kind !== "모집" && !hotStoryIds.has(post.id)),
  ];
  function browseRecruitments() {
    router.push(EVENT_RECRUITMENTS_HREF);
  }
  openEventComposeRef.current = () => {
    if (!store.canWrite) {
      router.push(loginHref(EVENT_COMPOSE_HREF));
      return;
    }
    setChoosingRecruitment(false);
    setComposeKind("모집");
    setWriting(true);
  };
  function startHosting() {
    if (!store.canWrite) {
      startWriting();
      return;
    }
    setChoosingRecruitment(true);
  }
  function feedModule(index: number) {
    if (index === 5) return <AdSlot onCategory={chooseCategory} disabled={advertisingBlocked} />;
    return null;
  }

  return (
    <>
      <a className="skip-link" href="#main-content">
        본문으로 바로가기
      </a>
      <SiteHeader
        mobileSlogan={!storyBoard}
        activeSection={
          view === "stories"
            ? "stories"
            : kind === "모집" && discovery.meetupType === "event"
              ? "events"
              : "home"
        }
        search={
          <DynamicHeaderSearch
            value={query}
            ariaLabel="커뮤니티 검색"
            onChange={(next) => {
              setQuery(next);
              if (view !== "stories") setView("home");
            }}
            onSubmitQuery={() => {
              feedRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
            }}
          />
        }
      />

      <main
        className={cn("sl-page", homeLanding && "sl-page--home")}
        id="main-content"
        tabIndex={-1}
      >
        {homeLanding ? (
          <HomeHero audience={audience} onHost={startHosting} />
        ) : (
          <div className="sl-page-head">
            <h1>{heading}</h1>
          </div>
        )}
        {homeLanding && (
          <HomeSections
            audience={audience}
            stories={sectionStories}
            recruitments={recruitments}
            onOpen={openPost}
            onSave={savePost}
            bookmarked={store.bookmarked}
            busy={store.busy}
            canWrite={store.canWrite}
          />
        )}

        <div className={cn("sl-layout", homeLanding && "sl-layout--home", showRail && "has-rail")}>
          <div className="sl-feed">
            <section ref={feedRef} className="sl-feed__section" aria-labelledby="feed-title">
              <div className="sl-feed__head">
                <h2 id="feed-title">
                  {feedTitle}
                  <span className="sl-count">
                    {formatNumber(store.pagination?.totalItems ?? filtered.length)}
                  </span>
                </h2>
                <div className="sl-feed__tools">
                  {!storyBoard && (
                    <EventDiscoveryButton
                      active={discoveryActive}
                      onClick={() => setDiscoveryOpen(true)}
                    />
                  )}
                  <CommunitySort
                    value={sort}
                    allowNearest={!storyBoard}
                    coordinates={sortCoordinates}
                    contextKey={`${view}|${category}|${kind}|${query}|${focus}|${discussionType ?? ""}|${topic}|${tag}`}
                    onChange={(next, coordinates) => {
                      if (next === "nearest" && coordinates) {
                        setSortCoordinates(coordinates);
                        setKind("모집");
                        setFocus("all");
                        setDiscussionType(undefined);
                        setView((current) => (current === "stories" ? "stories" : "home"));
                      }
                      setSort(next);
                      if (next === "popular") setRankingAt(undefined);
                      if (view === "popular") setView(storyBoard ? "stories" : "home");
                    }}
                  />
                  <button
                    type="button"
                    className={cn(
                      "sl-button sl-feed__write",
                      (!homeLanding || audience !== "host") && "sl-button--primary",
                    )}
                    disabled={store.busy}
                    onClick={writeForBoard}
                  >
                    <Pencil size={15} aria-hidden="true" />
                    {meetupBoard ? "모집글 쓰기" : "글쓰기"}
                  </button>
                </div>
              </div>

              <div className="sl-tabs">
                {!meetupBoard && (
                  <div className="ui-segments" role="group" aria-label="글 유형">
                    {(storyBoard ? storyKinds : kinds).map((value) => (
                      <button
                        key={value}
                        type="button"
                        aria-pressed={(questionTab ? "질문" : kind) === value}
                        onClick={() => {
                          if (value === "모집" && !meetupBoard && !discoveryActive) {
                            browseRecruitments();
                            return;
                          }
                          setKind(value === "질문" ? "이야기" : value);
                          setDiscussionType(value === "질문" ? "question" : undefined);
                          if (focus === "unanswered" || value === "질문" || value === "투표")
                            setFocus("all");
                          if (value !== "모집" && sort === "nearest") setSort("latest");
                          if (value !== "모집" && discoveryActive) {
                            setDiscovery({ ...DEFAULT_DISCOVERY_FILTERS });
                          }
                        }}
                      >
                        {value}
                      </button>
                    ))}
                  </div>
                )}
                {kind === "모집" && (
                  <div
                    className="sl-layout-switch ui-segments"
                    data-segment-size="content"
                    role="group"
                    aria-label="모집글 보기 방식"
                  >
                    <button
                      type="button"
                      aria-pressed={recruitmentLayout === "list"}
                      aria-label="목록형"
                      title="목록형"
                      onClick={() => changeRecruitmentLayout("list")}
                    >
                      <List size={16} aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      aria-pressed={recruitmentLayout === "card"}
                      aria-label="카드형"
                      title="카드형"
                      onClick={() => changeRecruitmentLayout("card")}
                    >
                      <Grid2X2 size={16} aria-hidden="true" />
                    </button>
                  </div>
                )}
              </div>
              {kind === "모집" && (
                <p className="sl-feed__note sl-feed__note--saved">
                  <Link href="/discover/saved">
                    <BellRing size={14} aria-hidden="true" />
                    모집 알림 설정
                  </Link>
                </p>
              )}

              {/* Categories belong to 이야기; elsewhere the menu only stays to clear a linked filter. */}
              {(storyBoard || category !== "all") && (
                <CommunityCategoryMenu category={category} onSelect={chooseCategory} />
              )}

              {category in BOARD_TOPICS && (
                <div className="sl-subfilter ui-segments" role="group" aria-label="세부 주제">
                  <button aria-pressed={!topic} onClick={() => setTopic("")}>
                    모든 주제
                  </button>
                  {BOARD_TOPICS[category as keyof typeof BOARD_TOPICS].map((value) => (
                    <button
                      key={value}
                      aria-pressed={topic === value}
                      onClick={() => setTopic(value)}
                    >
                      {value}
                    </button>
                  ))}
                </div>
              )}
              {questionTab && (
                <div className="sl-subfilter ui-segments" role="group" aria-label="질문 탐색">
                  <button
                    type="button"
                    aria-pressed={focus !== "unanswered"}
                    onClick={() => setFocus("all")}
                  >
                    모든 질문
                  </button>
                  <button
                    type="button"
                    aria-pressed={focus === "unanswered"}
                    onClick={() => {
                      setFocus("unanswered");
                      setSort("latest");
                    }}
                  >
                    답변 기다리는 질문
                  </button>
                </div>
              )}
              {kind === "이야기" && !questionTab && (
                <div className="sl-subfilter sl-discussions">
                  <div className="ui-segments" role="group" aria-label="이야기 탐색">
                    <button
                      aria-pressed={focus !== "unanswered" && !discussionType}
                      onClick={() => {
                        setFocus("all");
                        setDiscussionType(undefined);
                      }}
                    >
                      모든 이야기
                    </button>
                    {DISCUSSION_TYPES.filter((value) => !storyBoard || value !== "question").map(
                      (value) => (
                        <button
                          key={value}
                          aria-pressed={discussionType === value && focus !== "unanswered"}
                          onClick={() => {
                            setDiscussionType(value);
                            if (focus === "unanswered") setFocus("all");
                          }}
                        >
                          {DISCUSSION_LABELS[value]}
                        </button>
                      ),
                    )}
                    {!storyBoard && (
                      <button
                        aria-pressed={focus === "unanswered"}
                        onClick={() => {
                          setFocus("unanswered");
                          setDiscussionType("question");
                          setSort("latest");
                        }}
                      >
                        답변 기다리는 질문
                      </button>
                    )}
                  </div>
                  <button
                    className="sl-interest-filter"
                    aria-pressed={focus === "interests"}
                    onClick={() => {
                      setFocus(focus === "interests" ? "all" : "interests");
                      if (focus !== "interests") setSort("latest");
                    }}
                  >
                    관심 글
                  </button>
                </div>
              )}
              {focus === "interests" && (
                <p className="sl-feed__note">
                  {store.interestFeed === "personalized" ? (
                    <>
                      <Check size={18} aria-hidden="true" /> 구독한 카테고리와 호스트의 글을
                      모았어요.
                    </>
                  ) : (
                    "아직 맞춤 관심 글이 없어 일반 글을 보여드려요."
                  )}{" "}
                  <Link
                    href={
                      store.canWrite
                        ? "/notifications#interests"
                        : loginHref("/stories?focus=interests")
                    }
                  >
                    {store.canWrite ? "관심사 설정" : "로그인하고 관심사 고르기"}
                  </Link>
                </p>
              )}
              {tag && (
                <button className="sl-active-tag" onClick={() => setTag("")}>
                  #{tag} <X size={13} />
                </button>
              )}
              <EventDiscoveryChips
                value={activeFilters}
                onChange={updateDiscovery}
                onReset={resetDiscovery}
                onEdit={() => {
                  setDiscoveryOpen(true);
                }}
              />
              {sort === "popular" && (
                <div className="sl-subfilter sl-period">
                  <div className="ui-segments" role="group" aria-label="인기 집계 기간">
                    {(
                      [
                        ["today", "오늘"],
                        ["week", "이번 주"],
                        ["month", "이번 달"],
                        ["all", "전체"],
                      ] as const
                    ).map(([value, label]) => (
                      <button
                        type="button"
                        key={value}
                        aria-pressed={period === value}
                        onClick={() => {
                          setPeriod(value);
                          setRankingAt(undefined);
                        }}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    className="sl-period__refresh"
                    onClick={() => {
                      if (period === "all" || rankingAt === undefined) store.retryFeed();
                      else setRankingAt(undefined);
                    }}
                  >
                    순위 새로고침
                  </button>
                  <p>
                    {period === "all"
                      ? "전체 기간에 받은 좋아요 순"
                      : (period === "today"
                          ? "한국 시간 오늘 0시"
                          : period === "month"
                            ? "한국 시간 이번 달 1일 0시"
                            : "한국 시간 이번 주 월요일 0시") + "부터 기준 시각까지 받은 좋아요 순"}
                    {period !== "all" && rankingAt
                      ? " (" + formatDateTime(rankingAt) + " 기준)"
                      : ""}
                  </p>
                </div>
              )}
              {query.trim() && (
                <p className="sl-feed__note">
                  <Link href={`/search?q=${encodeURIComponent(query.trim())}`}>
                    모든 게시판에서 검색
                  </Link>
                </p>
              )}
              {store.feedError && (
                <div className="community-feed-error" role="alert">
                  <p>{store.feedError}</p>
                  <Button
                    variant="outline"
                    disabled={store.loading || store.busy}
                    onClick={store.retryFeed}
                  >
                    다시 불러오기
                  </Button>
                </div>
              )}
              {store.loading && !filtered.length && <LoadingSkeleton label="글 불러오는 중" />}
              {meetupBoard === "event" &&
                view === "home" &&
                category === "all" &&
                !query &&
                !discoveryActive &&
                !store.loading &&
                !store.feedError &&
                (store.pagination?.page ?? 1) === 1 && <ExampleGallery kind="event" mobileSwipe />}
              {filtered.length ? (
                recruitmentCards ? (
                  <div className="recruitment-card-grid">
                    {filtered.map((post) => (
                      <CommunityRecruitmentCard
                        key={post.id}
                        post={post}
                        showImage
                        busy={store.busy}
                        canWrite={store.canWrite}
                        onOpen={() => openPost(post)}
                        onLike={() => store.toggleLike(post.id)}
                        onSave={() => savePost(post.id)}
                        onTag={setTag}
                      />
                    ))}
                  </div>
                ) : (
                  <div className="post-list sl-post-list">
                    {filtered.map((post, index) => (
                      <Fragment key={post.id}>
                        <CommunityPostRow
                          post={post}
                          busy={store.busy}
                          canWrite={store.canWrite}
                          onOpen={() => openPost(post)}
                          onLike={() => store.toggleLike(post.id)}
                          onSave={() => savePost(post.id)}
                          onTag={setTag}
                        />
                        {feedModule(index)}
                      </Fragment>
                    ))}
                  </div>
                )
              ) : store.loading || store.feedError ? null : (
                <div className="sl-empty">
                  <h3>
                    {view === "bookmarks"
                      ? savedMeetups
                        ? "찜한 모임이 아직 없어요"
                        : "아직 담아둔 글이 없어요"
                      : view === "mine"
                        ? "작성한 글이 없어요"
                        : canResetFeed
                          ? "조건에 맞는 글이 없어요"
                          : "아직 등록된 글이 없어요"}
                  </h3>
                  {(canResetFeed || view === "mine" || view === "bookmarks") && (
                    <Button
                      variant="outline"
                      onClick={() => {
                        if (view === "mine") writeForBoard();
                        else if (savedMeetups) browseRecruitments();
                        else navigate("home");
                      }}
                    >
                      {view === "mine"
                        ? "첫 글 쓰기"
                        : savedMeetups
                          ? "모임 둘러보기"
                          : meetupBoard
                            ? "전체 모임 보기"
                            : "전체 글 보기"}
                    </Button>
                  )}
                </div>
              )}
              {store.pagination && store.pagination.totalPages > 1 && (
                <CommunityPagination
                  pagination={store.pagination}
                  disabled={store.busy || store.loading}
                  onChange={(page) => {
                    store.changePage(page);
                    feedRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
                  }}
                />
              )}
            </section>
          </div>

          {showRail && (
            <aside className="sl-rail" aria-label="커뮤니티 소식">
              <HotStories
                posts={store.hot}
                onOpen={openPost}
                onAll={(selected) => {
                  navigate("popular");
                  setPeriod(selected);
                  setRankingAt(undefined);
                }}
              />
              <section className="sl-host-card" aria-labelledby="sl-host-title">
                <h2 id="sl-host-title">모임 개설</h2>
                <button type="button" className="sl-button" onClick={startHosting}>
                  모집글 올리기
                </button>
                <Link className="sl-text-link" href="/hosting-guide">
                  호스트 가이드 보기 <ArrowRight size={15} aria-hidden="true" />
                </Link>
              </section>
              <div className="sl-rail__links">
                <button type="button" onClick={() => navigate("bookmarks")}>
                  <Bookmark size={15} aria-hidden="true" />내 북마크
                </button>
                <button type="button" onClick={() => navigate("mine")}>
                  <Pencil size={15} aria-hidden="true" />
                  내가 쓴 글
                </button>
                <button type="button" onClick={() => setSheet("guide")}>
                  커뮤니티 가이드
                </button>
              </div>
            </aside>
          )}
        </div>
      </main>
      <SiteFooter />

      <Button
        className={cn("mobile-compose", !feedVisible && "is-away")}
        aria-label={store.canWrite ? "새 글 쓰기" : "로그인하고 글쓰기"}
        disabled={store.busy}
        onClick={writeForBoard}
      >
        <Pencil size={19} aria-hidden="true" />
        <span>{meetupBoard ? "모집글 쓰기" : "글쓰기"}</span>
      </Button>

      {!storyBoard && (
        <EventDiscoveryDialog
          open={discoveryOpen}
          onOpenChange={setDiscoveryOpen}
          value={discovery}
          category={category}
          fixedMeetupType={meetupBoard}
          onApply={(next, nextCategory) => {
            updateDiscovery(next);
            setCategory(nextCategory);
            setView("home");
            setKind("모집");
            setTopic("");
            setTag("");
            feedRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
          }}
        />
      )}

      <RecruitmentTypeDialog
        open={choosingRecruitment}
        onOpenChange={setChoosingRecruitment}
        onEvent={() => {
          setChoosingRecruitment(false);
          setComposeKind("모집");
          startWriting();
        }}
      />

      {writing && (
        <WriteDialog
          key="new"
          open={writing}
          onOpenChange={changeWriting}
          initialCategory={
            (composeTopic && topicForSlug(composeTopic)?.category) ||
            (category === "all" ? (composeKind === "모집" ? "party" : "general") : category)
          }
          initialKind={composeKind ?? "이야기"}
          initialDiscussionType={questionTab ? "question" : undefined}
          {...(composeTopic ? { initialTopic: composeTopic } : {})}
          post={null}
          upload={store.upload}
          onPublish={async (input) => {
            const saved = await store.addPost(input);
            if (!saved) return false;
            changeWriting(false);
            navigate("mine");
            return true;
          }}
        />
      )}

      <Dialog
        open={sheet !== null}
        onOpenChange={(open) => {
          if (!open) setSheet(null);
        }}
      >
        <DialogContent className="utility-dialog">
          <DialogTitle className="utility-title">
            {sheet === "categories" ? "카테고리 선택" : "커뮤니티 이용 안내"}
          </DialogTitle>
          <DialogDescription className="sr-only">
            {sheet === "categories" ? "선택한 카테고리의 글을 표시합니다." : "글과 모임 이용 방법"}
          </DialogDescription>
          {sheet === "categories" && (
            <div className="category-picker">
              <button onClick={() => chooseCategory("all")}>
                <Home />
                전체
              </button>
              {CATEGORIES.map((item) => {
                const Icon = icons[item.slug];
                return (
                  <button key={item.slug} onClick={() => chooseCategory(item.slug)}>
                    <Icon aria-hidden="true" />
                    {item.name}
                  </button>
                );
              })}
            </div>
          )}
          {sheet === "guide" && (
            <div className="guide-copy">
              <p>카테고리에서 원하는 모임과 글을 찾을 수 있어요.</p>
              <p>익명으로 글이나 댓글을 쓸 때도 서로 존중해주세요.</p>
              <p>예시 콘텐츠에는 실제로 참가할 수 없어요.</p>
            </div>
          )}
        </DialogContent>
      </Dialog>
      {store.error && (
        <div className="toast" role="alert">
          {store.error}
        </div>
      )}
    </>
  );
}
