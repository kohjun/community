"use client";

import Link from "next/link";
import { LoadingSkeleton } from "@/components/ui/loading-skeleton";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  BellRing,
  Bookmark,
  Check,
  Copy,
  Download,
  Gamepad2,
  RefreshCw,
  Share2,
  Shuffle,
  Zap,
} from "lucide-react";
import type { GameRoomView } from "@/domain/game-room";
import {
  extractGameShareSummary,
  isGameResultReady,
  type GameShareSummary,
} from "@/domain/game-share-card";
import { trackEvent } from "@/lib/analytics-client";
import { renderGameShareCardPng, type RenderedShareCard } from "@/lib/game-share-canvas";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "./ui/dialog";
import { useSession } from "./session-provider";
import styles from "./game-post-play-hub.module.css";

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

type GamePostPlayHubProps = {
  room: GameRoomView;
  onSwitchGame?: () => void;
  onReplaySameGame?: () => void;
  busy?: boolean;
};

export function GamePostPlayHub(props: GamePostPlayHubProps) {
  if (!isGameResultReady(props.room)) return null;
  const origin = typeof window !== "undefined" ? window.location.origin : "https://sliper.kr";
  const summary = extractGameShareSummary(props.room, origin);
  // Revisions include heartbeats. Only a change to the actual card should reset its PNG and dialog.
  return <ResultHub key={JSON.stringify(summary)} {...props} summary={summary} />;
}

