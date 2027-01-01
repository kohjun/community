"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { LoadingSkeleton } from "@/components/ui/loading-skeleton";
import { formatDate, formatNumber } from "@/lib/ui-format";
import { Fragment, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  Award,
  BookOpenCheck,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Crown,
  MapPin,
  MessageSquareText,
  Search,
  Star,
  Trophy,
  Users,
  Zap,
} from "lucide-react";
import { loginHref } from "@/domain/login-return";
import { CATEGORIES, type CategorySlug } from "@/domain/categories";
import {
  RECORD_MEETUP_FILTERS,
  RECORD_SORTS,
  RECORD_SORT_LABELS,
  type RecordMeetupFilter,
  type RecordPage,
  type RecordSort,
  type RecordSummary,
} from "@/domain/records";
import { appRequest } from "@/lib/api-client";
import { useAdSenseContentGuard } from "./adsense-provider";
import { ParticipationShell } from "./participation-shell";

export const recordDate = (value: string | null) => (value ? formatDate(value) : "일정 미등록");
export const recordStatus = (status: RecordSummary["status"]) =>
  status === "published" ? "회원 공개" : status === "withdrawn" ? "공개 철회" : "기록 작성 중";

const MEETUP_FILTER_LABELS: Record<RecordMeetupFilter, string> = {
  all: "전체 모임",
  event: "행사",
  lightning: "번개",
};

function SortIcon({ sort }: { sort: RecordSort }) {
  switch (sort) {
    case "popular":
      return <Trophy size={14} aria-hidden="true" />;
    case "rating":
      return <Star size={14} aria-hidden="true" />;
    case "reviews":
      return <MessageSquareText size={14} aria-hidden="true" />;
    case "attended":
      return <Users size={14} aria-hidden="true" />;
    case "latest":
      return <Clock3 size={14} aria-hidden="true" />;
  }
}

function rankTier(rank: number, sort: RecordSort): "gold" | "silver" | "bronze" | "default" {
  if (sort === "latest") return "default";
  if (rank === 1) return "gold";
  if (rank === 2) return "silver";
  if (rank === 3) return "bronze";
  return "default";
}

export function RecordCard({ item, sort = "popular" }: { item: RecordSummary; sort?: RecordSort }) {
  const categoryName = CATEGORIES.find((c) => c.slug === item.category)?.name ?? "모임";
  const tier = rankTier(item.rank, sort);
  const showRank = sort !== "latest" && item.rank > 0;

  return (
    <li className="record-card">
      <Link href={"/records/" + item.postId} className="record-card__link ui-row">
        {item.coverImageSrc && (
          <div className="record-card__cover">
            <img src={item.coverImageSrc} alt="" loading="lazy" />
          </div>
        )}
        <div className="record-card__body">
          <div className="record-tags">
            {showRank && (
              <span className="record-rank-badge" data-tier={tier}>
                {tier === "gold" && <Crown size={13} aria-hidden="true" />}
                {(tier === "silver" || tier === "bronze") && <Award size={13} aria-hidden="true" />}
                {formatNumber(item.rank)}위
              </span>
            )}
            <span>{categoryName}</span>
            <span>
              {item.meetupType === "lightning" && <Zap size={11} aria-hidden="true" />}{" "}
              {MEETUP_FILTER_LABELS[item.meetupType]}
            </span>
            {item.canEdit && <span className="record-status">{recordStatus(item.status)}</span>}
          </div>
          <h3 className="record-card__title">{item.title}</h3>
          <div className="record-card__meta">
            <span>
              <CalendarDays size={13} aria-hidden="true" />
              {recordDate(item.endsAt ?? item.completedAt)}
            </span>
            {item.location && (
              <span>
                <MapPin size={13} aria-hidden="true" />
                {item.location}
              </span>
            )}
            <span>주최 {item.hostNickname}</span>
          </div>

          <div className="record-card__metrics">
            <div
              className={
                sort === "popular" || sort === "rating"
                  ? "record-metric-cell is-highlight"
                  : "record-metric-cell"
              }
            >
              <span className="record-metric-cell__value record-metric-cell__value--star">
                <Star
                  size={14}
                  fill={item.averageRating !== null ? "currentColor" : "none"}
                  aria-hidden="true"
                />
                <strong>{item.averageRating !== null ? item.averageRating.toFixed(1) : "—"}</strong>
              </span>
              <small>별점</small>
            </div>
            <div
              className={
                sort === "reviews" ? "record-metric-cell is-highlight" : "record-metric-cell"
              }
            >
              <span className="record-metric-cell__value">
                <strong>{formatNumber(item.reviewCount)}개</strong>
              </span>
              <small>참가 후기</small>
            </div>
            <div
              className={
                sort === "attended" ? "record-metric-cell is-highlight" : "record-metric-cell"
              }
            >
              <span className="record-metric-cell__value">
                <strong>{formatNumber(item.attended)}명</strong>
              </span>
              <small>참가 확인</small>
            </div>
          </div>
        </div>
      </Link>
    </li>
  );
}

