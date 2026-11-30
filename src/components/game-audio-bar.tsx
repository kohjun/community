"use client";

import { useCallback, useEffect, useId, useRef, useState, type CSSProperties } from "react";
import {
  Music2,
  Play,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Square,
  Volume2,
  VolumeX,
} from "lucide-react";
import { BGM_MOODS } from "@/lib/audio/bgmMoods";
import { resolveBgmFile, resolveBgmTrack } from "@/lib/gameAudioConfig";
import { juice } from "@/lib/juiceHelper";
import {
  soundManager,
  useSelectedBgmKey,
  useSoundSettings,
  type SoundEventKey,
} from "@/lib/soundManager";
import styles from "./game-audio-bar.module.css";

/** Every game soundtrack and its signature cue, for side-by-side listening in the mixer. */
const SOUNDTRACK_PREVIEWS: readonly {
  id: string;
  gameId: string;
  variant?: string;
  label: string;
  cue: SoundEventKey;
}[] = [
  { id: "lobby", gameId: "lobby", label: "대기실", cue: "door_chime" },
  { id: "clocktower", gameId: "clocktower", label: "시계탑 드롭", cue: "peg_hit" },
  { id: "snap-pang", gameId: "snap-pang", label: "스냅 팡", cue: "shutter" },
  { id: "mafia-night", gameId: "mafia", variant: "night", label: "마피아 · 밤", cue: "night_bell" },
  { id: "mafia-day", gameId: "mafia", variant: "day", label: "마피아 · 낮", cue: "gavel" },
  { id: "word-liar", gameId: "word-liar", label: "제시어 라이어", cue: "sneak_step" },
  { id: "drawing", gameId: "drawing", label: "낙서톡", cue: "scribble" },
  { id: "clue", gameId: "clue", label: "단서각", cue: "sonar_ping" },
  { id: "temperature", gameId: "temperature", label: "마음의 온도", cue: "thermo_tick" },
  { id: "toast", gameId: "toast", label: "건배의 눈치", cue: "fizz" },
  { id: "auction", gameId: "auction", label: "수상한 경매장", cue: "coin" },
  { id: "mbti-intro", gameId: "mbti-intro", label: "MBTI 자기소개", cue: "bubble" },
];

function soundtrackDescription(gameId: string, variant?: string): string {
  const track = resolveBgmTrack(gameId, variant);
  if (!track) return "";
  if (resolveBgmFile(track)) return "음원 파일";
  return BGM_MOODS[track.mood].genre;
}

function VolumeSlider({
  label,
  volume,
  disabled,
  onChange,
}: {
  label: string;
  volume: number;
  disabled: boolean;
  onChange: (volume: number) => void;
}) {
  // A previously saved fractional volume must not appear as 100% before it reaches the maximum.
  const percent = volume === 1 ? 100 : Math.min(99, Math.round(volume * 100));
  const valueText = `${percent}%`;
  return (
    <div className={styles.sliderRow}>
      <input
        type="range"
        aria-label={label}
        aria-valuetext={valueText}
        min={0}
        max={100}
        step={1}
        value={percent}
        style={{ "--volume-fill": valueText } as CSSProperties}
        disabled={disabled}
        onChange={(event) => onChange(event.currentTarget.valueAsNumber / 100)}
      />
      <output aria-hidden="true">{valueText}</output>
    </div>
  );
}

/**
 * Shared top audio control bar mounted across all `/games/*` routes.
 * - Automatically unlocks Web Audio on the first mobile/desktop user gesture.
 * - One-tap master mute toggle + expandable BGM / SFX / Haptics popover persisted to localStorage.
 */
