"use client";
import { SnapPangSettingsFields } from "./snap-pang-settings-fields";
import { RACE_COUNTDOWN_SECONDS } from "@/domain/racing-game";
import { ICE_COUNTDOWN_SECONDS, ICE_DURATION_MS } from "@/domain/ice-brawl";
import {
  FOLEY_FILM_MS,
  DEFAULT_FOLEY_FILM,
  FOLEY_FILMS,
  FOLEY_MAX,
  FOLEY_MIN,
  FOLEY_RECORD_SECONDS,
  FOLEY_VOTE_SECONDS,
} from "@/domain/foley";
import { FoleyFilmPicker } from "./foley-film-picker";
import {
  SECRET_CONFIRM_SECONDS,
  SECRET_DURATION_SECONDS,
  SECRET_MAX,
  SECRET_MIN,
  SECRET_PER_PLAYER,
} from "@/domain/secret-mission";
import {
  WITNESS_ANSWER_SECONDS,
  WITNESS_OBSERVE_SECONDS,
  WITNESS_ROUNDS,
  WITNESS_TOTAL,
} from "@/domain/witness";
import { SNAP_PANG_PRESET_META, snapPangSettingsFrom } from "@/domain/snap-pang";
import { ClocktowerSettingsFields } from "./clocktower-settings-fields";
import {
  CLOCKTOWER_COURSE_META,
  CLOCKTOWER_WIN_RULE_META,
  clocktowerSettingsFrom,
} from "@/domain/clocktower-game";
import { MafiaSettingsFields } from "./mafia-settings-fields";
import { MAFIA_MAX_PLAYERS, MAFIA_MIN_PLAYERS, mafiaSettingsFrom } from "@/domain/mafia-game";
import { CreativeSettingsFields } from "./creative-settings-fields";
import { DRAWING_MODES, CLUE_MODES } from "@/domain/creative-games";
import { TemperatureSettingsFields } from "./temperature-settings-fields";
import { ToastSettingsFields } from "./toast-settings-fields";
import { AuctionSettingsFields } from "./auction-settings-fields";
import { TEMPERATURE_MODE_LABELS, temperatureSettingsFrom } from "@/domain/temperature-game";
import { TOAST_MODE_INFO } from "@/domain/toast-game";
import { useState } from "react";
import { formatNumber } from "@/lib/ui-format";
import { Check, ChevronDown, RefreshCw, Settings2, X } from "lucide-react";
import type { GameRoomSettings, GameRoomView } from "@/domain/game-room";
import {
  WORD_CATEGORIES,
  WORD_MODE_LABELS,
  type WordCategory,
  type WordMode,
} from "@/domain/word-liar";
import styles from "./game-room-settings.module.css";
export function GameRoomSettingsPanel({
  room,
  busy,
  onSave,
}: {
  room: GameRoomView;
  busy: boolean;
  onSave: (settings: GameRoomSettings, version: string) => Promise<boolean>;
}) {
  const [open, setOpen] = useState(false),
    [draft, setDraft] = useState<GameRoomSettings | null>(null),
    [version, setVersion] = useState(""),
    [saved, setSaved] = useState(false);
  const config = room.settings;
  if (!config || !room.settingsVersion || room.phase !== "lobby") return null;
  const activeConfig = draft ?? config;
  const minimum =
    config.gameType === "mafia"
      ? MAFIA_MIN_PLAYERS
      : config.gameType === "drawing"
        ? DRAWING_MODES[activeConfig.drawingMode].minimum
        : config.gameType === "clue" ||
            config.gameType === "lobby" ||
            config.gameType === "snap-pang" ||
            config.gameType === "racing" ||
            config.gameType === "ice-brawl" ||
            config.gameType === "witness" ||
            config.gameType === "clocktower"
          ? 2
          : config.gameType === "secret-mission"
            ? SECRET_MIN
            : config.gameType === "foley"
              ? FOLEY_MIN
              : 3;
  const maximum =
    config.gameType === "mafia"
      ? MAFIA_MAX_PLAYERS
      : config.gameType === "drawing" ||
          config.gameType === "clue" ||
          config.gameType === "racing" ||
          config.gameType === "ice-brawl" ||
          config.gameType === "snap-pang"
        ? 12
        : config.gameType === "secret-mission"
          ? SECRET_MAX
          : config.gameType === "foley"
            ? FOLEY_MAX
            : 30;
  const stale = open && version !== room.settingsVersion;
  const patch = (next: Partial<GameRoomSettings>) =>
    setDraft((value) => (value ? { ...value, ...next } : value));
  const load = () => {
    setSaved(false);
    setDraft({ ...config });
    setVersion(room.settingsVersion!);
  };
  const info = [
    `정원 ${config.capacity}명`,
    `최소 ${config.minPlayers}명`,
    ...(config.gameType === "foley"
      ? [
          FOLEY_FILMS[config.foleyFilm ?? DEFAULT_FOLEY_FILM].title,
          `녹음 최대 ${FOLEY_RECORD_SECONDS / 60}분`,
          `상영 ${FOLEY_FILM_MS / 1000}초`,
          `투표 ${FOLEY_VOTE_SECONDS}초`,
        ]
      : []),
    ...(config.gameType === "secret-mission"
      ? [
          `한 명당 미션 ${SECRET_PER_PLAYER}개`,
          `도전 ${SECRET_DURATION_SECONDS / 60}분`,
          `확인 ${SECRET_CONFIRM_SECONDS / 60}분`,
        ]
      : []),
    ...(config.gameType === "witness"
      ? [
          `장면 ${WITNESS_ROUNDS}개, 총 ${WITNESS_TOTAL}문제`,
          `관찰 ${WITNESS_OBSERVE_SECONDS}초`,
          `답변 ${WITNESS_ANSWER_SECONDS}초`,
        ]
      : []),
    ...(config.gameType === "ice-brawl"
      ? [
          "가로 화면",
          `${ICE_DURATION_MS / 60000}분 개인전`,
          `${ICE_COUNTDOWN_SECONDS}초 카운트다운`,
        ]
      : []),
    ...(config.gameType === "racing"
      ? ["가로 화면", "1.5km 기록 경쟁", `${RACE_COUNTDOWN_SECONDS}초 카운트다운`]
      : []),
    ...(config.gameType === "clocktower"
      ? [
          CLOCKTOWER_WIN_RULE_META[config.clocktowerWinRule].label,
          CLOCKTOWER_COURSE_META[config.clocktowerCourseStyle].label,
          config.clocktowerInputMode === "custom" ? "룰렛 항목 모드" : "방 멤버 자동 등록",
        ]
      : []),
    ...(config.gameType === "snap-pang"
      ? [
          SNAP_PANG_PRESET_META[config.snapPreset].title,
          `${config.snapRounds}라운드`,
          `${config.snapSeconds}초`,
        ]
      : []),
    ...(config.gameType === "mafia"
      ? [
          `밤 ${config.mafiaNightSeconds}초`,
          `낮 ${config.mafiaDaySeconds}초`,
          config.mafiaIncludeJester ? "광대 포함(6인+)" : "기본 직업",
        ]
      : []),
    ...(config.gameType === "drawing"
      ? [
          DRAWING_MODES[config.drawingMode].title,
          `${config.drawingSets}바퀴`,
          `${config.drawingSeconds}초`,
          ...(config.drawingMode === "live"
            ? [
                config.drawingChoices === 1
                  ? "제시어 자동 배정"
                  : `제시어 ${config.drawingChoices}개 중 선택`,
                ["힌트 끔", "글자 수 힌트", "글자 수와 초성 힌트"][config.drawingHints],
              ]
            : []),
        ]
      : []),
    ...(config.gameType === "clue"
      ? [
          CLUE_MODES[config.clueMode].title,
          config.clueMode === "member" ? "모두 사진 1장씩" : `${config.clueRounds}문제`,
          `${config.clueSeconds}초`,
        ]
      : []),
    ...(config.gameType === "temperature"
      ? [
          TEMPERATURE_MODE_LABELS[config.temperatureMode],
          `${config.temperatureRounds}라운드`,
          `제출 ${config.temperatureAnswerSeconds}초`,
        ]
      : []),
    ...(config.gameType === "toast"
      ? [
          TOAST_MODE_INFO[config.toastMode].title,
          `${config.toastRounds}라운드`,
          `선택 ${config.toastAnswerSeconds}초`,
        ]
      : []),
    ...(config.gameType === "auction"
      ? [
          `${config.auctionRounds}라운드`,
          `${formatNumber(config.auctionInitialMoney)}G`,
          `입찰 ${config.auctionBidSeconds}초`,
        ]
      : []),
    ...(config.gameType === "mbti-intro" ? [`${config.maxRounds}라운드`] : []),
    ...(config.gameType === "word-liar"
      ? [
          WORD_CATEGORIES.find((c) => c.id === config.wordCategory)!.label,
          WORD_MODE_LABELS[config.wordMode],
        ]
      : []),
    ...(config.gameType === "mbti"
      ? [config.revealLiar ? "라이어 정체 공개" : "라이어 정체 비공개"]
      : []),
  ];
  return (
    <section className={styles.panel} aria-label="게임방 설정">
      <div className={styles.heading}>
        <div>
          <span className={styles.icon}>
            <Settings2 size={17} aria-hidden="true" />
          </span>
          <h2>게임방 설정</h2>
          {room.isHost && saved && (
            <span role="status" className={styles.saved}>
              <Check size={14} aria-hidden="true" />
              <span className="sr-only">설정 저장됨</span>
            </span>
          )}
        </div>
        {room.isHost && (
          <button
            type="button"
            aria-expanded={open}
            aria-controls="room-settings-form"
            disabled={busy}
            onClick={() => {
              if (!open) load();
              setOpen((v) => !v);
            }}
          >
            {open ? "설정 닫기" : "설정 변경"}
            {open ? (
              <X size={14} aria-hidden="true" />
            ) : (
              <ChevronDown size={14} aria-hidden="true" />
            )}
          </button>
        )}
      </div>
      <div className={styles.summary}>
        {info.map((text) => (
          <span key={text}>{text}</span>
        ))}
      </div>

      {open && room.isHost && draft && (
        <form
          id="room-settings-form"
          className={styles.form}
          onSubmit={async (event) => {
            event.preventDefault();
            if (!busy && !stale) {
              const success = await onSave(draft, version);
              if (success) {
                setSaved(true);
                setOpen(false);
              }
            }
          }}
        >
          <p className={styles.help}>설정을 바꿔도 참가자의 준비 상태와 닉네임은 유지돼요.</p>
          {stale && (
            <div className={styles.conflict} role="alert">
              <p>다른 창에서 설정을 변경했어요. 최신 설정을 확인한 뒤 다시 수정해주세요.</p>
              <button type="button" onClick={load}>
                <RefreshCw size={14} aria-hidden="true" /> 최신 설정 불러오기
              </button>
            </div>
          )}
          <label>
            방 이름
            <input
              aria-label="게임방 설정 방 이름"
              value={draft.title}
              onChange={(e) => patch({ title: e.target.value })}
              minLength={2}
              maxLength={60}
              required
              disabled={busy}
            />
          </label>
          <div className={styles.grid}>
            <label>
              참가 정원
              <select
                aria-label="게임방 설정 참가 정원"
                disabled={busy}
                value={draft.capacity}
                onChange={(e) => {
                  const capacity = Number(e.target.value),
                    minPlayers = Math.min(draft.minPlayers, capacity);
                  patch({
                    capacity,
                    minPlayers,
                    auctionRounds: Math.max(
                      draft.auctionRounds,
                      minPlayers + 1,
                      room.players.length + 1,
                    ),
                  });
                }}
              >
                {Array.from(
                  { length: maximum + 1 - Math.max(minimum, room.players.length) },
                  (_, i) => i + Math.max(minimum, room.players.length),
                ).map((n) => (
                  <option key={n} value={n}>
                    {n}명
                  </option>
                ))}
              </select>
            </label>
            <label>
              시작 최소 인원
              <select
                aria-label="게임방 설정 시작 최소 인원"
                disabled={busy}
                value={draft.minPlayers}
                onChange={(e) => {
                  const minPlayers = Number(e.target.value);
                  patch({
                    minPlayers,
                    auctionRounds: Math.max(draft.auctionRounds, minPlayers + 1),
                  });
                }}
              >
                {Array.from({ length: draft.capacity - minimum + 1 }, (_, i) => i + minimum).map(
                  (n) => (
                    <option key={n} value={n}>
                      {n}명부터
                    </option>
                  ),
                )}
              </select>
            </label>
          </div>
          {config.gameType === "foley" && (
            <FoleyFilmPicker
              value={draft.foleyFilm ?? DEFAULT_FOLEY_FILM}
              disabled={busy || stale}
              onChange={(foleyFilm) => patch({ foleyFilm })}
            />
          )}
          {config.gameType === "clocktower" && (
            <ClocktowerSettingsFields
              value={clocktowerSettingsFrom(draft)}
              disabled={busy}
              onChange={(value) =>
                patch({
                  ...(value.winRule !== undefined ? { clocktowerWinRule: value.winRule } : {}),
                  ...(value.pickCount !== undefined
                    ? { clocktowerPickCount: value.pickCount }
                    : {}),
                  ...(value.courseStyle !== undefined
                    ? { clocktowerCourseStyle: value.courseStyle }
                    : {}),
                  ...(value.inputMode !== undefined
                    ? { clocktowerInputMode: value.inputMode }
                    : {}),
                  ...(value.customEntries !== undefined
                    ? { clocktowerCustomEntries: value.customEntries }
                    : {}),
                })
              }
            />
          )}
          {config.gameType === "snap-pang" && (
            <SnapPangSettingsFields
              value={snapPangSettingsFrom(draft)}
              disabled={busy}
              onChange={(value) =>
                patch({
                  ...(value.preset !== undefined ? { snapPreset: value.preset } : {}),
                  ...(value.rounds !== undefined ? { snapRounds: value.rounds } : {}),
                  ...(value.seconds !== undefined ? { snapSeconds: value.seconds } : {}),
                })
              }
            />
          )}
          {config.gameType === "mafia" && (
            <MafiaSettingsFields
              value={mafiaSettingsFrom(draft)}
              capacity={draft.capacity}
              disabled={busy}
              onChange={(value) =>
                patch({
                  ...(value.nightSeconds !== undefined
                    ? { mafiaNightSeconds: value.nightSeconds }
                    : {}),
                  ...(value.daySeconds !== undefined ? { mafiaDaySeconds: value.daySeconds } : {}),
                  ...(value.voteSeconds !== undefined
                    ? { mafiaVoteSeconds: value.voteSeconds }
                    : {}),
                  ...(value.includeJester !== undefined
                    ? { mafiaIncludeJester: value.includeJester }
                    : {}),
                  ...(value.revealRoleOnDeath !== undefined
                    ? { mafiaRevealRoleOnDeath: value.revealRoleOnDeath }
                    : {}),
                })
              }
            />
          )}
          {(config.gameType === "drawing" || config.gameType === "clue") && (
            <CreativeSettingsFields
              kind={config.gameType}
              value={draft}
              onChange={patch}
              disabled={busy}
            />
          )}
          {config.gameType === "temperature" && (
            <TemperatureSettingsFields
              value={temperatureSettingsFrom(draft)}
              capacity={draft.capacity}
              disabled={busy}
              rowClassName={styles.grid}
              onChange={(value) =>
                patch({
                  temperatureMode: value.mode,
                  temperatureRounds: value.rounds,
                  temperatureAnswerSeconds: value.answerSeconds,
                })
              }
            />
          )}
          {config.gameType === "toast" && (
            <ToastSettingsFields
              value={{
                mode: draft.toastMode,
                rounds: draft.toastRounds,
                answerSeconds: draft.toastAnswerSeconds,
              }}
              capacity={draft.capacity}
              disabled={busy}
              rowClassName={styles.grid}
              roundsLabel="게임방 설정 건배 라운드"
              secondsLabel="게임방 설정 건배 제한시간"
              onChange={(next) =>
                patch({
                  ...(next.mode ? { toastMode: next.mode } : {}),
                  ...(next.rounds !== undefined ? { toastRounds: next.rounds } : {}),
                  ...(next.answerSeconds !== undefined
                    ? {
                        toastAnswerSeconds:
                          next.answerSeconds as GameRoomSettings["toastAnswerSeconds"],
                      }
                    : {}),
                })
              }
            />
          )}
          {config.gameType === "auction" && (
            <AuctionSettingsFields
              value={{
                rounds: draft.auctionRounds,
                initialMoney: draft.auctionInitialMoney,
                bidSeconds: draft.auctionBidSeconds,
              }}
              capacity={draft.capacity}
              minRounds={Math.max(4, draft.minPlayers + 1, room.players.length + 1)}
              disabled={busy}
              rowClassName={styles.grid}
              labels={{
                rounds: "게임방 설정 경매 라운드",
                money: "게임방 설정 시작 머니",
                seconds: "게임방 설정 입찰 시간",
              }}
              onChange={(next) =>
                patch({
                  ...(next.rounds !== undefined ? { auctionRounds: next.rounds } : {}),
                  ...(next.initialMoney !== undefined
                    ? { auctionInitialMoney: next.initialMoney }
                    : {}),
                  ...(next.bidSeconds !== undefined
                    ? {
                        auctionBidSeconds: next.bidSeconds as GameRoomSettings["auctionBidSeconds"],
                      }
                    : {}),
                })
              }
            />
          )}
          {config.gameType === "word-liar" && (
            <div className={styles.grid}>
              <label>
                제시어 카테고리
                <select
                  aria-label="게임방 설정 제시어 카테고리"
                  disabled={busy}
                  value={draft.wordCategory}
                  onChange={(e) => patch({ wordCategory: e.target.value as WordCategory })}
                >
                  {WORD_CATEGORIES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                라이어 방식
                <select
                  aria-label="게임방 설정 라이어 방식"
                  disabled={busy}
                  value={draft.wordMode}
                  onChange={(e) => patch({ wordMode: e.target.value as WordMode })}
                >
                  {Object.entries(WORD_MODE_LABELS).map(([id, label]) => (
                    <option key={id} value={id}>
                      {label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          )}
          {config.gameType === "mbti-intro" && (
            <label>
              진행 라운드 수
              <select
                aria-label="게임방 설정 자기소개 라운드"
                disabled={busy}
                value={draft.maxRounds}
                onChange={(e) => patch({ maxRounds: Number(e.target.value) })}
              >
                {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
                  <option key={n} value={n}>
                    {n}라운드
                  </option>
                ))}
              </select>
            </label>
          )}
          {config.gameType === "mbti" && (
            <label>
              라이어에게 정체 알림
              <select
                aria-label="게임방 설정 MBTI 정체 알림"
                disabled={busy}
                value={String(draft.revealLiar)}
                onChange={(e) => patch({ revealLiar: e.target.value === "true" })}
              >
                <option value="false">제시어만 보여주기</option>
                <option value="true">라이어라고 알려주기</option>
              </select>
            </label>
          )}
          {draft.capacity < room.players.length && (
            <p className={styles.conflict} role="alert">
              입장한 인원이 늘었어요. 정원을 {room.players.length}명 이상으로 맞춰주세요.
            </p>
          )}
          <div className={styles.actions}>
            <button type="button" disabled={busy} onClick={() => setOpen(false)}>
              취소
            </button>
            <button type="submit" disabled={busy || stale || draft.capacity < room.players.length}>
              {busy ? "저장 중…" : "설정 저장"}
              <Check size={15} aria-hidden="true" />
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
