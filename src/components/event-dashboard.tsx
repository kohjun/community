"use client";
import { EventOptions } from "./event-options";
import { useSearchParams } from "next/navigation";
import { formatNumber } from "@/lib/ui-format";
import { ParticipantGuideEditor } from "./participant-guide";
import Link from "next/link";
import { EventLocationField } from "./event-location-field";
import type { VenuePoint } from "@/domain/discovery";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import {
  ArrowLeft,
  CalendarDays,
  Check,
  ChevronRight,
  RefreshCw,
  Search,
  Settings2,
  Users,
  X,
} from "lucide-react";
import {
  STATUS_LABELS,
  managementQuerySchema,
  eventConfigSchema,
  type EventDashboard,
  type ApplicationView,
} from "@/domain/participation";
import { EventPrivateContact } from "./event-private-contact";
import { EventQuestionEditor } from "./event-question-editor";
import { SubmittedApplicationDetails } from "./application-question-fields";
import { participationRequest as request } from "@/lib/participation-client";
import { RequestError } from "@/lib/api-client";
import { RequestSequence } from "@/lib/request-sequence";
import { RefundPanel } from "./refund-panel";
import { EventCompletionPanel } from "./record-discovery";
import { koreanDateTimeInput, koreanDateTimeISO, formatKoreanDate } from "@/domain/refund";
import { ParticipationShell } from "./participation-shell";
import { EventLifecyclePanel } from "./event-lifecycle-panel";
import { EventWorkspaceNavigation } from "./event-workspace-navigation";
type Decision = "approve" | "reject" | "refund";
export function EventManagementDashboard({ initial }: { initial: EventDashboard }) {
  const searchParams = useSearchParams();
  const requestedStatus = managementQuerySchema.shape.status.safeParse(searchParams.get("status"));
  const status = requestedStatus.success ? requestedStatus.data : "all";
  const [data, setData] = useState<EventDashboard | null>(initial),
    [search, setSearch] = useState(""),
    [query, setQuery] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [selection, setSelection] = useState<{ app: ApplicationView; decision: Decision } | null>(null),
    [checked, setChecked] = useState(false),
    [reason, setReason] = useState("");
  const [settings, setSettings] = useState({
    amountKRW: initial.event.config?.amountKRW ?? 0,
    capacity: initial.event.config?.capacity ?? 20,
    open: initial.event.config?.open ?? true,
    approvalMode: initial.event.config?.approvalMode ?? "manual",
    questions: initial.event.config?.questions ?? [],
    participantGuide: initial.event.config?.participantGuide ?? null,
    startsAt: koreanDateTimeInput(initial.event.config?.startsAt),
    endsAt: koreanDateTimeInput(initial.event.config?.endsAt),
  });
  const [guideVersion, setGuideVersion] = useState(initial.event.config?.guideVersion);
  const [venue, setVenue] = useState<VenuePoint | null>(initial.event.config?.venue ?? null);
  const [venueChanged, setVenueChanged] = useState(false);
  const config = data?.event.config;
  const cancelled = !!config?.cancelledAt;
  const lifecycleRevision = config?.lifecycleRevision ?? 0;
  const settingsRevision = useRef(lifecycleRevision);
  useEffect(() => {
    if (!config || settingsRevision.current === lifecycleRevision) return;
    settingsRevision.current = lifecycleRevision;
    setSettings((previous) => ({
      ...previous,
      startsAt: koreanDateTimeInput(config.startsAt),
      endsAt: koreanDateTimeInput(config.endsAt),
      ...(config.cancelledAt ? { open: false } : {}),
    }));
    if (config.cancelledAt) setSelection(null);
  }, [config, lifecycleRevision]);
  const scheduleDialog = useRef<HTMLDialogElement>(null);
  const scheduleTitle = useId();
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const decisionPanel = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (selection) decisionPanel.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [selection?.app.id, selection?.decision]);
  const sequence = useRef(new RequestSequence()),
    gate = useRef(false),
    hasOlder = useRef(false),
    postId = initial.event.postId;
  const base = `/events/${postId}/dashboard?status=${encodeURIComponent(status)}&search=${encodeURIComponent(query)}`;
  async function refresh(cursor?: string, summaryOnly = false) {
    const token = sequence.current.begin();
    try {
      const next = await request<EventDashboard>(
        base + (cursor ? `&cursor=${encodeURIComponent(cursor)}` : ""),
      );
      if (sequence.current.isCurrent(token))
        setData((prev) =>
          summaryOnly && prev
            ? { ...prev, event: next.event, stats: next.stats }
            : cursor && prev
              ? { ...next, attendees: [...prev.attendees, ...next.attendees] }
              : next,
        );
    } catch (e) {
      if (
        e instanceof RequestError &&
        ["FORBIDDEN", "UNAUTHENTICATED", "NOT_FOUND"].includes(e.code || "")
      ) {
        sequence.current.invalidate();
        setData(null);
        setSelection(null);
      }
      throw e;
    }
  }
  useEffect(() => {
    hasOlder.current = false;
    void refresh().catch((e) =>
      setError(e instanceof Error ? e.message : "참가 내역을 불러오지 못했어요."),
    );
    const timer = setInterval(() => {
      if (document.visibilityState === "visible" && !gate.current)
        void refresh(undefined, hasOlder.current).catch(() => {});
    }, 15000);
    return () => {
      clearInterval(timer);
      sequence.current.invalidate();
    };
  }, [base]);
  async function work(fn: () => Promise<void>) {
    if (gate.current) return;
    gate.current = true;
    setBusy(true);
    setError("");
    sequence.current.invalidate();
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : "행사 변경 사항을 저장하지 못했어요.");
    } finally {
      gate.current = false;
      setBusy(false);
    }
  }
  function decide(e: FormEvent) {
    e.preventDefault();
    if (!selection) return;
    void work(async () => {
      const siteLightning =
        data?.event.config?.meetupType === "lightning" &&
        !data.event.externalUrl &&
        selection.app.source === "site";
      await request(
        `/applications/${selection.app.id}/${siteLightning ? "site-decision" : "decision"}`,
        "POST",
        {
          decision: selection.decision,
          ...(siteLightning ? {} : { paymentChecked: checked }),
          reason,
        },
      );
      setSelection(null);
      hasOlder.current = false;
      await refresh();
    });
  }
  function select(app: ApplicationView, decision: Decision) {
    setSelection({ app, decision });
    setChecked(false);
    setReason("");
    setError("");
  }
  function configure(e: FormEvent) {
    e.preventDefault();
    void work(async () => {
      const parsed = eventConfigSchema.safeParse({
        ...settings,
        guideVersion,
        ...(data?.event.config?.meetupType === "lightning" && !data.event.externalUrl
          ? { amountKRW: 0, approvalMode: "manual" }
          : {}),
        venue: venueChanged ? venue : undefined,
        startsAt: koreanDateTimeISO(settings.startsAt),
        endsAt: koreanDateTimeISO(settings.endsAt),
      });
      if (!parsed.success)
        throw new Error(parsed.error.issues[0]?.message || "행사 설정과 참가 질문을 확인해주세요.");
      await request(`/events/${postId}/settings`, "PUT", parsed.data);
      const saved = await request<EventDashboard>(base);
      setGuideVersion(saved.event.config?.guideVersion);
      setData(saved);
      setVenueChanged(false);
      hasOlder.current = false;
    });
  }
  if (!data)
    return (
      <ParticipationShell>
        <p className="participation-error">관리 권한이 없어요.</p>
      </ParticipationShell>
    );
  const { event, stats } = data;
  const lightning = event.config?.meetupType === "lightning" && !event.externalUrl;
  return (
    <ParticipationShell>
      <div
        className={`participation-workspace participation-dashboard${lightning ? " lightning-dashboard" : ""}`}
      >
        <header className="participation-heading dashboard-heading">
          <div>
            <h1>{event.title}</h1>
            {lightning && <p>참가를 승인하면 전용 공지방으로 초대돼요.</p>}
          </div>
          <Link className="participation-secondary" href="/mypage?tab=events&view=hosting">
            <ArrowLeft size={15} aria-hidden="true" /> 내 행사
          </Link>
        </header>
        <EventWorkspaceNavigation postId={postId} active="dashboard" hasRoom={!!event.config} />
        {error && (
          <p role="alert" className="participation-error">
            {error}
          </p>
        )}
        <section className="participation-card dashboard-attendees">
          <div className="dashboard-section-heading">
            <h2>
              <Users aria-hidden="true" size={19} />
              참가 현황
            </h2>
            <button
              disabled={busy}
              className="participation-secondary"
              onClick={() => {
                void work(async () => {
                  hasOlder.current = false;
                  await refresh();
                });
              }}
            >
              <RefreshCw aria-hidden="true" size={14} />
              새로고침
            </button>
          </div>
          <div className="dashboard-summary">
            {[
              { label: "참가 확정", count: stats.confirmed, tone: "blue" },
              { label: "승인 대기", count: stats.pendingApproval, tone: "blue-soft" },
              // Secondary counts only appear when there is something to look at.
              ...(!lightning && stats.pendingPayment > 0
                ? [{ label: "결제 대기", count: stats.pendingPayment, tone: "gray" }]
                : []),
              ...(!lightning && stats.review > 0
                ? [{ label: "확인 필요", count: stats.review, tone: "blue-soft" }]
                : []),
              ...(!lightning && stats.refunded > 0
                ? [{ label: "환불 완료", count: stats.refunded, tone: "gray" }]
                : []),
              ...(lightning && stats.cancelled > 0
                ? [{ label: "신청 취소", count: stats.cancelled, tone: "gray" }]
                : []),
              { label: "전체 내역", count: stats.total, tone: "gray" },
            ].map((item) => (
              <div className={`dashboard-metric ${item.tone}`} key={item.label}>
                <small>{item.label}</small>
                <strong>
                  {formatNumber(item.count)}
                  <span>{item.label === "전체 내역" ? "건" : "명"}</span>
                </strong>
              </div>
            ))}
          </div>
          <div className="dashboard-toolbar-links">
            {!lightning &&
              (cancelled ? (
                <span className="participation-secondary" aria-disabled="true">
                  QR 입장 종료
                </span>
              ) : (
                <Link
                  href={`/management/events/${postId}/check-in`}
                  className="participation-secondary"
                >
                  QR 입장 확인
                </Link>
              ))}
            {!lightning && (
              <Link
                href={`/management/events/${postId}/payments`}
                className="participation-secondary"
              >
                결제 예외 관리
              </Link>
            )}
            <Link href={`/events/${postId}`} className="participation-secondary">
              {event.externalUrl ? "참가 확인 화면" : "신청 화면"}
            </Link>
            <span className="participation-muted">
              {event.config
                ? `${formatNumber(event.config.occupied)} / ${formatNumber(event.config.capacity)}명 ${event.config.open ? "접수 중" : "접수 마감"}`
                : "행사 설정을 저장해 참가 확인을 활성화하세요."}
            </span>
          </div>
          <div className="dashboard-filters">
            <label>
              상태
              <select
                value={status}
                disabled={busy}
                onChange={(e) => {
                  const url = new URL(window.location.href);
                  if (e.target.value === "all") url.searchParams.delete("status");
                  else url.searchParams.set("status", e.target.value);
                  window.history.replaceState(null, "", url);
                  setSelection(null);
                  setError("");
                }}
              >
                <option value="all">전체 내역</option>
                {Object.entries(STATUS_LABELS)
                  .filter(
                    ([value]) =>
                      !lightning ||
                      !["pending_payment", "review", "refunded", "expired"].includes(value),
                  )
                  .map(([value, label]) => (
                    <option value={value} key={value}>
                      {label}
                    </option>
                  ))}
              </select>
            </label>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setQuery(search.trim());
                setSelection(null);
              }}
            >
              <label>
                닉네임, 연락처, 신청 번호
                <input
                  maxLength={100}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="참가 내역 검색"
                />
              </label>
              <button type="submit" className="participation-secondary" disabled={busy}>
                <Search aria-hidden="true" size={16} />
                <span>참가자 검색</span>
              </button>
            </form>
          </div>
          <div className="dashboard-table-wrap">
            <table className="dashboard-table" aria-label="참가 신청 내역">
              <thead>
                <tr>
                  <th scope="col">참가자</th>
                  <th scope="col">신청 경로와 번호</th>
                  <th scope="col">상태</th>
                  <th scope="col">처리</th>
                </tr>
              </thead>
              <tbody>
                {data.attendees.map((app) => (
                  <tr key={app.id}>
                    <td>
                      <strong>{app.attendeeName}</strong>
                      <small>{app.contact}</small>
                      <SubmittedApplicationDetails
                        answers={app.answers}
                        note={app.note}
                        completed={app.questionnaireCompleted}
                      />
                    </td>
                    <td>
                      <span>{app.source === "external" ? "외부 신청" : "슬리퍼 신청"}</span>
                      <small>{app.externalReference || "내부 신청 내역"}</small>
                      <small>{formatKoreanDate(app.createdAt)}</small>
                    </td>
                    <td>
                      <span className={`participation-status ${app.status}`}>
                        {lightning && app.status === "rejected"
                          ? "참가 신청 반려"
                          : STATUS_LABELS[app.status]}
                      </span>
                      {app.externalPaymentVerified && <small>외부 결제 확인됨</small>}
                      {app.decisionNote && <small>{app.decisionNote}</small>}
                    </td>
                    <td>
                      {lightning && app.source === "site" && app.status === "pending_approval" ? (
                        <div className="dashboard-row-actions">
                          <button
                            disabled={busy || cancelled || !app.questionnaireCompleted}
                            onClick={() => select(app, "approve")}
                          >
                            <Check aria-hidden="true" size={14} /> 승인
                          </button>
                          <button disabled={busy} onClick={() => select(app, "reject")}>
                            <X aria-hidden="true" size={14} /> 반려
                          </button>
                        </div>
                      ) : app.source === "external" &&
                        ["pending_approval", "review"].includes(app.status) ? (
                        <div className="dashboard-row-actions">
                          <button
                            disabled={busy || cancelled || !app.questionnaireCompleted}
                            title={
                              !app.questionnaireCompleted
                                ? "참가 질문 답변을 기다리고 있어요"
                                : undefined
                            }
                            onClick={() => select(app, "approve")}
                          >
                            <Check aria-hidden="true" size={14} />
                            승인
                          </button>
                          {app.status === "pending_approval" && !app.externalPaymentVerified && (
                            <button disabled={busy} onClick={() => select(app, "reject")}>
                              <X aria-hidden="true" size={14} />
                              반려
                            </button>
                          )}
                          {(app.status === "review" || app.externalPaymentVerified) && (
                            <button disabled={busy} onClick={() => select(app, "refund")}>
                              환불 확인
                            </button>
                          )}
                        </div>
                      ) : app.source === "external" && app.status === "confirmed" ? (
                        <button
                          disabled={busy}
                          className="dashboard-refund"
                          onClick={() => select(app, "refund")}
                        >
                          환불 확인
                        </button>
                      ) : (
                        <small className="sr-only">처리할 항목 없음</small>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!data.attendees.length && (
              <p className="participation-empty">해당 조건의 참가 내역이 없어요.</p>
            )}
          </div>
          {data.nextCursor && (
            <button
              disabled={busy}
              className="participation-secondary"
              onClick={() => {
                void work(async () => {
                  hasOlder.current = true;
                  await refresh(data.nextCursor!);
                });
              }}
            >
              이전 참가 내역 더 보기
            </button>
          )}
          {hasOlder.current && (
            <p className="participation-muted">
              이전 내역을 보는 동안 요약과 관리 권한은 자동 확인해요. 새로고침하면 목록 전체가 최신
              상태로 갱신됩니다.
            </p>
          )}
          {selection && (
            <form ref={decisionPanel} className="dashboard-decision-panel" onSubmit={decide}>
              <h3>
                {selection.app.attendeeName}님{" "}
                {selection.decision === "approve"
                  ? "참가 승인"
                  : selection.decision === "reject"
                    ? "참가 요청 반려"
                    : "외부 환불 확인"}
              </h3>
              <p>
                {lightning && selection.app.source === "site" ? (
                  selection.decision === "approve" ? (
                    "승인하면 참가가 확정되고 전용 공지방에 자동 초대돼요. 사전 결제는 없으며 비용은 현장에서 정산해요."
                  ) : (
                    "사유를 작성해 참가자에게 전달해주세요. 공지방에는 초대되지 않아요."
                  )
                ) : (
                  <>
                    신청 번호 {selection.app.externalReference} 확인 금액{" "}
                    {formatNumber(selection.app.amountKRW)}원
                  </>
                )}
              </p>
              {selection.decision !== "reject" &&
                !(lightning && selection.app.source === "site") && (
                  <label className="participation-checkbox">
                    <input
                      required
                      type="checkbox"
                      checked={checked}
                      onChange={(e) => setChecked(e.target.checked)}
                    />
                    <span>
                      {selection.decision === "approve"
                        ? "외부 플랫폼에서 신청자, 신청 번호, 결제 금액을 대조하여 참가를 확인했습니다."
                        : "외부 플랫폼에서 환불 또는 취소 완료 내역을 확인했습니다. 처리 후 공지방 접근이 해제됩니다."}
                    </span>
                  </label>
                )}
              <label>
                {selection.decision === "reject"
                  ? "반려 사유 (필수)"
                  : "참가자에게 전달할 안내 (선택)"}
                <textarea
                  required={selection.decision === "reject"}
                  rows={2}
                  maxLength={500}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                />
              </label>
              <div>
                <button className="participation-primary" disabled={busy}>
                  {busy
                    ? "처리 중…"
                    : selection.decision === "approve"
                      ? "참가 승인"
                      : selection.decision === "reject"
                        ? "신청 반려"
                        : "외부 환불 확인"}
                </button>
                <button
                  type="button"
                  className="participation-secondary"
                  onClick={() => setSelection(null)}
                >
                  닫기
                </button>
              </div>
            </form>
          )}
        </section>
        {event.isOwner && (
          <details
            className="participation-card host-settings workspace-disclosure"
            open={event.config == null}
          >
            <summary>
              <Settings2 aria-hidden="true" size={18} />
              <span>행사 설정</span>
            </summary>
            <form onSubmit={configure}>
              <fieldset className="lifecycle-settings-fields" disabled={busy || cancelled}>
                <EventLocationField
                  value={venue}
                  address={venue?.address ?? event.location ?? ""}
                  onChange={(next) => {
                    setVenueChanged(true);
                    setVenue(next);
                  }}
                  disabled={busy}
                  purpose="venue"
                />
                <small>
                  선택한 주소와 지도 위치로 반경 및 거리 검색에 표시해요. 참가 내역이 있으면 장소는
                  변경할 수 없어요.
                </small>
                <label>
                  시작 일시 (한국 시간)
                  <input
                    type="datetime-local"
                    disabled={stats.total > 0}
                    value={settings.startsAt}
                    onChange={(e) => setSettings({ ...settings, startsAt: e.target.value })}
                  />
                </label>
                <label>
                  종료 일시 (한국 시간)
                  <input
                    type="datetime-local"
                    disabled={stats.total > 0}
                    value={settings.endsAt}
                    onChange={(e) => setSettings({ ...settings, endsAt: e.target.value })}
                  />
                </label>
                <small>
                  참가 내역이 있으면 ‘행사 일정 변경 안내’에서 사유와 함께 일정을 변경해주세요.
                  참가자에게 변경 안내와 전액 취소 및 환불 요청 권리가 전달됩니다.
                </small>

                {!lightning && (
                  <label>
                    {event.externalUrl ? "외부 플랫폼 참가 금액 (원)" : "참가 금액 (원)"}
                    <input
                      required
                      type="number"
                      min="0"
                      max="10000000"
                      value={settings.amountKRW}
                      onChange={(e) =>
                        setSettings({ ...settings, amountKRW: Number(e.target.value) })
                      }
                    />
                  </label>
                )}
                {lightning && (
                  <p className="participation-muted">
                    담당자 승인 후 참가 확정 (사전 결제 없음)
                    <br />
                    비용은 모임 현장에서 함께 정산해요.
                  </p>
                )}
                <label>
                  정원
                  <input
                    required
                    type="number"
                    min={event.config?.meetupType === "lightning" ? 2 : 1}
                    max={event.config?.meetupType === "lightning" ? 12 : 5000}
                    value={settings.capacity}
                    onChange={(e) => setSettings({ ...settings, capacity: Number(e.target.value) })}
                  />
                </label>
                {event.externalUrl && (
                  <div>
                    <EventOptions
                      label="참가 승인 방식"
                      options={
                        [
                          ["manual", "담당자 수동 승인"],
                          ["automatic", "결제 확인 후 자동 승인"],
                        ] as const
                      }
                      value={settings.approvalMode}
                      onChange={(approvalMode) => setSettings({ ...settings, approvalMode })}
                    />
                    <small>
                      자동 승인은 외부 플랫폼의 회원 연결 및 결제 알림 연동이 완료되어야 작동합니다.
                    </small>
                  </div>
                )}
                <ParticipantGuideEditor
                  value={settings.participantGuide}
                  onChange={(participantGuide) => setSettings({ ...settings, participantGuide })}
                />
                <EventQuestionEditor
                  questions={settings.questions}
                  onChange={(questions) => setSettings({ ...settings, questions })}
                  disabled={busy}
                />
                <label className="participation-checkbox">
                  <input
                    type="checkbox"
                    checked={settings.open}
                    onChange={(e) => setSettings({ ...settings, open: e.target.checked })}
                  />
                  {event.externalUrl ? "참가 확인 요청 접수" : "사이트 내 참가 신청 접수"}
                </label>
                <button
                  className={selection ? "participation-secondary" : "participation-primary"}
                  disabled={busy || cancelled}
                >
                  행사 설정 저장
                </button>
              </fieldset>
              {cancelled && (
                <p className="lifecycle-cancelled-note">
                  취소된 행사는 접수를 다시 열 수 없어요. 참가 내역과 취소 및 환불은 계속 관리할 수
                  있어요.
                </p>
              )}
            </form>
          </details>
        )}
        {event.config && (
          <>
            <button
              type="button"
              className="participation-card event-workspace-action"
              aria-haspopup="dialog"
              onClick={() => {
                scheduleDialog.current?.showModal();
                setScheduleOpen(true);
              }}
            >
              <CalendarDays size={20} aria-hidden="true" />
              <span>
                <strong>행사 일정 변경 안내</strong>
                <small>
                  {event.config.cancelledAt
                    ? "행사 취소 내역 확인"
                    : event.isOwner
                      ? "일정 변경, 행사 취소와 기록 확인"
                      : "현재 일정과 변경 기록 확인"}
                </small>
              </span>
              <ChevronRight size={18} aria-hidden="true" />
            </button>
            <dialog
              className="event-schedule-dialog"
              ref={scheduleDialog}
              aria-labelledby={scheduleTitle}
              onClose={() => setScheduleOpen(false)}
            >
              <header>
                <h2 id={scheduleTitle}>행사 일정 변경 안내</h2>
                <form method="dialog">
                  <button
                    type="submit"
                    autoFocus
                    className="event-schedule-close"
                    aria-label="닫기"
                  >
                    <X size={20} aria-hidden="true" />
                  </button>
                </form>
              </header>
              {scheduleOpen && (
                <EventLifecyclePanel
                  inDialog
                  postId={postId}
                  onChanged={async (view) => {
                    if (view.revision === lifecycleRevision) return;
                    hasOlder.current = false;
                    await refresh();
                  }}
                />
              )}
            </dialog>
          </>
        )}
        <details className="participation-card workspace-disclosure workspace-detail-section">
          <summary>문의 연락처 진행 자료</summary>
          <div className="workspace-more">
            <EventPrivateContact postId={postId} manage={event.isOwner} />
            <Link className="participation-secondary" href={`/archive/events/${postId}`}>
              행사 진행 가이드 보기
            </Link>
          </div>
        </details>
        {!cancelled && (
          <EventCompletionPanel
            postId={postId}
            endsAt={event.config?.endsAt}
            onCompleted={() => refresh(undefined, true)}
          />
        )}
        {!lightning && (
          <details className="participation-card workspace-disclosure workspace-detail-section">
            <summary>취소 및 환불 관리</summary>
            <RefundPanel
              postId={postId}
              startsAt={event.config?.startsAt}
              refreshRevision={lifecycleRevision}
              manage
            />
          </details>
        )}
      </div>
    </ParticipationShell>
  );
}