export function RecordPagination({
  page,
  hasMore,
  busy = false,
  onChange,
}: {
  page: number;
  hasMore: boolean;
  busy?: boolean;
  onChange: (page: number) => void;
}) {
  return page > 1 || hasMore ? (
    <nav className="record-pagination" aria-label="기록 목록 페이지">
      <button
        disabled={busy || page === 1}
        onClick={() => onChange(page - 1)}
        aria-label="이전 페이지"
      >
        <ChevronLeft size={16} aria-hidden="true" />
      </button>
      {page > 1 && (
        <button disabled={busy} onClick={() => onChange(page - 1)}>
          {page - 1}
        </button>
      )}
      <button aria-current="page" disabled>
        {page}
      </button>
      {hasMore && (
        <button disabled={busy} onClick={() => onChange(page + 1)}>
          {page + 1}
        </button>
      )}
      <button
        disabled={busy || !hasMore}
        onClick={() => onChange(page + 1)}
        aria-label="다음 페이지"
      >
        <ChevronRight size={16} aria-hidden="true" />
      </button>
    </nav>
  ) : null;
}

export function RecordsLogin({
  returnTo = "/archive?tab=records",
  embedded = false,
}: {
  returnTo?: string;
  embedded?: boolean;
}) {
  useAdSenseContentGuard(true);
  const Shell = embedded ? Fragment : ParticipationShell;
  const Heading = embedded ? "h2" : "h1";
  return (
    <Shell>
      <section className="record-page record-empty workspace-record-login">
        <BookOpenCheck aria-hidden="true" size={30} />
        <Heading>행사 기록은 회원만 볼 수 있어요</Heading>
        <Link className="participation-primary" href={loginHref(returnTo)}>
          로그인하고 기록 보기
        </Link>
      </section>
    </Shell>
  );
}

