"use client";
import { formatNumber } from "@/lib/ui-format";
import Link from "next/link";
import { Fragment, useState } from "react";
import { CalendarPlus, ChevronRight } from "lucide-react";
import type { ManagedEvent } from "@/domain/participation";
import { participationRequest } from "@/lib/participation-client";
import { ParticipationShell } from "./participation-shell";
import styles from "./managed-events.module.css";

type Page = { items: ManagedEvent[]; nextCursor: string | null };

function eventState(event: ManagedEvent): { label: string; tone: "open" | "closed" | "todo" } {
  if (!event.configured) return { label: "설정 필요", tone: "todo" };
  if (event.completedAt) return { label: "종료", tone: "closed" };
  if (event.endsAt && new Date(event.endsAt).getTime() <= Date.now())
    return { label: "완료 확인 필요", tone: "todo" };
  return event.open ? { label: "접수 중", tone: "open" } : { label: "접수 마감", tone: "closed" };
}

export function ManagedEvents({
  initial,
  embedded = false,
}: {
  initial: Page;
  embedded?: boolean;
}) {
  const [data, setData] = useState(initial),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function more() {
    if (busy || !data.nextCursor) return;
    setBusy(true);
    setError("");
    try {
      const next = await participationRequest<Page>(
        `/management?cursor=${encodeURIComponent(data.nextCursor)}`,
      );
      setData((prev) => ({ ...next, items: [...prev.items, ...next.items] }));
    } catch (e) {
      setError(e instanceof Error ? e.message : "이전 행사 목록을 불러오지 못했어요.");
    } finally {
      setBusy(false);
    }
  }
  const Shell = embedded ? Fragment : ParticipationShell;
  return (
    <Shell>
      <div className={styles.page}>
        <header className={styles.header}>
          <h1>내 행사 관리</h1>
          {data.items.length > 0 && (
            <Link className="participation-primary" href="/?compose=event">
              <CalendarPlus size={16} aria-hidden="true" /> 모집글 작성
            </Link>
          )}
        </header>
        {error && (
          <p className="participation-error" role="alert">
            {error}
          </p>
        )}
        <ul className={styles.list}>
          {data.items.map((event) => {
            const state = eventState(event);
            const todo = event.pendingApproval + event.review;
            return (
              <li key={event.postId}>
                <Link
                  className={styles.row + " ui-row"}
                  href={`/management/events/${event.postId}`}
                >
                  <div className={styles.main}>
                    <h2>{event.title}</h2>
                    <span
                      className={state.tone === "todo" ? styles.state : styles.meta}
                      data-tone={state.tone}
                    >
                      {state.label}
                    </span>
                    <p className={styles.meta}>
                      참가 확정{" "}
                      <strong className="ui-number">
                        {formatNumber(event.confirmed)}
                        {event.capacity ? ` / ${formatNumber(event.capacity)}` : ""}명
                      </strong>
                    </p>
                  </div>
                  {todo > 0 && (
                    <span className={styles.todo + " ui-number"}>
                      확인할 신청 {formatNumber(todo)}건
                    </span>
                  )}
                  <ChevronRight size={20} aria-hidden="true" className={styles.arrow} />
                </Link>
              </li>
            );
          })}
        </ul>
        {!data.items.length && (
          <section className={styles.empty}>
            <h2>아직 관리하는 행사가 없어요</h2>
            <Link className="participation-primary" href="/?compose=event">
              <CalendarPlus size={16} aria-hidden="true" /> 모집글 작성
            </Link>
          </section>
        )}
        {data.nextCursor && (
          <button
            className={styles.more + " participation-secondary"}
            disabled={busy}
            onClick={() => void more()}
          >
            {busy ? "불러오는 중…" : "이전 행사 더 보기"}
          </button>
        )}
      </div>
    </Shell>
  );
}
