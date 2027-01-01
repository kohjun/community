"use client";
import Link from "next/link";
import { useState } from "react";
import { HeartHandshake } from "lucide-react";
import { type MannerReviewView } from "@/domain/player";
import { appRequest, RequestError } from "@/lib/api-client";
import { MemberChoice } from "./member-choice";
import { ParticipationShell } from "./participation-shell";
export function PlayerMannerReview({ initial }: { initial: MannerReviewView }) {
  const [data, setData] = useState<MannerReviewView | null>(initial),
    [target, setTarget] = useState(""),
    [sentiment, setSentiment] = useState<"positive" | "negative">("positive"),
    [tag, setTag] = useState("배려"),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function submit() {
    setBusy(true);
    setError("");
    try {
      setData(
        await appRequest<MannerReviewView>(`/api/players/events/${initial.postId}/manner`, "POST", {
          targetPublicId: target,
          sentiment,
          tags: [sentiment === "negative" ? "진행 방해" : tag],
        }),
      );
      setTarget("");
    } catch (e) {
      if (
        e instanceof RequestError &&
        ["FORBIDDEN", "UNAUTHENTICATED", "NOT_FOUND"].includes(e.code ?? "")
      ) {
        setData(null);
        setTarget("");
      }
      setError(e instanceof Error ? e.message : "평가를 저장하지 못했어요.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <ParticipationShell>
      <section className="player-hero member-review-heading">
        <div>
          <h1>플레이어 매너 평가</h1>
          <p>{initial.title}</p>
        </div>
        <HeartHandshake aria-hidden="true" size={38} />
      </section>
      <section className="participation-card member-review-list">
        <p className="player-note">
          함께 참가한 사람마다 한 번씩 평가할 수 있어요. 프로필에는 합계만 공개돼요.
        </p>
        {error && (
          <p role="alert" className="participation-error">
            {error}
          </p>
        )}
        <div className="player-record-list">
          {data?.members.map((m) => (
            <div className="member-review" key={m.publicId}>
              <div className="ui-row">
                <Link className="ui-row-link" href={`/players/${m.publicId}`}>
                  {m.nickname}
                </Link>
                <button
                  type="button"
                  className="participation-secondary ui-row-action"
                  aria-expanded={target === m.publicId}
                  aria-controls={target === m.publicId ? "member-review-form" : undefined}
                  aria-label={
                    m.nickname +
                    (m.reviewed
                      ? " 평가 완료"
                      : target === m.publicId
                        ? " 평가 닫기"
                        : " 평가 남기기")
                  }
                  disabled={busy || m.reviewed}
                  onClick={() => {
                    setError("");
                    setTarget(target === m.publicId ? "" : m.publicId);
                    setSentiment("positive");
                    setTag("배려");
                  }}
                >
                  {m.reviewed ? "평가 완료" : target === m.publicId ? "평가 닫기" : "평가 남기기"}
                </button>
              </div>
              {target === m.publicId && (
                <form
                  id="member-review-form"
                  className="player-result-form"
                  aria-label={m.nickname + "님 평가"}
                  onSubmit={(e) => {
                    e.preventDefault();
                    void submit();
                  }}
                >
                  <MemberChoice<"positive" | "negative">
                    label="함께한 경험"
                    options={[
                      ["positive", "즐거웠어요"],
                      ["negative", "진행이 불편했어요"],
                    ]}
                    value={sentiment}
                    onChange={setSentiment}
                    disabled={busy}
                  />
                  {sentiment === "positive" ? (
                    <MemberChoice
                      label="좋았던 점"
                      options={[
                        ["배려", "다른 사람 배려"],
                        ["규칙 준수", "게임 규칙 준수"],
                      ]}
                      value={tag}
                      onChange={setTag}
                      disabled={busy}
                    />
                  ) : (
                    <p className="player-note">
                      진행 방해 경험을 기록합니다. 실력이나 승패로 평가하지 마세요.
                    </p>
                  )}
                  <button className="participation-primary" disabled={busy}>
                    {busy ? "등록 중" : "평가 등록"}
                  </button>
                </form>
              )}
            </div>
          ))}
        </div>
        {data && !data.members.length && (
          <p className="player-note">함께한 플레이어의 참가 기록이 아직 없어요.</p>
        )}
      </section>
      <Link className="participation-secondary" href="/players">
        플레이어 탐색
      </Link>
    </ParticipationShell>
  );
}
