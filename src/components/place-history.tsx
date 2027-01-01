"use client";
import { formatNumber } from "@/lib/ui-format";
import { LoadingSkeleton } from "./ui/loading-skeleton";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { loginHref } from "@/domain/login-return";

import Link from "next/link";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { BookOpenCheck, CalendarDays, Lightbulb, MapPin, Search } from "lucide-react";
import { CATEGORIES, type CategorySlug } from "@/domain/categories";
import {
  placeHistoryQuerySchema,
  type PlaceHistoryPage,
  type PlaceHistoryQuery,
} from "@/domain/place-history";
import { appRequest, RequestError } from "@/lib/api-client";
import { ParticipationShell } from "./participation-shell";
import { RecordCard, RecordPagination, recordDate } from "./record-list";

export function PlaceHistoryLogin({ placeId }: { placeId: string }) {
  return (
    <ParticipationShell>
      <section className="record-page record-empty place-history-page">
        <MapPin size={30} aria-hidden="true" />
        <h1>장소 기록</h1>
        <p>로그인하면 회원에게 공개된 완료 행사와 장소 운영 팁을 볼 수 있어요.</p>
        <Link className="participation-primary" href={loginHref("/places/" + placeId)}>
          로그인하고 장소 기록 보기
        </Link>
        <Link className="record-backlink" href="/map">
          이벤트 맵으로 돌아가기
        </Link>
      </section>
    </ParticipationShell>
  );
}
export function PlaceHistoryUnavailable({ message }: { message: string }) {
  return (
    <ParticipationShell>
      <section className="record-page record-empty place-history-page">
        <MapPin size={30} aria-hidden="true" />
        <h1>장소 기록을 확인할 수 없어요</h1>
        <p role="alert">{message}</p>
        <Link className="participation-secondary" href="/map">
          이벤트 맵으로 돌아가기
        </Link>
      </section>
    </ParticipationShell>
  );
}
export function PlaceHistory({
  initial,
  initialFilters,
}: {
  initial: PlaceHistoryPage;
  initialFilters: PlaceHistoryQuery;
}) {
  const placeId = initial.venue.id;
  const [data, setData] = useState<PlaceHistoryPage | null>(initial);
  const [filters, applyFilters] = useState(initialFilters);
  const [q, setQ] = useState(initialFilters.q);
  const [category, setCategory] = useState<CategorySlug | "">(initialFilters.category ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [needsLogin, setNeedsLogin] = useState(false);
  const [revision, setRevision] = useState(0);
  const sequence = useRef(0);
  function setFilters(change: (previous: PlaceHistoryQuery) => PlaceHistoryQuery) {
    const next = change(filters);
    const url = new URL(window.location.href);
    for (const [key, value] of Object.entries(next)) {
      if (!value || (key === "page" && value === 1) || (key === "tab" && value === "records"))
        url.searchParams.delete(key);
      else url.searchParams.set(key, String(value));
    }
    if (url.href !== window.location.href) window.history.pushState(null, "", url);
    applyFilters(next);
  }
  useEffect(() => {
    function restore() {
      const params = new URL(window.location.href).searchParams;
      const result = placeHistoryQuerySchema.safeParse({
        q: params.get("q") ?? "",
        category: params.get("category") || undefined,
        tab: params.get("tab") ?? "records",
        page: params.get("page") ?? "1",
      });
      const next = result.success ? result.data : initialFilters;
      setQ(next.q);
      setCategory(next.category ?? "");
      applyFilters(next);
    }
    window.addEventListener("popstate", restore);
    return () => window.removeEventListener("popstate", restore);
  }, [initialFilters]);
  useEffect(() => {
    if (revision === 0 && filters === initialFilters) return;
    const controller = new AbortController();
    const token = ++sequence.current;
    const params = new URLSearchParams({
      q: filters.q,
      tab: filters.tab,
      page: String(filters.page),
    });
    if (filters.category) params.set("category", filters.category);
    setBusy(true);
    setError("");
    appRequest<PlaceHistoryPage>(
      "/api/places/" + placeId + "/history?" + params,
      "GET",
      undefined,
      controller.signal,
    )
      .then((next) => {
        if (!controller.signal.aborted && token === sequence.current) setData(next);
      })
      .catch((cause) => {
        if (controller.signal.aborted || token !== sequence.current) return;
        setData(null);
        if (cause instanceof RequestError && cause.code === "UNAUTHENTICATED") setNeedsLogin(true);
        setError(cause instanceof Error ? cause.message : "장소 기록을 불러오지 못했어요.");
      })
      .finally(() => {
        if (!controller.signal.aborted && token === sequence.current) setBusy(false);
      });
    return () => controller.abort();
  }, [filters, initialFilters, placeId, revision]);
  function submit(event: FormEvent) {
    event.preventDefault();
    setFilters((before) => ({ ...before, q: q.trim(), category: category || undefined, page: 1 }));
  }
  if (needsLogin) return <PlaceHistoryLogin placeId={placeId} />;
  return (
    <ParticipationShell>
      <div className="record-page place-history-page">
        <Link className="record-backlink" href="/map">
          <ArrowLeft size={14} aria-hidden="true" /> 이벤트 맵
        </Link>
        {error && (
          <section className="record-panel">
            <p className="participation-error" role="alert">
              {error}
            </p>
            <button
              className="participation-secondary"
              disabled={busy}
              onClick={() => setRevision((before) => before + 1)}
            >
              다시 불러오기
            </button>
          </section>
        )}
        {data && (
          <>
            <header className="record-heading place-history-heading">
              <div>
                <h1>{data.venue.name}</h1>
                <p className="place-history-address">
                  <MapPin size={14} aria-hidden="true" />
                  {data.venue.address}
                </p>
              </div>
              <div className="record-heading-actions">
                <Link
                  className="participation-secondary"
                  href={`/map?place=${placeId}&lat=${data.venue.latitude}&lng=${data.venue.longitude}`}
                >
                  지도에서 보기
                </Link>
                <Link className="participation-primary" href={`/lightning?venue=${placeId}&open=1`}>
                  여기서 번개 열기
                </Link>
              </div>
            </header>
            <section
              className="record-panel place-current-summary"
              aria-label="현재 공유 장소 정보"
            >
              <div className="event-meta">
                <span className="place-fact">
                  {CATEGORIES.find((item) => item.slug === data.venue.categorySlug)?.name}
                </span>
                <span className="place-fact">
                  {{ indoor: "실내", outdoor: "야외", mixed: "실내외" }[data.venue.spaceType]}
                </span>
                <span className="place-fact">{data.venue.isFree ? "무료 공간" : "유료 공간"}</span>
                {data.venue.capacity && (
                  <span className="place-fact">정원 {formatNumber(data.venue.capacity)}명</span>
                )}
              </div>
              <p className="record-note place-summary-description">{data.venue.description}</p>
              {data.venue.feeNote && (
                <p className="record-note place-summary-description">
                  이용 요금 {data.venue.feeNote}
                </p>
              )}
              <small>
                장소 정보 버전 {formatNumber(data.venue.version)}. 행사 기록에는 당시 정보가
                남습니다.
              </small>
            </section>
            <div className="record-stat-grid" aria-label="회원에게 공개된 행사 기록 통계">
              <div>
                <span>완료 행사 기록</span>
                <strong>{formatNumber(data.stats.completedEvents)}회</strong>
              </div>
              <div>
                <span>참가 확인</span>
                <strong>{formatNumber(data.stats.attended)}명</strong>
              </div>
              <div>
                <span>QR 입장 확인</span>
                <strong>{formatNumber(data.stats.qrAttended)}명</strong>
              </div>
              <div>
                <span>담당자 참가 확인</span>
                <strong>{formatNumber(data.stats.managerAttended)}명</strong>
              </div>
            </div>
            <p className="record-note place-history-stat-note">
              회원에게 공개된 기록만 집계합니다. 같은 사람이 여러 행사에 참여하면 행사별로
              계산합니다.
            </p>
            <nav className="record-tabs ui-segments" aria-label="장소 기록 종류">
              <button
                type="button"
                aria-current={filters.tab === "records" ? "page" : undefined}
                disabled={busy}
                onClick={() => setFilters((before) => ({ ...before, tab: "records", page: 1 }))}
              >
                <BookOpenCheck size={15} aria-hidden="true" />
                완료 행사
              </button>
              <button
                type="button"
                aria-current={filters.tab === "tips" ? "page" : undefined}
                disabled={busy}
                onClick={() => setFilters((before) => ({ ...before, tab: "tips", page: 1 }))}
              >
                <Lightbulb size={15} aria-hidden="true" />
                운영 팁 {formatNumber(data.stats.tips)}
              </button>
            </nav>
            <form className="record-filters" onSubmit={submit}>
              <label>
                행사 제목이나 운영 팁 검색
                <input
                  type="search"
                  value={q}
                  maxLength={100}
                  disabled={busy}
                  onChange={(event) => setQ(event.target.value)}
                  placeholder="이 장소의 행사 경험을 찾아보세요"
                />
              </label>
              <label>
                카테고리
                <select
                  value={category}
                  disabled={busy}
                  onChange={(event) => setCategory(event.target.value as CategorySlug | "")}
                >
                  <option value="">전체</option>
                  {CATEGORIES.filter((item) => item.sortOrder < 9).map((item) => (
                    <option key={item.slug} value={item.slug}>
                      {item.name}
                    </option>
                  ))}
                </select>
              </label>
              <button className="participation-secondary" disabled={busy}>
                <Search size={15} aria-hidden="true" />
                검색
              </button>
            </form>
            <section aria-live="polite" aria-busy={busy}>
              {busy ? (
                <LoadingSkeleton rows={3} label="장소 기록을 불러오고 있어요." />
              ) : (
                <>
                  <p className="record-note place-history-result-count">
                    {filters.tab === "tips" ? "장소 운영 팁" : "완료 행사 기록"}{" "}
                    {formatNumber(data.total)}개
                  </p>
                  {!data.items.length ? (
                    <div className="record-empty">
                      <BookOpenCheck size={28} aria-hidden="true" />
                      <h2>
                        {filters.tab === "tips"
                          ? "아직 공개된 운영 팁이 없어요"
                          : "아직 공개된 완료 행사 기록이 없어요"}
                      </h2>
                      <p>
                        {filters.q || filters.category
                          ? "검색어나 카테고리를 바꿔 확인해보세요."
                          : "이 장소를 사용한 행사가 완료되고 회고가 회원에게 공개되면 여기에 모여요."}
                      </p>
                    </div>
                  ) : filters.tab === "records" ? (
                    <ul className="record-list">
                      {data.items.map((item) => (
                        <RecordCard key={item.record.postId} item={item.record} />
                      ))}
                    </ul>
                  ) : (
                    <div className="place-tip-grid">
                      {data.items.map((item) => (
                        <article className="ui-row place-tip-card" key={item.record.postId}>
                          <Link className="ui-row-link" href={"/records/" + item.record.postId}>
                            <h2>
                              <Lightbulb size={12} aria-hidden="true" /> {item.record.title}{" "}
                              <ArrowRight size={14} aria-hidden="true" />
                            </h2>
                          </Link>
                          <div className="record-meta">
                            <span>
                              <CalendarDays size={13} aria-hidden="true" />
                              {recordDate(item.record.endsAt)}
                            </span>
                            <span>
                              {CATEGORIES.find((row) => row.slug === item.record.category)?.name}
                            </span>
                          </div>
                          <p className="place-tip-text place-tip-excerpt">{item.venueTips}</p>
                          <small>
                            행사 당시 {item.venue.name} 버전 {formatNumber(item.venue.version)}
                          </small>
                        </article>
                      ))}
                    </div>
                  )}
                </>
              )}
              <RecordPagination
                page={data.page}
                hasMore={data.hasMore}
                busy={busy}
                onChange={(page) => setFilters((before) => ({ ...before, page }))}
              />
            </section>
          </>
        )}
      </div>
    </ParticipationShell>
  );
}
