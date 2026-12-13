"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  BellRing,
  Bookmark,
  Check,
  Copy,
  Download,
  Gamepad2,
  QrCode,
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
    if (!started.current) renderCard();
  }, [renderCard]);

  function handleDownload() {
    if (!rendered || sharing) return;
    setError("");
    setStatus("");
    try {
      triggerDownload(rendered.blob, rendered.filename);
      setStatus("인스타 스토리용 9:16 결과 카드를 저장했어요!");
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
          title: `${summary.gameName} 결과 — Sliper`,
          text: `${summary.headline} · QR 찍고 설치 없이 바로 한 판!`,
          url: summary.shareUrl,
        });
        setStatus("결과 카드를 공유했어요!");
        trackEvent("web_game_result_shared", { gameType: summary.gameId, method: "web-share" });
      } else {
        triggerDownload(rendered.blob, rendered.filename);
        setStatus("9:16 결과 카드를 저장했어요. 인스타 스토리나 단톡방에 바로 올려보세요!");
        trackEvent("web_game_result_shared", { gameType: summary.gameId, method: "download" });
      }
    } catch (cause) {
      if (cause instanceof Error && cause.name === "AbortError") {
        setStatus("");
      } else {
        setError("공유 시트를 열지 못했어요. ‘9:16 이미지 저장’ 버튼을 이용해주세요.");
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
      setStatus("게임 초대 링크를 복사했어요! 단톡방이나 스토리에 붙여넣어 보세요.");
      trackEvent("web_game_result_shared", { gameType: summary.gameId, method: "copy-link" });
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setError("링크를 자동으로 복사하지 못했어요.");
    }
  }

  const loginUrl = `/login?returnTo=${encodeURIComponent(summary.guestReturnPath)}&from=game-result`;
  const isGuest = ready && !session?.authenticated;
  const personalBridgeHeadline = summary.myHighlight?.rank
    ? `방금 ${summary.myHighlight.nickname}님으로 ${summary.myHighlight.rank}위 하셨네요!`
    : summary.myHighlight?.nickname
      ? `${summary.myHighlight.nickname}님, 방금 한 판 재미있으셨나요?`
      : "방금 함께한 웹게임, 재미있으셨나요?";

  return (
    <section className={styles.hub} aria-label="게임 결과 공유와 다음 즐길 거리">
      <div className={styles.shareCard}>
        <div className={styles.shareCopy}>
          <h3>{summary.gameName} 결과 카드</h3>
          <p>{summary.headline}</p>
          <p>1080 × 1920 PNG · QR 코드는 게임 소개로 연결됩니다.</p>
          <div className={styles.shareActions}>
            <button
              type="button"
              className={styles.primaryBtn}
              disabled={!rendered || sharing}
              onClick={() => void handleShare()}
            >
              <Share2 size={15} aria-hidden="true" />
              {sharing ? "공유 중…" : "스토리·친구에게 공유"}
            </button>
            <button
              type="button"
              className={styles.secondaryBtn}
              disabled={!rendered || sharing}
              onClick={handleDownload}
            >
              <Download size={15} aria-hidden="true" />
              9:16 이미지 저장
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
                aria-label="9:16 공유 결과 카드 크게 미리보기"
              >
                <img src={rendered.dataUrl} width={1080} height={1920} alt="" />
                <span>크게 미리보기</span>
              </button>
            </DialogTrigger>
            <DialogContent className={styles.previewDialog}>
              <DialogTitle>결과 카드 미리보기</DialogTitle>
              <DialogDescription>9:16 세로 이미지 · 1080×1920 PNG</DialogDescription>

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
                  다시 시도
                </button>
              </>
            ) : (
              <span role="status">결과 카드 만드는 중…</span>
            )}
          </div>
        )}
      </div>

      {/* 2. Guest-to-Member Conversion Bridge */}
      {isGuest ? (
        <aside className={styles.bridgeCard} aria-label="슬리퍼 회원 시작 안내">
          <div className={styles.bridgeBody}>
            <span className={styles.bridgeLabel}>
              <QrCode size={16} aria-hidden="true" />
              방금 QR로 들어오신 게스트님께
            </span>
            <h3>{personalBridgeHeadline}</h3>
            <p>
              지금 3초 만에 시작하면 나도 다음 술자리·MT에서 직접 게임방을 열고, 우리 동네 주말
              번개와 예능 모임 알림까지 받아볼 수 있어요.
            </p>
            <ul className={styles.bridgePerks}>
              <li>
                <Gamepad2 size={17} aria-hidden="true" />
                직접 QR 게임방 개설
              </li>
              <li>
                <Bookmark size={17} aria-hidden="true" />
                자주 쓰는 웹게임 찜 저장
              </li>
              <li>
                <BellRing size={17} aria-hidden="true" />
                주말 번개·모임 알림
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
              3초 만에 시작하기
              <ArrowRight size={15} aria-hidden="true" />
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
              가입 없이 주말 번개 구경하기
            </Link>
          </div>
        </aside>
      ) : room.isHost && onSwitchGame ? (
        <div className={styles.memberNext}>
          <div>
            <strong>지금 입장한 {room.players.length}명 그대로 다음 게임 이어하기</strong>
            <p>
              새 방을 만들거나 QR을 다시 찍을 필요 없이, 게임만 고르면 모두의 화면이 바로 바뀌어요.
            </p>
          </div>
          <div className={styles.shareActions}>
            <button
              type="button"
              className={styles.primaryBtn}
              disabled={busy}
              onClick={onSwitchGame}
            >
              <Shuffle size={15} aria-hidden="true" />이 멤버로 다른 게임 바로 시작
            </button>
            {onReplaySameGame && room.phase === "finished" && (
              <button
                type="button"
                className={styles.secondaryBtn}
                disabled={busy}
                onClick={onReplaySameGame}
              >
                <RefreshCw size={15} aria-hidden="true" />
                같은 게임 한 판 더
              </button>
            )}
          </div>
        </div>
      ) : (
        ready && (
          <div className={styles.memberNext}>
            <div>
              <strong>다음 모임이나 다른 웹게임도 이어서 즐겨보세요</strong>
              <p>이번 주 열리는 번개·모임과 다른 3D·추리 웹게임이 기다리고 있어요.</p>
            </div>
            <div className={styles.shareActions}>
              <Link href="/games" className={styles.secondaryBtn}>
                <Gamepad2 size={15} aria-hidden="true" />
                다른 웹게임 보기
              </Link>
              <Link href="/lightning" className={styles.primaryBtn}>
                <Zap size={15} aria-hidden="true" />
                오늘의 번개·모임
              </Link>
            </div>
          </div>
        )
      )}
    </section>
  );
}
