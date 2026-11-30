"use client";

import { useEffect, useRef, useState } from "react";
import { Music2, VolumeX } from "lucide-react";
import styles from "./clocktower-stage.module.css";

export function ClocktowerMusic() {
  const music = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [unavailable, setUnavailable] = useState(false);

  useEffect(() => {
    const audio = music.current;
    const stopWhenHidden = () => {
      if (document.hidden) audio?.pause();
    };
    document.addEventListener("visibilitychange", stopWhenHidden);
    return () => {
      document.removeEventListener("visibilitychange", stopWhenHidden);
      audio?.pause();
    };
  }, []);

  return (
    <>
      <audio
        ref={music}
        src="/games/clocktower/clockwork-chase.mp3"
        preload="none"
        loop
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
      />
      <button
        type="button"
        className={styles.iconBtn}
        aria-pressed={playing}
        aria-label="배경 음악"
        onClick={() => {
          const audio = music.current;
          if (!audio) return;
          if (!audio.paused) audio.pause();
          else {
            setUnavailable(false);
            audio.volume = 0.42;
            void audio.play().catch((error: unknown) => {
              if (!(error instanceof DOMException && error.name === "AbortError"))
                setUnavailable(true);
            });
          }
        }}
      >
        {playing ? (
          <Music2 size={15} aria-hidden="true" />
        ) : (
          <VolumeX size={15} aria-hidden="true" />
        )}
        BGM
      </button>
      {unavailable && (
        <span className={styles.audioError} role="status">
          음악을 재생하지 못했어요.
        </span>
      )}
    </>
  );
}
