"use client";
import { formatDate, formatNumber } from "@/lib/ui-format";
import { loginHref } from "@/domain/login-return";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, BookOpenCheck, ChevronDown, ChevronUp } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { LoadingSkeleton } from "@/components/ui/loading-skeleton";
import { libraryEvidenceQuerySchema, type LibraryEvidencePage } from "@/domain/library-evidence";
import { appRequest } from "@/lib/api-client";
import { CATEGORIES } from "@/domain/categories";

function dateLabel(value: string | null) {
  return value ? formatDate(value) : "일정 기록 없음";
}

export function LibraryEvidencePanel({
  entryId,
  authenticated,
}: {
  entryId: string;
  authenticated: boolean;
}) {
  const search = useSearchParams();
  const filters = libraryEvidenceQuerySchema.safeParse({
    page: search.get("casePage") ?? undefined,
    version: search.get("caseVersion") ?? undefined,
  });
  const open = search.get("cases") === "1";
  const page = filters.success ? filters.data.page : 1;
  const version = filters.success ? String(filters.data.version ?? "") : "";
  function updateFilters(expanded: boolean, nextPage = page, nextVersion = version) {
    const url = new URL(window.location.href);
    if (expanded) url.searchParams.set("cases", "1");
    else url.searchParams.delete("cases");
    if (nextVersion) url.searchParams.set("caseVersion", nextVersion);
    else url.searchParams.delete("caseVersion");
    if (nextPage > 1) url.searchParams.set("casePage", String(nextPage));
    else url.searchParams.delete("casePage");
    window.history.replaceState(null, "", url);
  }
  const [data, setData] = useState<LibraryEvidencePage | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    setData(null);
  }, [entryId, authenticated]);
  useEffect(() => {
    if (!open || !authenticated) return;
    const controller = new AbortController();
    setBusy(true);
    setError("");
    const query = new URLSearchParams({ page: String(page), ...(version ? { version } : {}) });
    appRequest<LibraryEvidencePage>(
      `/api/library/${entryId}/evidence?${query}`,
      "GET",
      undefined,
      controller.signal,
    )
      .then((next) => {
        if (!controller.signal.aborted) setData(next);
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) {
          setData(null);
          setError(cause instanceof Error ? cause.message : "운영 사례를 불러오지 못했어요.");
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setBusy(false);
      });
    return () => controller.abort();
  }, [entryId, authenticated, open, page, version, revision]);
  return (
    <section className="marketplace-section collaboration-panel">
      <button
        type="button"
        className="collaboration-toggle"
        aria-expanded={open}
        onClick={() => updateFilters(!open)}
      >
        <BookOpenCheck aria-hidden="true" size={18} />
        <strong>출석 확인된 운영 사례</strong>
        <span>
          {open ? (
            <ChevronUp aria-hidden="true" size={16} />
          ) : (
            <ChevronDown aria-hidden="true" size={16} />
          )}
        </span>
      </button>
      {open &&
        (!authenticated ? (
          <Link
            className="record-backlink"
            href={loginHref("/archive/" + entryId + "?" + search.toString())}
          >
            로그인하고 운영 사례 보기 <ArrowRight size={14} aria-hidden="true" />
          </Link>
        ) : (
          <>
            <div className="record-filters">
              <label>
                사용 버전
                <select
                  value={version}
                  disabled={busy}
                  onChange={(event) => {
                    updateFilters(true, 1, event.target.value);
                  }}
                >
                  <option value="">모든 버전</option>
                  {data?.versions.map((item) => (
                    <option key={item.number} value={item.number}>
                      v{item.number} {formatNumber(item.caseCount)}개 행사
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                className="participation-secondary"
                disabled={busy}
                onClick={() => setRevision(revision + 1)}
              >
                새로고침
              </button>
            </div>
            {error && (
              <p className="participation-error" role="alert">
                {error}
              </p>
            )}
            {busy && !data ? (
              <LoadingSkeleton label="운영 사례를 불러오는 중" />
            ) : (
              data && (
                <>
                  <p className="record-note">
                    완료, 회원 공개 행사 {formatNumber(data.total)}개
                    {data.legacyCount > 0 && ` 버전 기록 이전 ${formatNumber(data.legacyCount)}개`}.
                    출석 확인은 자료의 품질 보증을 의미하지 않아요.
                  </p>
                  {data.items.length ? (
                    <ul className="record-list" aria-busy={busy}>
                      {data.items.map((item) => (
                        <li key={item.postId} className="record-list-item ui-row">
                          <div className="record-list-item-main">
                            <div className="record-tags">
                              <span>
                                {item.versionNumber === null
                                  ? "버전 기록 이전"
                                  : `v${item.versionNumber}`}
                              </span>
                              <span className="record-note">
                                {CATEGORIES.find((category) => category.slug === item.category)
                                  ?.name ?? item.category}
                              </span>
                            </div>
                            <Link className="ui-row-link" href={`/records/${item.postId}`}>
                              <h3>
                                {item.title} <ArrowRight size={13} aria-hidden="true" />
                              </h3>
                            </Link>
                            <div className="record-meta">
                              <span>{dateLabel(item.startsAt)}</span>
                              <span>{item.location}</span>
                            </div>
                            <p className="record-note">
                              참가 {formatNumber(item.attended)}명 QR{" "}
                              {formatNumber(item.qrAttended)}명 / 담당자 확인{" "}
                              {formatNumber(item.managerAttended)}명
                            </p>
                          </div>
                          <div className="record-list-item-side">
                            <span className="record-small-stat">
                              <strong>
                                {item.averageRating === null
                                  ? "평점 없음"
                                  : `${item.averageRating.toFixed(2)} / 5`}
                              </strong>
                              참가 인증 후기 {formatNumber(item.reviewCount)}개
                            </span>
                          </div>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="record-note">아직 회원에게 공개된 완료 행사 사례가 없어요.</p>
                  )}
                  {data.pageCount > 1 && (
                    <nav className="record-pagination" aria-label="운영 사례 페이지">
                      <button
                        type="button"
                        disabled={busy || page <= 1}
                        onClick={() => updateFilters(true, page - 1)}
                      >
                        이전
                      </button>
                      <span>
                        {page} / {data.pageCount}
                      </span>
                      <button
                        type="button"
                        disabled={busy || page >= data.pageCount}
                        onClick={() => updateFilters(true, page + 1)}
                      >
                        다음
                      </button>
                    </nav>
                  )}
                </>
              )
            )}
          </>
        ))}
    </section>
  );
}
