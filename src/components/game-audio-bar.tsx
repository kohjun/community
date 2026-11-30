"use client";

import { useEffect, useId, useRef, useState, type CSSProperties } from "react";
import { Music2, SlidersHorizontal, Smartphone, Sparkles, Volume2, VolumeX } from "lucide-react";
import { juice } from "@/lib/juiceHelper";
import { soundManager, useSoundSettings } from "@/lib/soundManager";
import styles from "./game-audio-bar.module.css";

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
  const [open, setOpen] = useState(false);
  const [pegStep, setPegStep] = useState(0);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const popoverId = useId();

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