function ResultHub({
  room,
  onSwitchGame,
  onReplaySameGame,
  busy = false,
  summary,
}: GamePostPlayHubProps & { summary: GameShareSummary }) {
  const { session, ready } = useSession();
  const interrupted =
    room.iceBrawl?.interrupted ||
    room.witness?.interrupted ||
    room.secretMission?.interrupted ||
    (room.foley && !summary.podium.length);
  const [sharing, setSharing] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);
  const [rendered, setRendered] = useState<RenderedShareCard | null>(null);
  const [renderFailed, setRenderFailed] = useState(false);
  const started = useRef(false);

  const renderCard = useCallback(() => {
    started.current = true;
    setRenderFailed(false);
    void renderGameShareCardPng(summary).then(setRendered, () => setRenderFailed(true));
  }, [summary]);

  useEffect(() => {
    if (!interrupted && !started.current) renderCard();
  }, [interrupted, renderCard]);

  function handleDownload() {
    if (!rendered || sharing) return;
    setError("");
    setStatus("");
    try {
      triggerDownload(rendered.blob, rendered.filename);
      trackEvent("web_game_result_shared", { gameType: summary.gameId, method: "download" });
    } catch {
      setError("결과 카드를 저장하지 못했어요. 다시 시도해주세요.");
    }
  }

  async function handleShare() {
    if (!rendered || sharing) return;
    setSharing(true);
    setError("");
    setStatus("");
    try {
      const file = new File([rendered.blob], rendered.filename, { type: "image/png" });
      const nav = navigator as Navigator & {
        canShare?: (data: { files?: File[] }) => boolean;
      };
      if (typeof nav.share === "function" && (!nav.canShare || nav.canShare({ files: [file] }))) {
        await nav.share({
          files: [file],
          title: `${summary.gameName} 결과`,
          text: summary.headline,
          url: summary.shareUrl,
        });
        trackEvent("web_game_result_shared", { gameType: summary.gameId, method: "web-share" });
      } else {
        triggerDownload(rendered.blob, rendered.filename);
        setStatus("이 기기에서 직접 공유할 수 없어 결과 이미지를 내려받았어요.");
        trackEvent("web_game_result_shared", { gameType: summary.gameId, method: "download" });
      }
    } catch (cause) {
      if (cause instanceof Error && cause.name === "AbortError") {
        setStatus("");
      } else {
        setError("공유 창을 열지 못했어요. 이미지를 저장한 뒤 공유해주세요.");
      }
    } finally {
      setSharing(false);
    }
  }

  async function handleCopyLink() {
    setError("");
    try {
      await navigator.clipboard.writeText(summary.shareUrl);
      setCopied(true);
      setStatus("");
      trackEvent("web_game_result_shared", { gameType: summary.gameId, method: "copy-link" });
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setError("링크를 자동으로 복사하지 못했어요.");
    }
  }

  const loginUrl = `/login?returnTo=${encodeURIComponent(summary.guestReturnPath)}&from=game-result`;
  const isGuest = ready && !session?.authenticated;
  function renderShareCard() {
    return (
      <div className={styles.shareCard}>
        <div className={styles.shareCopy}>
          <h3>{summary.gameName} 결과 카드</h3>
          {summary.headline !== room.title && <p>{summary.headline}</p>}
          <p>카드의 QR 코드를 찍으면 게임 소개가 열려요.</p>
          <div className={styles.shareActions}>
            <button
              type="button"
              className={room.isHost || isGuest ? styles.secondaryBtn : styles.primaryBtn}
              disabled={!rendered || sharing}
              onClick={() => void handleShare()}
            >
              <Share2 size={15} aria-hidden="true" />
              {sharing ? "공유 중…" : "결과 공유하기"}
            </button>
            <button
              type="button"
              className={styles.secondaryBtn}
              disabled={!rendered || sharing}
              onClick={handleDownload}
            >
              <Download size={15} aria-hidden="true" />
              이미지 저장
            </button>
            <button
              type="button"
              className={styles.secondaryBtn}
              onClick={() => void handleCopyLink()}
            >
              {copied ? (
                <Check size={15} aria-hidden="true" />
              ) : (
                <Copy size={15} aria-hidden="true" />
              )}
              {copied ? "링크 복사됨" : "게임 링크 복사"}
            </button>
          </div>
          {status && (
            <p className={styles.status} role="status">
              {status}
            </p>
          )}
          {error && (
            <p className={styles.error} role="alert">
              {error}
            </p>
          )}
        </div>

        {rendered ? (
          <Dialog
            onOpenChange={(open) => {
              if (open) {
                setStatus("");
                setError("");
              }
            }}
          >
            <DialogTrigger asChild>
              <button
                type="button"
                className={styles.miniPosterBtn}
                aria-label="결과 카드 크게 보기"
              >
                <img src={rendered.dataUrl} width={1080} height={1920} alt="" />
                <span>크게 미리보기</span>
              </button>
            </DialogTrigger>
            <DialogContent className={styles.previewDialog}>
              <DialogTitle>결과 카드 미리보기</DialogTitle>
              <DialogDescription>1080 × 1920 픽셀 PNG 이미지</DialogDescription>

              <img
                src={rendered.dataUrl}
                width={1080}
                height={1920}
                alt={`${summary.gameName} 결과 공유 카드`}
                className={styles.previewImage}
              />
              <div className={styles.shareActions}>
                <button
                  type="button"
                  className={styles.primaryBtn}
                  disabled={sharing}
                  onClick={() => void handleShare()}
                >
                  <Share2 size={15} aria-hidden="true" />
                  공유하기
                </button>
                <button
                  type="button"
                  className={styles.secondaryBtn}
                  disabled={sharing}
                  onClick={handleDownload}
                >
                  <Download size={15} aria-hidden="true" />
                  이미지 저장
                </button>
              </div>
              {status && <p role="status">{status}</p>}
              {error && <p role="alert">{error}</p>}
            </DialogContent>
          </Dialog>
        ) : (
          <div className={styles.previewPlaceholder}>
            {renderFailed ? (
              <>
                <span role="alert">결과 카드를 만들지 못했어요.</span>
                <button type="button" onClick={renderCard}>
                  결과 카드 다시 만들기
                </button>
              </>
            ) : (
              <LoadingSkeleton rows={2} label="결과 카드 만드는 중" />
            )}
          </div>
        )}
      </div>
    );
  }
  return (
    <section className={styles.hub} aria-label="게임 결과와 다음 게임">
      {!interrupted && renderShareCard()}
      {isGuest ? (
        <aside className={styles.bridgeCard} aria-label="게임방 만들기">
          <div className={styles.bridgeBody}>
            <h3>
              <Gamepad2 size={17} aria-hidden="true" /> 내 게임방 만들기
            </h3>
            <p>로그인하면 링크나 QR 코드로 친구를 초대할 수 있어요.</p>
            <ul className={styles.bridgePerks}>
              <li>
                <Bookmark size={17} aria-hidden="true" /> 자주 쓰는 게임 찜
              </li>
              <li>
                <BellRing size={17} aria-hidden="true" /> 주말 번개와 모임 알림
              </li>
            </ul>
          </div>
          <div className={styles.bridgeActions}>
            <Link
              href={loginUrl}
              className={styles.bridgePrimary}
              onClick={() =>
                trackEvent("game_guest_bridge_click", {
                  gameType: summary.gameId,
                  action: "signup",
                })
              }
            >
              로그인하고 방 만들기 <ArrowRight size={15} aria-hidden="true" />
            </Link>
            <Link
              href="/lightning"
              className={styles.bridgeSecondary}
              onClick={() =>
                trackEvent("game_guest_bridge_click", {
                  gameType: summary.gameId,
                  action: "browse-lightning",
                })
              }
            >
              <Zap size={15} aria-hidden="true" /> 가입 없이 번개 보기
            </Link>
          </div>
        </aside>
      ) : room.isHost && onSwitchGame ? (
        <div className={styles.memberNext}>
          <div>
            <strong>현재 참가자 {room.players.length}명과 계속하기</strong>
          </div>
          <div className={styles.shareActions}>
            <button
              type="button"
              className={styles.primaryBtn}
              disabled={busy}
              onClick={onSwitchGame}
            >
              <Shuffle size={15} aria-hidden="true" />
              다른 게임으로 바꾸기
            </button>
            {onReplaySameGame && room.phase === "finished" && (
              <button
                type="button"
                className={styles.secondaryBtn}
                disabled={busy}
                onClick={onReplaySameGame}
              >
                <RefreshCw size={15} aria-hidden="true" />
                같은 게임 다시 준비하기
              </button>
            )}
          </div>
        </div>
      ) : (
        ready && (
          <div className={styles.memberNext}>
            <div className={styles.shareActions}>
              <Link href="/games" className={styles.secondaryBtn}>
                <Gamepad2 size={15} aria-hidden="true" />
                다른 웹게임 보기
              </Link>
              <Link href="/lightning" className={styles.secondaryBtn}>
                <Zap size={15} aria-hidden="true" />
                번개 보기
              </Link>
            </div>
          </div>
        )
      )}
    </section>
  );
}
