"use client";
import { MemberSwitch } from "./member-choice";
import { formatNumber } from "@/lib/ui-format";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { LoadingSkeleton } from "@/components/ui/loading-skeleton";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Award, BookOpen, CalendarDays, CheckCircle2, MapPin, Pin, Users } from "lucide-react";
import type { PortfolioEvent, PortfolioTab, PortfolioView } from "@/domain/portfolio";
import { portfolioPreferenceSchema, portfolioQuerySchema } from "@/domain/portfolio";
import { CATEGORIES } from "@/domain/categories";
import { PLAYER_ROLE_LABELS } from "@/domain/player";
import { appRequest, RequestError } from "@/lib/api-client";
import { RecordPagination, recordDate } from "./record-list";
const TAB_LABELS: Record<PortfolioTab, string> = {
  participation: "참가 경험",
  creation: "만든 행사",
  library: "만든 자료",
};
function PortfolioEventRow({
  item,
  isMe,
  selected,
  onFeature,
}: {
  item: PortfolioEvent;
  isMe: boolean;
  selected: boolean;
  onFeature: (item: PortfolioEvent) => void;
}) {
  return (
    <li className="record-list-item ui-row">
      <div className="record-list-item-main">
        <div className="record-tags">
          <span>{CATEGORIES.find((c) => c.slug === item.category)?.name}</span>
          {item.roles.map((role) => (
            <span key={role}>{role === "주최자" ? "주최 기록" : role + " 본인 수락"}</span>
          ))}
        </div>
        <Link className="ui-row-link" href={item.href}>
          <h3>{item.title}</h3>
        </Link>
        <div className="record-meta">
          <span>
            <CalendarDays aria-hidden="true" size={13} />
            {recordDate(item.endsAt)}
          </span>
          {item.location && (
            <span>
              <MapPin aria-hidden="true" size={13} />
              {item.location}
            </span>
          )}
          {item.participation && (
            <>
              <span>
                <CheckCircle2 aria-hidden="true" size={13} />
                {item.participation.evidence === "qr" ? "QR 입장 확인" : "담당자 참가 확인"}
              </span>
              {item.participation.outcome === "won" && (
                <span>
                  <Award aria-hidden="true" size={13} />
                  우승 담당자 확인
                </span>
              )}
              {item.participation.observedRole && (
                <span>{PLAYER_ROLE_LABELS[item.participation.observedRole]} 담당자 확인</span>
              )}
            </>
          )}
        </div>
      </div>
      {isMe && (
        <button
          type="button"
          className="participation-secondary ui-row-action"
          aria-pressed={selected}
          aria-label={item.title + (selected ? " 대표 활동에서 해제" : " 대표 활동으로 선택")}
          onClick={() => onFeature(item)}
        >
          <Pin aria-hidden="true" size={13} />
          {selected ? "대표 활동 해제" : "대표로 선택"}
        </button>
      )}
    </li>
  );
}
export function PlayerPortfolio({ publicId, isMe }: { publicId: string; isMe: boolean }) {
  const search = useSearchParams();
  const query = useMemo(() => {
    const result = portfolioQuerySchema.safeParse({
      tab: search.get("portfolio") ?? undefined,
      category: search.get("category") ?? undefined,
      year: search.get("year") ?? undefined,
      page: search.get("page") ?? undefined,
    });
    return result.success ? result.data : portfolioQuerySchema.parse({});
  }, [search]);

  function updateFilters(changes: Record<string, string>) {
    const url = new URL(window.location.href);
    url.searchParams.delete("page");
    for (const [key, value] of Object.entries(changes)) {
      if (value) url.searchParams.set(key, value);
      else url.searchParams.delete(key);
    }
    window.history.replaceState(null, "", url);
  }
  const [data, setData] = useState<PortfolioView | null>(null),
    [revision, setRevision] = useState(0),
    [busy, setBusy] = useState(true),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [visible, setVisible] = useState(false),
    [featuredIds, setFeaturedIds] = useState<string[]>([]),
    [initialized, setInitialized] = useState(false),
    [saving, setSaving] = useState(false);
  const sequence = useRef(0),
    preferences = useRef(false),
    knownEvents = useRef(new Map<string, PortfolioEvent>());
  const endpoint = isMe ? "/api/players/me/portfolio" : "/api/players/" + publicId + "/portfolio";
  useEffect(() => {
    const controller = new AbortController(),
      token = ++sequence.current;
    const params = new URLSearchParams({ tab: query.tab, page: String(query.page) });
    if (query.category) params.set("category", query.category);
    if (query.year) params.set("year", String(query.year));
    setBusy(true);
    setError("");
    appRequest<PortfolioView>(endpoint + "?" + params, "GET", undefined, controller.signal)
      .then((next) => {
        if (!controller.signal.aborted && token === sequence.current) {
          setData(next);
          for (const item of [...next.featured, ...next.items])
            if ("postId" in item) knownEvents.current.set(item.postId, item);
          if (!preferences.current) {
            preferences.current = true;
            setVisible(next.visible);
            setFeaturedIds(next.featuredEventIds);
            setInitialized(true);
          }
        }
      })
      .catch((cause) => {
        if (!controller.signal.aborted && token === sequence.current) {
          setData(null);
          setError(cause instanceof Error ? cause.message : "포트폴리오를 불러오지 못했어요.");
        }
      })
      .finally(() => {
        if (!controller.signal.aborted && token === sequence.current) setBusy(false);
      });
    return () => controller.abort();
  }, [endpoint, query, revision]);
  function feature(item: PortfolioEvent) {
    knownEvents.current.set(item.postId, item);
    setNotice("");
    if (featuredIds.includes(item.postId))
      setFeaturedIds((ids) => ids.filter((id) => id !== item.postId));
    else if (featuredIds.length >= 3) setError("대표 활동은 최대 3개까지 선택할 수 있어요.");
    else {
      setError("");
      setFeaturedIds((ids) => [...ids, item.postId]);
    }
  }
  async function save(event: FormEvent) {
    event.preventDefault();
    if (saving) return;
    const input = portfolioPreferenceSchema.safeParse({ visible, featuredEventIds: featuredIds });
    if (!input.success) {
      setError(input.error.issues[0]?.message ?? "공개 설정을 확인해주세요.");
      return;
    }
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await appRequest(endpoint, "PUT", input.data);
      setNotice("공개 설정을 저장했어요.");
      setRevision((previous) => previous + 1);
    } catch (cause) {
      if (
        cause instanceof RequestError &&
        ["UNAUTHENTICATED", "FORBIDDEN", "NOT_FOUND"].includes(cause.code ?? "")
      )
        setData(null);
      setError(cause instanceof Error ? cause.message : "공개 설정을 저장하지 못했어요.");
    } finally {
      setSaving(false);
    }
  }
  return (
    <section className="record-portfolio">
      <div className="record-heading">
        <div>
          <h2>활동 기록</h2>
        </div>
        <Link className="participation-secondary" href="/archive?tab=records">
          행사 기록 둘러보기
        </Link>
      </div>
      {data && (
        <>
          <div className="record-stat-grid">
            <div>
              <span>참가 확인</span>
              <strong>{formatNumber(data.summary.participated)}회</strong>
              <small>
                QR {formatNumber(data.summary.qrAttended)} 담당자{" "}
                {formatNumber(data.summary.managerAttended)}
              </small>
            </div>
            <div>
              <span>주최한 행사</span>
              <strong>{formatNumber(data.summary.hosted)}회</strong>
            </div>
            <div>
              <span>직접 만든 자료</span>
              <strong>
                {formatNumber(data.summary.createdRulebooks + data.summary.createdTemplates)}개
              </strong>
              <small>
                룰북 {formatNumber(data.summary.createdRulebooks)} 템플릿{" "}
                {formatNumber(data.summary.createdTemplates)}
              </small>
            </div>
          </div>
          {data.summary.hosted > 0 && (
            <p className="record-notice">
              주최 행사 참가 연인원 {formatNumber(data.summary.hostAttendeeCount)}명 (QR{" "}
              {formatNumber(data.summary.hostQrAttendeeCount)} 담당자{" "}
              {formatNumber(data.summary.hostManagerAttendeeCount)}) 행사 만족도{" "}
              {data.summary.hostAverageRating?.toFixed(1) ?? "미등록"}{" "}
              {data.summary.hostAverageRating !== null ? "점" : ""} 인증 후기{" "}
              {formatNumber(data.summary.hostReviewCount)}개
            </p>
          )}
          {data.featured.length > 0 && (
            <section aria-label="대표 활동">
              <h3>
                <Pin aria-hidden="true" size={14} />
                대표 활동
              </h3>
              <div className="record-featured">
                {data.featured.map((item) => (
                  <Link className="ui-row" key={item.postId} href={item.href}>
                    <span>{CATEGORIES.find((c) => c.slug === item.category)?.name}</span>
                    <h3>{item.title}</h3>
                    <small>
                      {recordDate(item.endsAt)} {item.roles.join(", ") || "참가 경험"}
                    </small>
                  </Link>
                ))}
              </div>
            </section>
          )}
        </>
      )}
      {isMe && initialized && (
        <details className="record-panel record-profile-settings">
          <summary>포트폴리오 공개와 대표 활동 설정</summary>
          <div>
            <form onSubmit={save}>
              <MemberSwitch
                label="포트폴리오 회원 공개"
                title="회원에게 포트폴리오 공개"
                hint="참가 상세는 프로필의 참가 이력 공개 설정도 적용돼요."
                checked={visible}
                disabled={saving}
                onChange={(next) => {
                  setNotice("");
                  setVisible(next);
                }}
              />
              <p className="record-note">대표 활동 {featuredIds.length}개 선택 (최대 3개)</p>
              <div className="record-tags">
                {featuredIds.map((id) => (
                  <button
                    type="button"
                    className="participation-secondary"
                    key={id}
                    disabled={saving}
                    onClick={() => setFeaturedIds((ids) => ids.filter((value) => value !== id))}
                  >
                    {knownEvents.current.get(id)?.title ?? "선택된 완료 행사"} 해제
                  </button>
                ))}
              </div>
              <button className="participation-secondary" disabled={saving || busy}>
                {saving ? "저장 중…" : "공개 설정 저장"}
              </button>
            </form>
          </div>
        </details>
      )}
      {error && (
        <p className="participation-error" role="alert">
          {error}
        </p>
      )}
      {notice && (
        <p className="record-notice" role="status">
          {notice}
        </p>
      )}
      {busy && !data && <LoadingSkeleton label="활동 기록을 불러오는 중" />}
      <nav className="record-tabs ui-segments" aria-label="포트폴리오 활동 유형">
        {Object.entries(TAB_LABELS).map(([tab, label]) => (
          <button
            key={tab}
            type="button"
            aria-current={query.tab === tab ? "page" : undefined}
            onClick={() => updateFilters({ portfolio: tab })}
          >
            {label}
          </button>
        ))}
      </nav>
      <form
        key={JSON.stringify([query.category, query.year])}
        className="record-filters"
        onSubmit={(event) => {
          event.preventDefault();
          const fields = new FormData(event.currentTarget);
          updateFilters({
            category: String(fields.get("category") ?? ""),
            year: String(fields.get("year") ?? ""),
          });
        }}
      >
        <label>
          활동 분야
          <select name="category" defaultValue={query.category ?? ""}>
            <option value="">모든 분야</option>
            {CATEGORIES.map((item) => (
              <option key={item.slug} value={item.slug}>
                {item.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          활동 연도
          <input
            type="number"
            name="year"
            defaultValue={query.year ?? ""}
            min={2000}
            max={2100}
            placeholder="전체 기간"
          />
        </label>
        <button className="participation-secondary" disabled={busy}>
          필터 적용
        </button>
      </form>
      {data && (
        <>
          <ul className="record-list" aria-busy={busy} hidden={!data.items.length}>
            {data.items.map((item) =>
              "postId" in item ? (
                <PortfolioEventRow
                  key={item.postId}
                  item={item}
                  isMe={isMe}
                  selected={featuredIds.includes(item.postId)}
                  onFeature={feature}
                />
              ) : (
                <li className="record-list-item ui-row" key={item.id}>
                  <div className="record-list-item-main">
                    <div className="record-tags">
                      <span>
                        <BookOpen aria-hidden="true" size={12} />
                        {item.kind === "template" ? "템플릿" : "룰북"}
                      </span>
                      <span>{CATEGORIES.find((c) => c.slug === item.category)?.name}</span>
                    </div>
                    <Link className="ui-row-link" href={item.href}>
                      <h3>{item.title}</h3>
                    </Link>
                    <p className="record-note">{item.summary}</p>
                    <div className="record-meta">
                      <span>{recordDate(item.createdAt)}</span>
                      <span>
                        {item.priceKRW ? formatNumber(item.priceKRW) + "원" : "무료 공개"}
                      </span>
                    </div>
                  </div>
                </li>
              ),
            )}
          </ul>
          {!data.items.length && (
            <div className="record-empty">
              <Users aria-hidden="true" size={25} />
              <h3>
                {query.tab === "participation" && !data.historyVisible
                  ? "참가 내역이 비공개예요"
                  : "조건에 맞는 활동이 없어요"}
              </h3>
            </div>
          )}
          <RecordPagination
            page={data.page}
            hasMore={data.hasMore}
            busy={busy}
            onChange={(page) => updateFilters({ page: page === 1 ? "" : String(page) })}
          />
          <p className="record-note">
            완료 확인 기록은 기존 참가 전적과 별도입니다. 샘플, 취소 행사와 미참석은 집계하지
            않아요. QR은 참가 확인이며, 우승과 역할은 담당자가 확인한 기록입니다.
          </p>
        </>
      )}
    </section>
  );
}
