"use client";
import {
  MAFIA_DAY_SECONDS,
  MAFIA_NIGHT_SECONDS,
  MAFIA_VOTE_SECONDS,
  mafiaRoleCountsSummary,
  type MafiaSettings,
} from "@/domain/mafia-game";
import styles from "./snap-pang-settings-fields.module.css";

export function MafiaSettingsFields({
  value,
  capacity,
  disabled = false,
  onChange,
}: {
  value: MafiaSettings;
  capacity: number;
  disabled?: boolean;
  onChange: (next: Partial<MafiaSettings>) => void;
}) {
  return (
    <div className={styles.group}>
      <div className={styles.selectGrid}>
        <label>
          밤 행동 시간
          <select
            aria-label="마피아 밤 시간"
            value={value.nightSeconds}
            disabled={disabled}
            onChange={(e) =>
              onChange({ nightSeconds: Number(e.target.value) as MafiaSettings["nightSeconds"] })
            }
          >
            {MAFIA_NIGHT_SECONDS.map((sec) => (
              <option key={sec} value={sec}>
                {sec}초
              </option>
            ))}
          </select>
        </label>
        <label>
          낮 토론 시간
          <select
            aria-label="마피아 낮 토론 시간"
            value={value.daySeconds}
            disabled={disabled}
            onChange={(e) =>
              onChange({ daySeconds: Number(e.target.value) as MafiaSettings["daySeconds"] })
            }
          >
            {MAFIA_DAY_SECONDS.map((sec) => (
              <option key={sec} value={sec}>
                {sec >= 60 ? `${sec / 60}분${sec % 60 ? ` ${sec % 60}초` : ""}` : `${sec}초`}
              </option>
            ))}
          </select>
        </label>
        <label>
          투표 제한시간
          <select
            aria-label="마피아 투표 제한시간"
            value={value.voteSeconds}
            disabled={disabled}
            onChange={(e) =>
              onChange({ voteSeconds: Number(e.target.value) as MafiaSettings["voteSeconds"] })
            }
          >
            {MAFIA_VOTE_SECONDS.map((sec) => (
              <option key={sec} value={sec}>
                {sec}초
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className={styles.selectGrid}>
        <label className={styles.card} data-selected={value.includeJester} data-disabled={disabled}>
          <div className={styles.cardTop}>
            <span className={styles.titleRow}>
              <input
                type="checkbox"
                checked={value.includeJester}
                disabled={disabled}
                onChange={(e) => onChange({ includeJester: e.target.checked })}
              />
              🃏 광대 역할 포함 (6인 이상)
            </span>
          </div>
          <p className={styles.desc}>
            광대가 낮 투표로 처형당하면 단독 승리해 추리 긴장감이 확 올라가요.
          </p>
        </label>
        <label
          className={styles.card}
          data-selected={value.revealRoleOnDeath}
          data-disabled={disabled}
        >
          <div className={styles.cardTop}>
            <span className={styles.titleRow}>
              <input
                type="checkbox"
                checked={value.revealRoleOnDeath}
                disabled={disabled}
                onChange={(e) => onChange({ revealRoleOnDeath: e.target.checked })}
              />
              🔍 탈락 시 정체 공개
            </span>
          </div>
          <p className={styles.desc}>처형되거나 밤에 탈락한 참가자의 직업을 공개할지 선택해요.</p>
        </label>
      </div>

      <div className={styles.preview} aria-live="polite">
        <strong>{capacity}명 기준 자동 직업 배정:</strong>{" "}
        {mafiaRoleCountsSummary(capacity, value.includeJester)}
      </div>
    </div>
  );
}
