"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Music2, SlidersHorizontal, Smartphone, Sparkles, Volume2, VolumeX } from "lucide-react";
import { juice } from "@/lib/juiceHelper";
import { soundManager, useSoundSettings } from "@/lib/soundManager";
import styles from "./game-audio-bar.module.css";

/**
 * Shared top audio control bar mounted across all `/games/*` routes.
 * - Automatically unlocks Web Audio on the first mobile/desktop user gesture.
 * - One-tap master mute toggle + expandable BGM / SFX / Haptics popover persisted to localStorage.
 */
export function GameAudioBar({ inline = false }: { inline?: boolean } = {}) {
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
          {!inline && <span>{settings.muted ? "음소거됨" : "사운드 ON"}</span>}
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
          {!inline && <span>세부 설정</span>}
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
            <div className={styles.sliderRow}>
              <input
                type="range"
                aria-label="BGM 볼륨"
                min={0}
                max={100}
                value={Math.round(settings.bgmVolume * 100)}
                disabled={settings.muted}
                onChange={(e) => soundManager.setBgmVolume(Number(e.target.value) / 100)}
              />
              <output>{Math.round(settings.bgmVolume * 100)}%</output>
            </div>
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
            <div className={styles.sliderRow}>
              <input
                type="range"
                aria-label="효과음 볼륨"
                min={0}
                max={100}
                value={Math.round(settings.sfxVolume * 100)}
                disabled={settings.muted}
                onChange={(e) => soundManager.setSfxVolume(Number(e.target.value) / 100)}
              />
              <output>{Math.round(settings.sfxVolume * 100)}%</output>
            </div>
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
            <small>효과음 미리 듣기</small>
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