export function RecordsList({
  libraryId,
  embedded = false,
}: { libraryId?: string; embedded?: boolean } = {}) {
  useAdSenseContentGuard(true);
  const Shell = embedded ? Fragment : ParticipationShell;
  const search = useSearchParams();
  const filters = useMemo(() => {
    const page = Number(search.get("page"));
    return {
      q: (search.get("q") ?? "").trim().slice(0, 100),
      category: CATEGORIES.find((entry) => entry.slug === search.get("category"))?.slug ?? "",
      meetupType: RECORD_MEETUP_FILTERS.find((type) => type === search.get("meetupType")) ?? "all",
      sort: RECORD_SORTS.find((sort) => sort === search.get("sort")) ?? "popular",
      mine: search.get("mine") === "1",
      page: Number.isInteger(page) && page > 0 && page <= 1000 ? page : 1,
    };
  }, [search]);

  function changeFilters(update: Partial<typeof filters>) {
    const next = { ...filters, page: 1, ...update };
    const url = new URL(window.location.href);
    const values = {
      q: next.q,
      category: next.category,
      meetupType: next.meetupType === "all" ? "" : next.meetupType,
      sort: next.sort === "popular" ? "" : next.sort,
      mine: next.mine ? "1" : "",
      page: next.page > 1 ? String(next.page) : "",
    };
    for (const [key, value] of Object.entries(values)) {
      if (value) url.searchParams.set(key, value);
      else url.searchParams.delete(key);
    }
    window.history.replaceState(null, "", url);
  }

  const [data, setData] = useState<RecordPage | null>(null),
    [busy, setBusy] = useState(true),
    [error, setError] = useState("");
  const sequence = useRef(0);
  useEffect(() => {
    const controller = new AbortController(),
      token = ++sequence.current;
    const params = new URLSearchParams({
      q: filters.q,
      mine: filters.mine ? "1" : "0",
      sort: filters.sort,
      meetupType: filters.meetupType,
      page: String(filters.page),
    });
    if (libraryId) params.set("libraryId", libraryId);
    if (filters.category) params.set("category", filters.category);
    setBusy(true);
    setError("");
    appRequest<RecordPage>("/api/records?" + params, "GET", undefined, controller.signal)
      .then((next) => {
        if (!controller.signal.aborted && token === sequence.current) setData(next);
      })
      .catch((cause) => {
        if (!controller.signal.aborted && token === sequence.current) {
          setData(null);
          setError(cause instanceof Error ? cause.message : "기록을 불러오지 못했어요.");
        }
      })
      .finally(() => {
        if (!controller.signal.aborted && token === sequence.current) setBusy(false);
      });
    return () => controller.abort();
  }, [filters, libraryId]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const term = new FormData(event.currentTarget).get("q");
    changeFilters({ q: String(term ?? "").trim() });
  }

  return (
    <Shell>
      <div className="record-page">
        <header className="record-heading">
          {embedded ? <h2 className="sr-only">행사 기록</h2> : <h1>행사 기록</h1>}
          <Link className="participation-secondary" href="/mypage?tab=events&view=hosting">
            내 행사 기록하기
          </Link>
        </header>
        {libraryId && (
          <p className="record-note">
            선택한 자료와 연결된 행사 기록이에요.{" "}
            <Link href="/archive?tab=records">모든 기록 보기</Link>
          </p>
        )}

        <div className="record-ranking-controls">
          <div className="record-sort-bar ui-segments" role="group" aria-label="행사 기록 정렬">
            {RECORD_SORTS.map((sortOption) => (
              <button
                key={sortOption}
                type="button"
                aria-pressed={filters.sort === sortOption}
                disabled={busy}
                onClick={() => changeFilters({ sort: sortOption })}
              >
                <SortIcon sort={sortOption} />
                {RECORD_SORT_LABELS[sortOption]}
              </button>
            ))}
          </div>
          <div className="record-meetup-bar ui-segments" role="group" aria-label="모임 유형 필터">
            {RECORD_MEETUP_FILTERS.map((typeOption) => (
              <button
                key={typeOption}
                type="button"
                aria-pressed={filters.meetupType === typeOption}
                disabled={busy}
                onClick={() => changeFilters({ meetupType: typeOption })}
              >
                {MEETUP_FILTER_LABELS[typeOption]}
              </button>
            ))}
          </div>
        </div>

        <form className="record-filters" onSubmit={submit}>
          <label>
            찾고 싶은 행사
            <input
              type="search"
              maxLength={100}
              placeholder="행사 이름으로 검색"
              key={filters.q}
              name="q"
              defaultValue={filters.q}
            />
          </label>
          <label>
            활동 분야
            <select
              value={filters.category}
              onChange={(e) => changeFilters({ category: e.target.value as CategorySlug | "" })}
            >
              <option value="">모든 분야</option>
              {CATEGORIES.map((c) => (
                <option key={c.slug} value={c.slug}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            보기
            <select
              value={filters.mine ? "mine" : "all"}
              onChange={(e) => changeFilters({ mine: e.target.value === "mine" })}
            >
              <option value="all">공개된 행사 기록</option>
              <option value="mine">내 행사와 작성 중인 기록</option>
            </select>
          </label>
          <button className="participation-primary" disabled={busy}>
            <Search size={15} aria-hidden="true" />
            기록 검색
          </button>
        </form>

        {error && (
          <p className="participation-error" role="alert">
            {error}
          </p>
        )}
        {busy && !data && <LoadingSkeleton label="행사 기록 불러오는 중" />}
        {data && (
          <>
            <div className="record-ranking-summary">
              <p className="record-results-count">행사 {formatNumber(data.total)}개</p>
              {data.sort === "popular" && (
                <span className="record-ranking-caption">
                  인기순은 별점, 후기 수와 참가 인원을 반영해요.
                </span>
              )}
            </div>
            {data.items.length > 0 ? (
              <ul className="record-card-grid">
                {data.items.map((item) => (
                  <RecordCard key={item.postId} item={item} sort={data.sort} />
                ))}
              </ul>
            ) : (
              <section className="record-empty">
                <BookOpenCheck aria-hidden="true" size={30} />
                <h2>조건에 맞는 행사 기록이 없어요</h2>
                <p>
                  {filters.mine
                    ? "담당하는 행사를 완료 확인하면 기록 초안이 만들어져요."
                    : "검색어나 필터를 바꿔보세요."}
                </p>
                <Link href="/mypage?tab=events&view=hosting" className="participation-secondary">
                  내 행사 확인
                </Link>
              </section>
            )}
            <RecordPagination
              page={data.page}
              hasMore={data.hasMore}
              busy={busy}
              onChange={(page) => changeFilters({ page })}
            />
          </>
        )}
      </div>
    </Shell>
  );
}
