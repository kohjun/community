"use client";
import { formatNumber } from "@/lib/ui-format";
import Link from "next/link";
import { EventLocationField } from "./event-location-field";
import type { VenuePoint } from "@/domain/discovery";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { ParticipationShell } from "./participation-shell";
import { publishTemplateHostSchema, type LibraryDetail } from "@/domain/library";
import { appRequest } from "@/lib/api-client";
import type { TemplateHostOrigin } from "@/domain/template-rehosting";
export function TemplateHost({
  template,
  origin,
}: {
  template: LibraryDetail;
  origin?: TemplateHostOrigin;
}) {
  const router = useRouter(),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [venue, setVenue] = useState<VenuePoint | null>(null);
  const [location, setLocation] = useState(origin?.location ?? "");
  const [conditionsConfirmed, setConditionsConfirmed] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    if (origin && !conditionsConfirmed) {
      setError("장소, 일정, 참가비, 정원을 다시 확인해주세요.");
      return;
    }
    const f = new FormData(e.currentTarget);
    const value = {
      title: f.get("title"),
      location: f.get("location"),
      venue,
      startsAt: `${f.get("startsAt")}:00+09:00`,
      endsAt: `${f.get("endsAt")}:00+09:00`,
      amountKRW: Number(f.get("amountKRW")),
      capacity: Number(f.get("capacity")),
      applicationUrl: String(f.get("applicationUrl") ?? ""),
      description: f.get("description"),
    };
    const parsed = publishTemplateHostSchema.safeParse(value);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "입력 내용을 확인해주세요.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const result = await appRequest<{ postId: string }>(
        `/api/library/${template.id}/host`,
        "POST",
        parsed.data,
      );
      router.push(`/management/events/${result.postId}`);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "행사를 개설하지 못했어요.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <ParticipationShell>
      <div className="marketplace-heading archive-detail-heading">
        <div>
          <h1>템플릿으로 모임 열기</h1>
          <p>
            {template.title} (원저작자 {template.author})
          </p>
        </div>
        <Link className="participation-secondary" href={`/archive/${template.id}`}>
          자료로 돌아가기
        </Link>
      </div>
      {origin && (
        <aside className="record-panel template-rehosting-info ui-row" aria-label="재개최 출처">
          <h2>지난 행사를 바탕으로 다음 모임 준비</h2>
          <p>
            지난 행사{" "}
            <Link className="ui-row-link" href={"/records/" + origin.postId}>
              {origin.title}
            </Link>
          </p>
          <p className="record-note">
            이번 모임은 v{template.publishedVersion} 자료를 사용해요.
            {origin.previousTemplateVersion
              ? " 지난 행사는 v" + origin.previousTemplateVersion + "을 사용했어요."
              : ""}
            이전 행사의 진행 사본은 그대로 유지됩니다.
          </p>
          <p className="record-note">
            제목과 공개된 장소만 가져왔어요. 일정은 새로 입력하고 참가비와 정원을 확인해주세요.
            참가자 명단, 공지방, 사진과 영상은 복사하지 않아요.
          </p>
        </aside>
      )}
      <form className="marketplace-form" onSubmit={submit}>
        <section className="marketplace-section">
          <h2>모임 기본 정보</h2>
          <label className="marketplace-field">
            모집 제목
            <input
              name="title"
              required
              minLength={2}
              maxLength={120}
              defaultValue={(origin
                ? `${origin.title} 다시 함께해요`
                : `${template.title} 함께해요`
              ).slice(0, 120)}
            />
          </label>
          <input type="hidden" name="location" value={location} />
          <EventLocationField
            value={venue}
            address={location}
            onAddressSelected={setLocation}
            onChange={setVenue}
            disabled={busy}
            purpose="venue"
          />
          <p className="participation-muted">
            행사장 위치를 지정하면 내 주변 이벤트와 거리순 탐색에 표시돼요.
          </p>
          <div className="marketplace-form-grid">
            <label className="marketplace-field">
              시작 (한국 시간)
              <input name="startsAt" type="datetime-local" required step={60} />
            </label>
            <label className="marketplace-field">
              종료 (한국 시간)
              <input name="endsAt" type="datetime-local" required step={60} />
            </label>
            <label className="marketplace-field">
              참가비 (원)
              <input
                name="amountKRW"
                type="number"
                required
                min={0}
                max={10000000}
                defaultValue={0}
              />
            </label>
            <label className="marketplace-field">
              정원
              <input
                name="capacity"
                type="number"
                required
                min={template.minPlayers}
                max={template.maxPlayers}
                defaultValue={template.maxPlayers}
              />
              <small>
                권장 인원 {formatNumber(template.minPlayers)}
                {template.maxPlayers !== template.minPlayers &&
                  "–" + formatNumber(template.maxPlayers)}
                명
              </small>
            </label>
          </div>
          <label className="marketplace-field">
            참가자에게 안내할 내용
            <textarea
              name="description"
              required
              minLength={10}
              maxLength={10000}
              rows={6}
              placeholder="진행 방식, 준비물, 만나는 방법과 유의사항"
            />
          </label>
        </section>
        <section className="marketplace-section">
          <h2>신청 방식</h2>
          <div
            className="archive-application-mode ui-segments"
            data-segment-layout="grid"
            role="group"
            aria-label="신청 방식"
          >
            <label className="recruitment-mode-unavailable">
              <input
                type="radio"
                className="sl-sr-only"
                name="applicationMode"
                disabled
                aria-describedby="template-direct-recruitment-note"
              />
              슬리퍼에서 참가 신청 <span className="recruitment-mode-status">준비 중</span>
            </label>
            <label>
              <input type="radio" className="sl-sr-only" name="applicationMode" checked readOnly />
              외부 플랫폼에서 신청 및 결제
            </label>
          </div>
          <p id="template-direct-recruitment-note">
            결제 및 정산 기능을 준비하는 동안 직접 모집은 이용할 수 없어요.
          </p>
          <label className="marketplace-field">
            외부 신청 링크
            <input
              name="applicationUrl"
              required
              type="url"
              maxLength={2048}
              placeholder="https://"
            />
          </label>
          <p>내 행사 관리에서 참가자를 확인하고 승인하면 공지방에 초대돼요.</p>
        </section>
        <section className="marketplace-section">
          <h2>참가비 환불 기준</h2>
          <div className="marketplace-meta">
            <span>5일 전까지 100%</span>
            <span>4일 전 80%</span>
            <span>3일 전 60%</span>
            <span>2일 전 40%</span>
            <span>1일 전 20%</span>
            <span>당일 이후 0%</span>
          </div>
          <p>
            행사 시작일의 한국 날짜를 기준으로 계산해요. 환불과 정산은 결제 플랫폼에서 처리해요.
          </p>
          <small>
            원본이 바뀌어도 개설 당시 규칙과 진행 가이드는 그대로 보존돼요. 진행 가이드는 담당자만
            볼 수 있어요.
          </small>
        </section>
        {error && (
          <p className="marketplace-alert" role="alert">
            {error}
          </p>
        )}
        {origin && (
          <label className="participation-checkbox template-rehosting-confirm">
            <input
              type="checkbox"
              checked={conditionsConfirmed}
              required
              disabled={busy}
              onChange={(event) => setConditionsConfirmed(event.target.checked)}
            />
            개설 조건을 다시 확인했어요.
          </label>
        )}
        <button
          className="participation-primary"
          disabled={busy || (!!origin && !conditionsConfirmed)}
        >
          {busy ? "모임 만드는 중…" : "모임 열기"}
        </button>
      </form>
    </ParticipationShell>
  );
}
