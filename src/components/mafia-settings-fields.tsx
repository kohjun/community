"use client";

import {
  MAFIA_DAY_SECONDS,
  MAFIA_NIGHT_SECONDS,
  MAFIA_VOTE_SECONDS,
  mafiaRoleCountsSummary,
  type MafiaSettings,
} from "@/domain/mafia-game";
import { GameSettingChoice, GameSettingSection, GameSettingSwitch } from "./party-game-controls";
import { MafiaRoleGuide } from "./mafia-role-guide";
import styles from "./party-game-controls.module.css";

function timeLabel(seconds: number) {
  if (seconds < 60) return `${seconds}초`;
  const minutes = Math.floor(seconds / 60);
  const remainder = seconds % 60;
  return remainder ? `${minutes}분 ${remainder}초` : `${minutes}분`;
}

function timeOptions<T extends number>(seconds: readonly T[]) {
  return seconds.map((value) => ({ value, label: timeLabel(value) }));
}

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
    <div className={styles.sheet}>
      <GameSettingSection title="라운드 시간" icon="clock">
        <GameSettingChoice
          label="밤 행동"
          options={timeOptions(MAFIA_NIGHT_SECONDS)}
          value={value.nightSeconds}
          disabled={disabled}
          onChange={(nightSeconds) => onChange({ nightSeconds })}
        />
        <GameSettingChoice
          label="낮 토론"
          options={timeOptions(MAFIA_DAY_SECONDS)}
          value={value.daySeconds}
          disabled={disabled}
          onChange={(daySeconds) => onChange({ daySeconds })}
        />
        <GameSettingChoice
          label="투표"
          options={timeOptions(MAFIA_VOTE_SECONDS)}
          value={value.voteSeconds}
          disabled={disabled}
          onChange={(voteSeconds) => onChange({ voteSeconds })}
        />
      </GameSettingSection>

      <GameSettingSection title="비밀 역할" icon="mask">
        <GameSettingSwitch
          label="광대 포함"
          detail="6명부터 등장해요. 낮 투표로 처형되면 광대가 단독 승리해요."
          icon="mask"
          checked={value.includeJester}
          disabled={disabled}
          onChange={(includeJester) => onChange({ includeJester })}
        />
        <GameSettingSwitch
          label="탈락 시 정체 공개"
          detail="밤이나 투표로 탈락한 참가자의 역할을 모두에게 알려요."
          icon="watch"
          checked={value.revealRoleOnDeath}
          disabled={disabled}
          onChange={(revealRoleOnDeath) => onChange({ revealRoleOnDeath })}
        />
        <div className={styles.summary} aria-live="polite">
          <strong>{capacity}명 기준 역할 배정</strong>
          {mafiaRoleCountsSummary(capacity, value.includeJester).replaceAll(" · ", ", ")}
        </div>
        <MafiaRoleGuide />
      </GameSettingSection>
    </div>
  );
}
