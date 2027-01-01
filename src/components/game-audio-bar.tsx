"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Music2, SlidersHorizontal, Smartphone, Sparkles, Volume2, VolumeX, X } from "lucide-react";
import { soundManager, useSelectedBgmKey, useSoundSettings } from "@/lib/soundManager";
import styles from "./game-audio-bar.module.css";

const SOUNDTRACK_NAMES: Record<string, string | undefined> = {
  lobby: "대기실",
  clocktower: "시계탑 드롭",
  racing: "코스트 러시",
  "ice-brawl": "빙판 대난투",
  witness: "목격자는 10초",
  "secret-mission": "몰래 미션",
  foley: "효과음 제작소",
  "snap-pang": "스냅 팡",
  "mafia-night": "마피아 밤",
  "mafia-day": "마피아 낮",
  "word-liar": "제시어 라이어",
  drawing: "낙서톡",
  clue: "단서각",
  temperature: "마음의 온도",
  toast: "건배의 눈치",
  auction: "수상한 경매장",
  "mbti-intro": "MBTI 자기소개",
};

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
export function GameAudioBar({ inline = false }: { inline?: boolean } = {}) {
  const settings = useSoundSettings();
  const gameBgmKey = useSelectedBgmKey();
  const soundtrackName = gameBgmKey ? SOUNDTRACK_NAMES[gameBgmKey] : undefined;
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const popoverId = useId();
  const mixerButton = useRef<HTMLButtonElement>(null);
  function closePanel() {
    setOpen(false);
    mixerButton.current?.focus();
  }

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
      if (event.key === "Escape") closePanel();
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
    <div
      ref={wrapRef}
      className={inline ? `${styles.barWrap} ${styles.barInline}` : styles.barWrap}
      data-game-audio-bar={inline ? "inline" : "layout"}
      aria-label="웹게임 사운드 설정"
    >
      <div className={inline ? `${styles.pillGroup} ${styles.pillInline}` : styles.pillGroup}>
        <button
          type="button"
          className={styles.muteBtn}
          data-muted={effectiveSilent}
          aria-pressed={settings.muted}
          aria-label={settings.muted ? "전체 소리 켜기" : "전체 음소거"}
          title={settings.muted ? "전체 소리 켜기" : "전체 음소거"}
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
          {!inline && <span>{settings.muted ? "소리 켜기" : "음소거"}</span>}
        </button>

        <button
          type="button"
          className={styles.mixerBtn}
          ref={mixerButton}
          aria-expanded={open}
          aria-controls={popoverId}
          aria-label="소리와 진동 설정"
          title="소리와 진동 설정"
          onClick={() => {
            soundManager.unlockAudio();
            soundManager.play("ui_click", { intensity: 0.7 });
            setOpen((prev) => !prev);
          }}
        >
          <SlidersHorizontal size={14} aria-hidden="true" />
          {!inline && <span>소리 설정</span>}
        </button>
      </div>

      {open && (
        <div id={popoverId} className={styles.popover} role="group" aria-label="소리와 진동 설정">
          <div className={styles.popHead}>
            <strong>소리와 진동 설정</strong>
            <button
              type="button"
              className={styles.close}
              aria-label="소리 설정 닫기"
              onClick={closePanel}
            >
              <X size={18} aria-hidden="true" />
            </button>
          </div>

          {/* BGM Channel */}
          <div className={styles.channel}>
            <div className={styles.channelTop}>
              <span className={styles.channelLabel}>
                <Music2 size={14} aria-hidden="true" /> 배경음악
              </span>
              <button
                type="button"
                className={styles.toggleChip}
                aria-label="배경음악"
                aria-pressed={settings.bgmEnabled && !settings.muted}
                onClick={() => {
                  soundManager.unlockAudio();
                  if (settings.muted)
                    soundManager.updateSettings({ muted: false, bgmEnabled: true });
                  else soundManager.toggleBgm();
                }}
              >
                {settings.bgmEnabled && !settings.muted ? "켜짐" : "꺼짐"}
              </button>
            </div>
            {soundtrackName && (
              <small className={styles.channelHint} aria-live="polite">
                {soundtrackName}
              </small>
            )}
            {!settings.bgmTouched && !settings.bgmEnabled && (
              <small className={styles.channelHint}>
                참가자 기기에서는 배경음악이 기본으로 꺼져 있어요.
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
                <Sparkles size={14} aria-hidden="true" /> 효과음
              </span>
              <button
                type="button"
                className={styles.toggleChip}
                aria-label="효과음"
                aria-pressed={settings.sfxEnabled && !settings.muted}
                onClick={() => {
                  soundManager.unlockAudio();
                  if (settings.muted)
                    soundManager.updateSettings({ muted: false, sfxEnabled: true });
                  else soundManager.toggleSfx();
                }}
              >
                {settings.sfxEnabled && !settings.muted ? "켜짐" : "꺼짐"}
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
                <Smartphone size={14} aria-hidden="true" /> 진동
              </span>
              <button
                type="button"
                className={styles.toggleChip}
                aria-label="진동"
                aria-pressed={settings.hapticsEnabled && !settings.muted}
                onClick={() =>
                  soundManager.updateSettings({ hapticsEnabled: !settings.hapticsEnabled })
                }
              >
                {settings.hapticsEnabled && !settings.muted ? "켜짐" : "꺼짐"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
