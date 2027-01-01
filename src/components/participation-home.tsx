"use client";
import Link from "next/link";
import { formatDate, formatNumber } from "@/lib/ui-format";
import { Fragment, useState } from "react";
import { ArrowRight, Megaphone, Ticket } from "lucide-react";
import type { ParticipationHome } from "@/domain/participation";
import { STATUS_LABELS } from "@/domain/participation";
import { participationRequest } from "@/lib/participation-client";
import { ParticipationShell } from "./participation-shell";
import { EventNotices } from "./event-notices";
export function ParticipationDashboard({
  initial,
  embedded = false,
}: {
  initial: ParticipationHome;
  embedded?: boolean;
}) {
  const [home, setHome] = useState(initial),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function more() {
    if (busy || !home.nextCursor) return;
    setBusy(true);
    setError("");
    try {
      const next = await participationRequest<ParticipationHome>(
        `/me?cursor=${encodeURIComponent(home.nextCursor)}`,
      );
      setHome((prev) => ({ ...next, applications: [...prev.applications, ...next.applications] }));
    } catch (e) {
      setError(e instanceof Error ? e.message : "다시 시도해주세요.");
    } finally {
      setBusy(false);
    }
  }
  const Shell = embedded ? Fragment : ParticipationShell;
  return (
    <Shell>
      <div className="participation-workspace participation-overview">
        <header className="participation-heading">
          <h1>신청과 공지방</h1>
        </header>
        <EventNotices />
        <section>
          <h2 className="participation-section-title">
            <Megaphone size={21} aria-hidden="true" />
            공지방
          </h2>
          <div className="room-grid">
            {home.rooms.map((room) => (
              <Link
                key={room.postId}
                className="ui-row participation-card room-preview"
                href={`/rooms/${room.postId}`}
              >
                <span className="room-preview-icon">
                  <Megaphone size={24} aria-hidden="true" />
                </span>
                <div>
                  <h3>{room.title}</h3>
                  <span>{room.role === "manager" ? "담당자" : "참가자"}</span>
                </div>
                <ArrowRight size={18} aria-hidden="true" />
              </Link>
            ))}
          </div>
          {!home.rooms.length && (
            <p className="participation-card participation-muted">
              참가가 확정되면 행사 전용 공지방이 여기에 나타나요.
            </p>
          )}
        </section>
        <section>
          <h2 className="participation-section-title">
            <Ticket size={21} aria-hidden="true" />
            참가 신청 내역
          </h2>
          <div className="application-list">
            {home.applications.map((app) => (
              <Link
                key={app.id}
                className="ui-row participation-card application-list-row"
                href={`/events/${app.postId}`}
              >
                <div className="application-list-info">
                  <div className="application-list-copy">
                    <h3>{app.title}</h3>
                    <small className="event-meta">
                      <time dateTime={app.createdAt}>{formatDate(app.createdAt)}</time>
                      <span>
                        {app.amountKRW === 0
                          ? "사전 결제 없음"
                          : `${formatNumber(app.amountKRW)}원`}
                      </span>
                    </small>
                  </div>
                  <span className={`participation-status ${app.status}`}>
                    {STATUS_LABELS[app.status]}
                  </span>
                </div>
                <ArrowRight size={18} aria-hidden="true" />
              </Link>
            ))}
          </div>
          {!home.applications.length && (
            <p className="participation-card participation-muted">신청한 모임이 없습니다.</p>
          )}
          {error && (
            <p role="alert" className="participation-error">
              {error}
            </p>
          )}
          {home.nextCursor && (
            <button
              disabled={busy}
              className="participation-secondary"
              onClick={() => {
                void more();
              }}
            >
              이전 신청 더 보기
            </button>
          )}
        </section>
      </div>
    </Shell>
  );
}
