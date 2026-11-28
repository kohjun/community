"use client";
import { useMemo, useState } from "react";
import { Check, Gamepad2, Play, Settings2, Shuffle, UsersRound } from "lucide-react";
import { GAME_CATALOG } from "@/domain/game-catalog";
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
  onSwitch: (gameType: SwitchableGameId, startImmediately: boolean) => Promise<boolean>;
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
  const selectedItem =
    items.find((item) => item.game.id === selectedId) ??
    items.find((item) => item.compat.canSwitch) ??
    items[0]!;

  async function submit(startImmediately: boolean) {
    if (busy || !selectedItem.compat.canSwitch) return;
    const ok = await onSwitch(selectedItem.game.id, startImmediately);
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
          <span className={styles.eyebrow}>
            <Shuffle size={13} aria-hidden="true" />이 멤버 그대로 이어하기
          </span>
          <DialogTitle className={styles.title}>다음에 어떤 게임을 할까요?</DialogTitle>
          <DialogDescription className={styles.description}>
            새 방을 만들거나 QR을 다시 찍을 필요 없어요. 지금 입장한{" "}
            <strong>{admittedCount}명</strong> 그대로 선택한 게임으로 바로 전환돼요.
          </DialogDescription>
        </div>

        <div className={styles.grid} role="radiogroup" aria-label="전환할 웹게임 선택">
          {items.map(({ game, compat, isCurrent }) => {
            const active = selectedItem.game.id === game.id;
            return (
              <button
                key={game.id}
                type="button"
                role="radio"
                aria-checked={active}
                disabled={!compat.canSwitch || busy}
                className={`${styles.card} ${active ? styles.cardActive : ""} ${
                  !compat.canSwitch ? styles.cardDisabled : ""
                }`}
                onClick={() => setSelectedId(game.id)}
              >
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
                  <span className={styles.genre}>{game.genre}</span>
                  <strong>{game.title}</strong>
                  <p>{game.summary}</p>
                  <div className={styles.meta}>
                    <span>
                      <UsersRound size={12} aria-hidden="true" />
                      {compat.minPlayers}~{compat.maxPlayers}명
                    </span>
                    {!compat.canSwitch ? (
                      <em className={styles.warnTag}>인원 초과</em>
                    ) : compat.canStartImmediately ? (
                      <em className={styles.readyTag}>바로 시작 가능</em>
                    ) : (
                      <em className={styles.lobbyTag}>대기실 전환</em>
                    )}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        <div className={styles.footer}>
          <div className={styles.selectionSummary}>
            <span className={styles.selectionLabel}>
              <Gamepad2 size={14} aria-hidden="true" />
              <strong>{selectedItem.game.title}</strong>
            </span>
            <p className={styles.selectionNote}>
              {selectedItem.compat.note ??
                "기본 추천 설정으로 지금 멤버 그대로 즉시 게임을 시작할 수 있어요."}
            </p>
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
                  {busy ? "전환 중…" : "이 멤버로 바로 시작"}
                </button>
                <button
                  type="button"
                  className={styles.secondaryBtn}
                  disabled={busy || !selectedItem.compat.canSwitch}
                  onClick={() => void submit(false)}
                >
                  <Settings2 size={15} aria-hidden="true" />
                  대기실로 전환 (옵션 고르기)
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
                {busy ? "전환 중…" : "이 멤버로 대기실 전환"}
              </button>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
