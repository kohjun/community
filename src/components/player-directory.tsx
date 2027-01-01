"use client";
import { loginHref } from "@/domain/login-return";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, MapPin, Thermometer, Users } from "lucide-react";
import { PLAYER_ROLES, PLAYER_ROLE_LABELS, type PlayerDirectoryView } from "@/domain/player";
import { appRequest } from "@/lib/api-client";
import { ParticipationShell } from "./participation-shell";
import { ExampleGallery } from "./example-gallery";
import { MemberAvatar } from "./member-avatar";
export interface PlayerFilters {
  role: string;
  region: string;
}
const DEFAULT_PLAYER_FILTERS: PlayerFilters = { role: "", region: "" };

export function PlayerDirectory({
  initial,
  initialQuery = DEFAULT_PLAYER_FILTERS,
  embedded = false,
}: {
  initial: PlayerDirectoryView;
  initialQuery?: PlayerFilters;
  embedded?: boolean;
}) {
  const [data, setData] = useState(initial),
    [role, setRole] = useState(initialQuery.role),
    [region, setRegion] = useState(initialQuery.region),
    [appliedFilters, setAppliedFilters] = useState(initialQuery),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const version = useRef(0),
    pending = useRef<AbortController | null>(null);
  useEffect(
    () => () => {
      version.current++;
      pending.current?.abort();
    },
    [],
  );
  useEffect(() => {
    version.current++;
    pending.current?.abort();
    setData(initial);
    setRole(initialQuery.role);
    setRegion(initialQuery.region);
    setAppliedFilters(initialQuery);
    setBusy(false);
    setError("");
  }, [initial, initialQuery]);
  async function load(more = false) {
    const request = ++version.current;
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    const filters = more ? appliedFilters : { role, region: region.trim() };
    setBusy(true);
    setError("");
    try {
      const query = new URLSearchParams();
      if (filters.role) query.set("role", filters.role);
      if (filters.region) query.set("region", filters.region);
      if (more && data.nextCursor) query.set("cursor", data.nextCursor);
      const result = await appRequest<PlayerDirectoryView>(
        `/api/players?${query}`,
        "GET",
        undefined,
        controller.signal,
      );
      if (request !== version.current || controller.signal.aborted) return;
      if (!more) {
        setAppliedFilters(filters);
        const view = new URLSearchParams();
        if (filters.role) view.set("role", filters.role);
        if (filters.region) view.set("region", filters.region);
        window.history.replaceState(null, "", "/players" + (view.size ? "?" + view : ""));
      }
      setData((previous) =>
        more ? { ...result, items: [...previous.items, ...result.items] } : result,
      );
    } catch (e) {
      if (request === version.current && !controller.signal.aborted)
        setError(e instanceof Error ? e.message : "플레이어 목록을 불러오지 못했어요.");
    } finally {
      if (request === version.current && !controller.signal.aborted) setBusy(false);
    }
  }
  const content = (
    <>
      <section className={embedded ? "people-section-heading" : "player-hero"}>
        <div>{!embedded && <h1>플레이어 찾기</h1>}</div>
        <Link
          className="participation-secondary"
          href={data.myPublicId ? `/players/${data.myPublicId}` : loginHref("/players")}
        >
          <Users aria-hidden="true" size={17} />
          {data.myPublicId ? "내 프로필 보기" : "로그인하고 내 프로필 보기"}
        </Link>
      </section>
      <form
        className="player-filters participation-card"
        onSubmit={(e) => {
          e.preventDefault();
          void load();
        }}
      >
        <label>
          역할 성향
          <select disabled={busy} value={role} onChange={(e) => setRole(e.target.value)}>
            <option value="">모든 성향</option>
            {PLAYER_ROLES.map((r) => (
              <option key={r} value={r}>
                {PLAYER_ROLE_LABELS[r]}
              </option>
            ))}
          </select>
        </label>
        <label>
          관심 지역
          <input
            disabled={busy}
            value={region}
            onChange={(e) => setRegion(e.target.value)}
            placeholder="예: 서울, 부산"
            maxLength={80}
          />
        </label>
        <button className="participation-primary" disabled={busy}>
          플레이어 찾기
        </button>
      </form>
      {error && (
        <p role="alert" className="participation-error">
          {error}
        </p>
      )}
      <p className="player-note">
        탐색 공개에 동의한 플레이어만 보여요. 성향은 본인이 선택하고 전적은 행사 담당자가 확인해요.
      </p>
      <section className="player-directory-grid">
        {data.items.map((player) => (
          <Link
            className="player-card participation-card ui-row"
            key={player.publicId}
            href={`/players/${player.publicId}`}
          >
            <div className="player-card-top">
              <MemberAvatar
                className="player-avatar"
                nickname={player.nickname}
                avatar={player.avatar}
                fallback={<Users size={24} aria-hidden="true" />}
              />
              <ArrowUpRight size={18} aria-hidden="true" />
            </div>
            <h2>{player.nickname}</h2>
            <span className="player-role">
              {player.preferredRole ? PLAYER_ROLE_LABELS[player.preferredRole] : "성향 탐색 중"}
            </span>
            {player.bio && <p className="player-bio">{player.bio}</p>}
            <p className="player-region">
              <MapPin aria-hidden="true" size={14} />
              {player.region || "지역 미등록"}
            </p>
            <div className="player-card-stats">
              <span>
                <Thermometer aria-hidden="true" size={15} />
                {player.summary.mannerTemperature.toFixed(1)}℃
              </span>
              <span>
                {player.careerVisible
                  ? "참가 " + player.summary.attended + "회"
                  : "참가 전적 비공개"}
              </span>
            </div>
          </Link>
        ))}
      </section>
      {!busy && !error && !data.items.length && !appliedFilters.role && !appliedFilters.region && (
        <ExampleGallery kind="player" />
      )}
      {!busy && !error && !data.items.length && (
        <section className="participation-card participation-empty">
          <Users aria-hidden="true" size={32} />
          <h2>조건에 맞는 플레이어가 없어요</h2>
        </section>
      )}
      {data.nextCursor && (
        <button className="participation-secondary" disabled={busy} onClick={() => void load(true)}>
          플레이어 더 보기
        </button>
      )}
    </>
  );
  return embedded ? content : <ParticipationShell>{content}</ParticipationShell>;
}