export function GameAudioBar() {
  const settings = useSoundSettings();
  const gameBgmKey = useSelectedBgmKey();
  const gameSoundtrack = SOUNDTRACK_PREVIEWS.find(
    (option) => resolveBgmTrack(option.gameId, option.variant)?.key === gameBgmKey,
  );
  const [open, setOpen] = useState(false);
  const [pegStep, setPegStep] = useState(0);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const popoverId = useId();
  const previewSelectId = useId();
  const [previewChoice, setPreviewChoice] = useState<{ id: string; gameKey: string | null } | null>(
    null,
  );
  const [previewing, setPreviewing] = useState(false);
  const previewToken = useRef<number | null>(null);
  const previewId =
    previewChoice && previewChoice.gameKey === gameBgmKey
      ? previewChoice.id
      : (gameSoundtrack?.id ?? SOUNDTRACK_PREVIEWS[0]!.id);
  const preview = SOUNDTRACK_PREVIEWS.find((p) => p.id === previewId) ?? SOUNDTRACK_PREVIEWS[0]!;

  const stopPreview = useCallback(() => {
    if (previewToken.current !== null) {
      soundManager.releaseBgm(previewToken.current, { fadeOutMs: 250 });
      previewToken.current = null;
    }
    setPreviewing(false);
  }, []);

  const startPreview = useCallback((id: string) => {
    const target = SOUNDTRACK_PREVIEWS.find((p) => p.id === id);
    if (!target) return;
    if (previewToken.current !== null) soundManager.releaseBgm(previewToken.current);
    soundManager.unlockAudio();
    const current = soundManager.getSettings();
    // Pressing play is an explicit request to hear music.
    if (current.muted || !current.bgmEnabled)
      soundManager.updateSettings({ muted: false, bgmEnabled: true });
    previewToken.current = soundManager.requestBgm(target.gameId, {
      variant: target.variant ?? null,
      fadeOutMs: 250,
      scope: "preview",
    });
    setPreviewing(true);
  }, []);

  // The preview stops when the mixer closes or the bar unmounts (route change), and the game's own
  // soundtrack (if any) resumes underneath.
  useEffect(() => {
    if (!open) {
      stopPreview();
      setPreviewChoice(null);
    }
  }, [open, stopPreview]);
  useEffect(() => {
    stopPreview();
    setPreviewChoice(null);
  }, [gameBgmKey, stopPreview]);
  useEffect(() => stopPreview, [stopPreview]);

  useEffect(() => {
    soundManager.installAutoUnlock();
  }, []);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!wrapRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const effectiveSilent = settings.muted || (!settings.bgmEnabled && !settings.sfxEnabled);

  return (
    <div ref={wrapRef} className={styles.barWrap} aria-label="웹게임 사운드 설정">
      <div className={styles.pillGroup}>
        <button
          type="button"
          className={styles.muteBtn}
          data-muted={effectiveSilent}
          aria-pressed={settings.muted}
          aria-label={settings.muted ? "전체 소리 켜기" : "전체 음소거"}
          title={settings.muted ? "전체 소리 켜기" : "전체 음소거 (원탭)"}
          onClick={() => {
            soundManager.unlockAudio();
            soundManager.toggleMute();
          }}
        >
          {effectiveSilent ? (
            <VolumeX size={15} aria-hidden="true" />
          ) : (
            <Volume2 size={15} aria-hidden="true" />
          )}
          <span>{settings.muted ? "음소거됨" : "사운드 ON"}</span>
        </button>

        <button
          type="button"
          className={styles.mixerBtn}
          aria-expanded={open}
          aria-controls={popoverId}
          aria-label="BGM 및 효과음 세부 설정"
          title="BGM / 효과음 세부 조절"
          onClick={() => {
            soundManager.unlockAudio();
            soundManager.play("ui_click", { intensity: 0.7 });
            setOpen((prev) => !prev);
          }}
        >
          <SlidersHorizontal size={14} aria-hidden="true" />
          <span>세부 설정</span>
        </button>
      </div>

      {open && (
        <div id={popoverId} className={styles.popover} role="dialog" aria-label="오디오 믹서">
          <div className={styles.popHead}>
            <strong>게임 사운드 · 타격감 설정</strong>
            <span>자동 저장됨</span>
          </div>

          {/* BGM Channel */}
          <div className={styles.channel}>
            <div className={styles.channelTop}>
              <span className={styles.channelLabel}>
                <Music2 size={14} aria-hidden="true" /> BGM (배경음악)
              </span>
              <button
                type="button"
                className={styles.toggleChip}
                aria-pressed={settings.bgmEnabled && !settings.muted}
                onClick={() => {
                  soundManager.unlockAudio();
                  if (settings.muted)
                    soundManager.updateSettings({ muted: false, bgmEnabled: true });
                  else soundManager.toggleBgm();
                }}
              >
                {settings.bgmEnabled && !settings.muted ? "ON" : "OFF"}
              </button>
            </div>
            {gameSoundtrack && (
              <small className={styles.channelHint} aria-live="polite">
                현재 게임 BGM · {gameSoundtrack.label}
              </small>
            )}
            {!settings.bgmTouched && !settings.bgmEnabled && (
              <small className={styles.channelHint}>
                여러 폰의 음악이 겹치지 않게 참가자 기기는 BGM이 기본으로 꺼져 있어요.
              </small>
            )}
            <VolumeSlider
              label="BGM 볼륨"
              volume={settings.bgmVolume}
              disabled={settings.muted}
              onChange={(value) => soundManager.setBgmVolume(value)}
            />
          </div>

          {/* SFX Channel */}
          <div className={styles.channel}>
            <div className={styles.channelTop}>
              <span className={styles.channelLabel}>
                <Sparkles size={14} aria-hidden="true" /> 효과음 (SFX)
              </span>
              <button
                type="button"
                className={styles.toggleChip}
                aria-pressed={settings.sfxEnabled && !settings.muted}
                onClick={() => {
                  soundManager.unlockAudio();
                  if (settings.muted)
                    soundManager.updateSettings({ muted: false, sfxEnabled: true });
                  else soundManager.toggleSfx();
                }}
              >
                {settings.sfxEnabled && !settings.muted ? "ON" : "OFF"}
              </button>
            </div>
            <VolumeSlider
              label="효과음 볼륨"
              volume={settings.sfxVolume}
              disabled={settings.muted}
              onChange={(value) => soundManager.setSfxVolume(value)}
            />
          </div>

          {/* Haptics toggle */}
          <div className={styles.channel}>
            <div className={styles.channelTop}>
              <span className={styles.channelLabel}>
                <Smartphone size={14} aria-hidden="true" /> 모바일 진동 (타격감)
              </span>
              <button
                type="button"
                className={styles.toggleChip}
                aria-pressed={settings.hapticsEnabled && !settings.muted}
                onClick={() =>
                  soundManager.updateSettings({ hapticsEnabled: !settings.hapticsEnabled })
                }
              >
                {settings.hapticsEnabled && !settings.muted ? "ON" : "OFF"}
              </button>
            </div>
          </div>

          {/* Per-game soundtrack & signature cue preview */}
          <div className={styles.testBox}>
            <label htmlFor={previewSelectId}>
              <small>게임별 음악 · 효과음 미리 듣기</small>
            </label>
            <div className={styles.previewRow}>
              <select
                id={previewSelectId}
                className={styles.previewSelect}
                value={previewId}
                onChange={(event) => {
                  const next = event.currentTarget.value;
                  setPreviewChoice({ id: next, gameKey: gameBgmKey });
                  if (previewing) startPreview(next);
                }}
              >
                {SOUNDTRACK_PREVIEWS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className={styles.testBtn}
                aria-pressed={previewing}
                onClick={() => (previewing ? stopPreview() : startPreview(previewId))}
              >
                {previewing ? (
                  <Square size={11} aria-hidden="true" />
                ) : (
                  <Play size={11} aria-hidden="true" />
                )}
                {previewing ? "정지" : "음악"}
              </button>
              <button
                type="button"
                className={styles.testBtn}
                disabled={settings.muted || !settings.sfxEnabled}
                onClick={() => {
                  soundManager.unlockAudio();
                  soundManager.play(preview.cue, { gameId: preview.gameId, throttleMs: 0 });
                }}
              >
                효과음
              </button>
            </div>
            <small className={styles.previewGenre}>
              {soundtrackDescription(preview.gameId, preview.variant)}
            </small>
          </div>

          {/* Quick Sound Test */}
          <div className={styles.testBox}>
            <small>효과음 미리 듣기 (외부 파일 없이 실시간 합성)</small>
            <div className={styles.testGrid}>
              <button
                type="button"
                className={styles.testBtn}
                disabled={settings.muted || !settings.sfxEnabled}
                onClick={() => juice.click()}
              >
                클릭
              </button>
              <button
                type="button"
                className={styles.testBtn}
                disabled={settings.muted || !settings.sfxEnabled}
                onClick={() => juice.bounce()}
              >
                젤리팝
              </button>
              <button
                type="button"
                className={styles.testBtn}
                disabled={settings.muted || !settings.sfxEnabled}
                onClick={() => {
                  const next = (pegStep + 1) % 8;
                  setPegStep(next);
                  juice.clank({ pitchStep: pegStep });
                }}
              >
                금속 콤보
              </button>
              <button
                type="button"
                className={styles.testBtn}
                disabled={settings.muted || !settings.sfxEnabled}
                onClick={() => juice.beep(2)}
              >
                카운트다운
              </button>
              <button
                type="button"
                className={styles.testBtn}
                disabled={settings.muted || !settings.sfxEnabled}
                onClick={() => juice.reveal()}
              >
                반전 공개
              </button>
              <button
                type="button"
                className={styles.testBtn}
                disabled={settings.muted || !settings.sfxEnabled}
                onClick={() => juice.correct()}
              >
                정답
              </button>
              <button
                type="button"
                className={styles.testBtn}
                disabled={settings.muted || !settings.sfxEnabled}
                onClick={() => juice.win()}
              >
                당첨
              </button>
              <button
                type="button"
                className={styles.testBtn}
                disabled={settings.muted || !settings.sfxEnabled}
                onClick={() => juice.penalty()}
              >
                벌칙
              </button>
            </div>
          </div>

          <p className={styles.note}>
            모임 테이블에서 여러 폰이 함께 켜져 있다면 한 대만 소리를 켜고 나머지는 원탭 음소거해
            보세요.
          </p>
        </div>
      )}
    </div>
  );
}
