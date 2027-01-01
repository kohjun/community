"use client";
import { formatNumber } from "@/lib/ui-format";
import { MemberSwitch } from "./member-choice";
import { PlayerTrust } from "./player-trust";
import Link from "next/link";
import { useState } from "react";
import { Users, MapPin, Thermometer, Trophy, History } from "lucide-react";
import {
  PLAYER_ROLES,
  PLAYER_ROLE_LABELS,
  type PlayerRole,
  type PlayerProfileView,
} from "@/domain/player";
import { appRequest } from "@/lib/api-client";
import { ParticipationShell } from "./participation-shell";
import { SafetyActions } from "./safety-actions";
import { PlayerPortfolio } from "./player-portfolio";
import { HostSubscriptionButton } from "./host-subscription-button";
import { MemberAvatar } from "./member-avatar";
export function PlayerProfile({
  initial,
  canAct = false,
}: {
  initial: PlayerProfileView;
  canAct?: boolean;
}) {
  const [data, setData] = useState(initial),
    [role, setRole] = useState<PlayerRole | "">(initial.preferredRole ?? ""),
    [matching, setMatching] = useState(initial.matchingVisible),
    [history, setHistory] = useState(initial.historyPublic),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [saved, setSaved] = useState(false);
  async function save() {
    setBusy(true);
    setError("");
    setSaved(false);
    try {
      setData(
        await appRequest<PlayerProfileView>("/api/players/me", "PUT", {
          preferredRole: role || null,
          matchingVisible: matching,
          historyPublic: history,
        }),
      );
      setSaved(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : "프로필 설정을 저장하지 못했어요.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <ParticipationShell>
      <Link className="player-back" href="/players">
        플레이어 찾기
      </Link>
      <section className="player-profile-heading participation-card">
        <MemberAvatar
          className="player-avatar player-avatar-large"
          nickname={data.nickname}
          avatar={data.avatar}
          fallback={<Users size={36} aria-hidden="true" />}
        />
        <div>
          <h1>{data.nickname}</h1>
          <span className="player-role">
            {data.preferredRole
              ? "선호 역할 " + PLAYER_ROLE_LABELS[data.preferredRole]
              : "선호 역할 미등록"}
          </span>
          {data.bio && <p>{data.bio}</p>}
          <p className="player-region">
            <MapPin aria-hidden="true" size={15} />
            {data.region || "지역 미등록"}
          </p>
        </div>
        {!data.isMe && <HostSubscriptionButton publicId={data.publicId} canAct={canAct} />}
        {data.isMe && (
          <Link className="participation-secondary" href="/mypage">
            기본 프로필 수정
          </Link>
        )}
      </section>
      <SafetyActions
        targetType="player"
        targetId={data.publicId}
        canAct={canAct}
        isMine={data.isMe}
      />
      <section className="player-summary-grid">
        <div className="participation-card">
          <Thermometer aria-hidden="true" size={20} />
          <strong>{data.summary.mannerTemperature.toFixed(1)}℃</strong>
          <span>매너 온도</span>
        </div>
        {data.careerVisible && (
          <>
            <div className="participation-card">
              <Users aria-hidden="true" size={20} />
              <strong>{formatNumber(data.summary.attended)}회</strong>
              <span>참가</span>
            </div>
            <div className="participation-card">
              <Trophy aria-hidden="true" size={20} />
              <strong>{formatNumber(data.summary.wins)}회</strong>
              <span>우승</span>
            </div>
            <div className="participation-card">
              <History aria-hidden="true" size={20} />
              <strong>{formatNumber(data.summary.hosted)}회</strong>
              <span>진행</span>
            </div>
          </>
        )}
      </section>
      <PlayerTrust summary={data.summary} careerVisible={data.careerVisible} isMe={data.isMe} />
      {data.careerVisible && (
        <section className="participation-card">
          <h2>게임에서 맡았던 역할</h2>
          <div className="player-role-stats">
            {PLAYER_ROLES.map((r) => (
              <div key={r}>
                <span>{PLAYER_ROLE_LABELS[r]}</span>
                <strong>{formatNumber(data.summary.observedRoles[r])}회</strong>
              </div>
            ))}
          </div>
          <p className="player-note">행사 담당자가 확인한 역할이에요.</p>
        </section>
      )}
      {data.isMe && (
        <form
          className="player-preferences participation-card"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <h2>나의 플레이 스타일</h2>
          <label>
            가장 잘 맞는 역할
            <select
              value={role}
              disabled={busy}
              onChange={(e) => {
                setSaved(false);
                setRole(e.target.value as PlayerRole | "");
              }}
            >
              <option value="">아직 탐색 중</option>
              {PLAYER_ROLES.map((r) => (
                <option key={r} value={r}>
                  {PLAYER_ROLE_LABELS[r]}
                </option>
              ))}
            </select>
          </label>
          <MemberSwitch
            label="플레이어 탐색 공개"
            title="플레이어 찾기에 내 프로필 공개"
            checked={matching}
            disabled={busy}
            onChange={(value) => {
              setSaved(false);
              setMatching(value);
            }}
          />
          <MemberSwitch
            label="참가 이력 공개"
            title="회원에게 참가 이력과 전적 공개"
            hint="포트폴리오를 공개한 경우에만 표시돼요."
            checked={history}
            disabled={busy}
            onChange={(value) => {
              setSaved(false);
              setHistory(value);
            }}
          />
          <p className="player-note">연락처와 로그인 정보, 개별 평가자는 공개되지 않아요.</p>
          {error && (
            <p role="alert" className="participation-error">
              {error}
            </p>
          )}
          {saved && <p role="status">플레이 스타일을 저장했어요.</p>}
          <button className="participation-primary" disabled={busy}>
            {busy ? "저장 중" : "프로필 설정 저장"}
          </button>
        </form>
      )}
      <PlayerPortfolio
        key={data.publicId + String(data.historyPublic)}
        publicId={data.publicId}
        isMe={data.isMe}
      />
    </ParticipationShell>
  );
}
