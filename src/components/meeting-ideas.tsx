"use client";
import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { formatDate, formatNumber } from "@/lib/ui-format";
import { MEETING_IDEA_DISTRICTS, MEETING_IDEA_REGION_GROUPS } from "@/domain/meeting-idea-regions";
import { meetingIdeaState } from "@/domain/meeting-idea-state";
import { useState, useRef } from "react";
import { appRequest } from "@/lib/api-client";
import { useFilterParam } from "@/lib/use-filter-param";
import { CATEGORIES } from "@/domain/categories";
import type { IdeaView } from "@/domain/community-growth";
export function MeetingIdeas({
  initial,
  initialPage = 1,
  sourceEventId = null,
}: {
  initial: { items: IdeaView[]; hasMore: boolean };
  initialPage?: number;
  sourceEventId?: string | null;
}) {
  const [data, setData] = useState(initial),
    [page, setPage] = useState(initialPage),
    [province, setProvince] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const gate = useRef(false);
  const [view, chooseView] = useFilterParam(
    "view",
    ["write", "list"] as const,
    sourceEventId || (initialPage === 1 && !initial.items.length) ? "write" : "list",
  );
  async function load(p = page) {
    setData(await appRequest("/api/growth/ideas?" + new URLSearchParams({ page: String(p) })));
    setPage(p);
    const url = new URL(window.location.href);
    if (p === 1) url.searchParams.delete("page");
    else url.searchParams.set("page", String(p));
    window.history.replaceState(null, "", url.pathname + url.search + url.hash);
  }
  async function work(fn: () => Promise<unknown>) {
    if (gate.current) return;
    gate.current = true;
    setBusy(true);
    setError("");
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : "모임 제안을 처리하지 못했어요.");
    } finally {
      gate.current = false;
      setBusy(false);
    }
  }
  return (
    <>
      <header className="participation-heading idea-heading">
        <h1>모임 제안</h1>
      </header>
      <nav className="ui-segments detail-nav" aria-label="모임 제안">
        <button
          type="button"
          aria-pressed={view === "list"}
          disabled={busy}
          onClick={() => chooseView("list")}
        >
          제안 목록
        </button>
        <button
          type="button"
          aria-pressed={view === "write"}
          disabled={busy}
          onClick={() => chooseView("write")}
        >
          새 제안 작성
        </button>
      </nav>
      {error && <p role="alert">{error}</p>}
      <section className="maturity-panel meeting-idea-compose" hidden={view !== "write"}>
        <h2 id="meeting-idea-form-title" className="sl-sr-only">
          새 모임 제안하기
        </h2>
        <form
          className="growth-form"
          aria-labelledby="meeting-idea-form-title"
          method="post"
          onSubmit={(e) => {
            e.preventDefault();
            const form = e.currentTarget,
              f = new FormData(form);
            void work(async () => {
              await appRequest("/api/growth/ideas", "POST", {
                title: f.get("title"),
                body: f.get("body"),
                category: f.get("category"),
                region: [f.get("province"), f.get("district")].join(" "),
                dateFrom: f.get("dateFrom"),
                dateTo: f.get("dateTo"),
                sourceEventId,
              });
              form.reset();
              setProvince("");
              await load(1);
              chooseView("list");
            });
          }}
        >
          <label>
            제안 제목
            <input
              name="title"
              required
              minLength={4}
              maxLength={120}
              placeholder="수원에서 초보자 크라임씬을 해보고 싶어요"
            />
          </label>

          <label>
            취향
            <select name="category">
              {CATEGORIES.map((c) => (
                <option value={c.slug} key={c.slug}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <fieldset className="growth-wide meeting-idea-region">
            <legend className="sl-sr-only">활동 지역</legend>
            <div className="meeting-idea-region-fields">
              <div>
                <label htmlFor="meeting-idea-province">광역 지역</label>
                <select
                  id="meeting-idea-province"
                  name="province"
                  value={province}
                  onChange={(event) => setProvince(event.currentTarget.value)}
                  required
                >
                  <option value="" disabled>
                    광역 지역 선택
                  </option>
                  {MEETING_IDEA_REGION_GROUPS.map(({ label, regions }) => (
                    <optgroup key={label} label={label}>
                      {regions.map((region) => (
                        <option key={region}>{region}</option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="meeting-idea-district">세부 지역</label>
                <select
                  key={province}
                  id="meeting-idea-district"
                  name="district"
                  defaultValue=""
                  required
                  disabled={!province}
                >
                  <option value="" disabled>
                    {province ? "세부 지역 선택" : "광역 지역를 먼저 선택하세요"}
                  </option>
                  {MEETING_IDEA_DISTRICTS[province]?.map((district) => (
                    <option key={district}>{district}</option>
                  ))}
                </select>
              </div>
            </div>
          </fieldset>
          <label>
            시작 가능일
            <input type="date" name="dateFrom" required />
          </label>
          <label>
            마지막 가능일
            <input type="date" name="dateTo" required />
          </label>
          <label className="growth-wide">
            하고 싶은 활동
            <textarea
              name="body"
              required
              minLength={10}
              maxLength={5000}
              rows={4}
              placeholder="기대하는 활동, 초보 여부, 선호하는 분위기를 알려주세요."
            />
          </label>
          <div className="growth-wide meeting-idea-submit">
            <p className="form-note">
              제안은 공개 이야기 글로 등록됩니다. 연락처나 참가자 개인정보는 적지 마세요.
            </p>
            <button type="submit" className="participation-primary" disabled={busy}>
              제안 등록
            </button>
          </div>
        </form>
      </section>
      <section className="idea-list" aria-label="제안 목록" hidden={view !== "list"}>
        {data.items.length > 0 && (
          <p className="form-note">관심을 표시한 모임도 별도로 참가 신청을 해야 합니다.</p>
        )}
        <div className="growth-list">
          {data.items.map((v) => (
            <article className="maturity-panel ui-row" key={v.id}>
              <h2>
                <Link className="ui-row-link" href={"/posts/" + v.id}>
                  {v.title}
                </Link>
              </h2>
              <p>
                {v.region} {formatDate(v.dateFrom)} ~ {formatDate(v.dateTo)}{" "}
                {meetingIdeaState(v) === "expired"
                  ? "제안 기간 만료"
                  : v.closed
                    ? "관심 접수 마감"
                    : "관심 모으는 중"}
              </p>
              <p className="growth-body">{v.body}</p>
              <div className="maturity-actions">
                <button
                  aria-pressed={v.interested}
                  disabled={busy || (v.closed && !v.interested)}
                  onClick={() =>
                    void work(async () => {
                      await appRequest("/api/growth/ideas/" + v.id + "/interest", "PUT", {
                        interested: !v.interested,
                      });
                      await load();
                    })
                  }
                >
                  {v.interested ? "관심 취소" : "관심 표시"} {formatNumber(v.count)}명
                </button>
                <Link href={"/posts/" + v.id}>댓글로 이야기하기</Link>
                {v.mine && (
                  <button
                    disabled={busy || meetingIdeaState(v) === "expired"}
                    aria-describedby={
                      meetingIdeaState(v) === "expired" ? `idea-expired-${v.id}` : undefined
                    }
                    onClick={() =>
                      void work(async () => {
                        await appRequest("/api/growth/ideas/" + v.id + "/closed", "PUT", {
                          closed: !v.closed,
                        });
                        await load();
                      })
                    }
                  >
                    {meetingIdeaState(v) === "expired"
                      ? "제안 기간 만료"
                      : v.closed
                        ? "관심 접수 다시 열기"
                        : "관심 접수 마감"}
                  </button>
                )}
              </div>
              {v.mine && meetingIdeaState(v) === "expired" && (
                <p className="form-note" id={`idea-expired-${v.id}`}>
                  가능한 날짜가 지나 관심 접수를 다시 열 수 없어요. 새로운 날짜로 위에서 모임을
                  제안해주세요.
                </p>
              )}
              {v.events.length > 0 && (
                <div>
                  <h3>이 제안으로 열린 모임</h3>
                  {v.events.map((event) => (
                    <p key={event.id}>
                      <Link href={"/events/" + event.id}>{event.title} 참가 안내</Link>
                    </p>
                  ))}
                </div>
              )}
              <details className="ui-row-action">
                <summary>주최자로 모임 연결하기</summary>
                <p>직접 만든 모집글을 연결해주세요. 관심을 표시한 이용자도 따로 신청해야 합니다.</p>
                <Link href="/mypage?tab=events&view=hosting">내 행사에서 모집글 확인</Link>
                <form
                  className="maturity-actions"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const f = new FormData(e.currentTarget);
                    let id = String(f.get("event") ?? "").trim();
                    try {
                      if (id.startsWith("http")) {
                        const u = new URL(id);
                        if (u.origin !== location.origin) throw Error();
                        id = u.pathname.split("/").filter(Boolean).at(-1) ?? "";
                      }
                    } catch {
                      setError("현재 사이트의 모집글 주소를 넣어주세요.");
                      return;
                    }
                    void work(async () => {
                      await appRequest("/api/growth/ideas/" + v.id + "/events", "PUT", {
                        eventId: id,
                        linked: true,
                      });
                      await load();
                    });
                  }}
                >
                  <label>
                    모집글 주소 또는 ID
                    <input name="event" required placeholder="모집글 주소 붙여넣기" />
                  </label>
                  <button disabled={busy}>모집글 연결</button>
                </form>
              </details>
            </article>
          ))}
        </div>
        {!data.items.length && (
          <div className="idea-empty">
            <h2>아직 등록된 제안이 없습니다</h2>
            <p>함께 하고 싶은 활동과 가능한 일정을 제안해 보세요.</p>
            <button
              type="button"
              disabled={busy}
              className="participation-primary"
              onClick={() => chooseView("write")}
            >
              모임 제안하기
            </button>
          </div>
        )}
        {(page > 1 || data.hasMore) && (
          <nav className="meeting-idea-pagination" aria-label="모임 제안 페이지">
            <button
              type="button"
              className="participation-secondary"
              disabled={busy || page === 1}
              onClick={() => void work(() => load(page - 1))}
            >
              <ChevronLeft size={16} aria-hidden="true" /> 이전
            </button>
            <span aria-current="page" aria-live="polite">
              {page}페이지
            </span>
            <button
              type="button"
              className="participation-secondary"
              disabled={busy || !data.hasMore}
              onClick={() => void work(() => load(page + 1))}
            >
              다음 <ChevronRight size={16} aria-hidden="true" />
            </button>
          </nav>
        )}
      </section>
    </>
  );
}
