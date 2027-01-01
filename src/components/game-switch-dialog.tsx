"use client";
import { useMemo, useState } from "react";
import { Check, Gamepad2, Play, Settings2, Shuffle, UsersRound } from "lucide-react";
import { GAME_CATALOG } from "@/domain/game-catalog";
import { DEFAULT_FOLEY_FILM, FOLEY_FILMS, FOLEY_FILM_IDS, type FoleyFilmId } from "@/domain/foley";
import type { GameRoomView } from "@/domain/game-room";
import { evaluateSwitchGameCompatibility, type SwitchableGameId } from "@/domain/game-room-switch";
import { GameCover } from "./game-cover";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "./ui/dialog";
import styles from "./game-switch-dialog.module.css";

export function GameSwitchDialog({
  open,
  onOpenChange,
  room,
  busy,
  onSwitch,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  room: GameRoomView;
  busy: boolean;
  onSwitch: (
    gameType: SwitchableGameId,
    startImmediately: boolean,
    foleyFilm?: FoleyFilmId,
  ) => Promise<boolean>;
}) {
  const currentGame = (room.gameType ?? "lobby") as SwitchableGameId;
  const admittedCount = room.players.length;
  const allOnlineWithNicknames = room.players.every((p) => p.online && Boolean(p.nickname));
  const hostWaiting = room.viewer.status === "waiting";

  const items = useMemo(
    () =>
      GAME_CATALOG.map((game) => ({
        game,
        compat: evaluateSwitchGameCompatibility(game.id, {
          admittedCount,
          allOnlineWithNicknames,
          hostWaiting,
        }),
        isCurrent: game.id === currentGame,
      })),
    [admittedCount, allOnlineWithNicknames, hostWaiting, currentGame],
  );

  const defaultSelected = useMemo<SwitchableGameId>(() => {
    const firstRecommended = items.find((item) => !item.isCurrent && item.compat.canSwitch);
    return (firstRecommended?.game.id ?? "snap-pang") as SwitchableGameId;
  }, [items]);

  const [selectedId, setSelectedId] = useState<SwitchableGameId>(defaultSelected);
  const [film, setFilm] = useState<FoleyFilmId>(room.foley?.filmId ?? DEFAULT_FOLEY_FILM);
  const selectedItem =
    items.find((item) => item.game.id === selectedId) ??
    items.find((item) => item.compat.canSwitch) ??
    items[0]!;

  async function submit(startImmediately: boolean) {
    if (busy || !selectedItem.compat.canSwitch) return;
    const ok = await onSwitch(
      selectedItem.game.id,
      startImmediately,
      selectedItem.game.id === "foley" ? film : undefined,
    );
    if (ok) onOpenChange(false);
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (next) setSelectedId(defaultSelected);
        onOpenChange(next);
      }}
    >
      <DialogContent className={styles.dialog}>
        <div className={styles.header}>
          <DialogTitle className={styles.title}>
            <Shuffle size={13} aria-hidden="true" /> 게임 바꾸기
          </DialogTitle>
          <DialogDescription className={styles.description}>
            참가자 {admittedCount}명이 같은 방에서 계속해요.
          </DialogDescription>
        </div>

        <div className={styles.grid} role="radiogroup" aria-label="전환할 웹게임 선택">
          {items.map(({ game, compat, isCurrent }) => {
            const active = selectedItem.game.id === game.id;
            return (
              <label
                key={game.id}
                className={`${styles.card} ${active ? styles.cardActive : ""} ${
                  !compat.canSwitch ? styles.cardDisabled : ""
                }`}
              >
                <input
                  type="radio"
                  className={styles.radio}
                  name="switch-game"
                  value={game.id}
                  checked={active}
                  disabled={!compat.canSwitch || busy}
                  onChange={() => setSelectedId(game.id)}
                />
                <div className={styles.coverWrap}>
                  <GameCover game={game.id} />
                  {isCurrent && <span className={styles.currentBadge}>현재 게임</span>}
                  {active && (
                    <span className={styles.checkBadge} aria-hidden="true">
                      <Check size={13} />
                    </span>
                  )}
                </div>
                <div className={styles.cardBody}>
                  <strong>{game.title}</strong>
                  <p>{game.summary}</p>
                  <div className={styles.meta}>
                    <span>
                      <UsersRound size={12} aria-hidden="true" />
                      {compat.minPlayers}~{compat.maxPlayers}명
                    </span>
                    {!compat.canSwitch && <em className={styles.warnTag}>인원 초과</em>}
                  </div>
                </div>
              </label>
            );
          })}
        </div>

        <div className={styles.footer}>
          <div className={styles.selectionSummary}>
            <span className={styles.selectionLabel}>
              <Gamepad2 size={14} aria-hidden="true" />
              <strong>{selectedItem.game.title}</strong>
            </span>
            {selectedItem.game.id === "foley" && selectedItem.compat.canSwitch ? (
              <select
                className={styles.film}
                aria-label="상영할 애니메이션"
                value={film}
                disabled={busy}
                onChange={(e) => setFilm(e.target.value as FoleyFilmId)}
              >
                {FOLEY_FILM_IDS.map((id) => (
                  <option key={id} value={id}>
                    {FOLEY_FILMS[id].title}
                  </option>
                ))}
              </select>
            ) : (
              <p className={styles.selectionNote}>
                {selectedItem.compat.note ?? "바로 시작하면 기본 설정을 사용해요."}
              </p>
            )}
          </div>
          <div className={styles.actions}>
            {selectedItem.compat.canStartImmediately ? (
              <>
                <button
                  type="button"
                  className={styles.primaryBtn}
                  disabled={busy || !selectedItem.compat.canSwitch}
                  onClick={() => void submit(true)}
                >
                  <Play size={16} aria-hidden="true" />
                  {busy ? "전환 중…" : "바로 시작하기"}
                </button>
                <button
                  type="button"
                  className={styles.secondaryBtn}
                  disabled={busy || !selectedItem.compat.canSwitch}
                  onClick={() => void submit(false)}
                >
                  <Settings2 size={15} aria-hidden="true" />
                  대기실에서 설정하기
                </button>
              </>
            ) : (
              <button
                type="button"
                className={styles.primaryBtn}
                disabled={busy || !selectedItem.compat.canSwitch}
                onClick={() => void submit(false)}
              >
                <Settings2 size={16} aria-hidden="true" />
                {busy ? "전환 중…" : "대기실로 이동하기"}
              </button>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
