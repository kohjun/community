"use client";

import { useState } from "react";
import {
  CLOCKTOWER_MAX_ENTRIES,
  CLOCKTOWER_COURSE_META,
  CLOCKTOWER_COURSE_STYLES,
  CLOCKTOWER_PRESETS,
  CLOCKTOWER_WIN_RULE_META,
  CLOCKTOWER_WIN_RULES,
  parseClocktowerEntriesInput,
  type ClocktowerCourseStyle,
  type ClocktowerSettings,
  type ClocktowerWinRule,
} from "@/domain/clocktower-game";
import type { GameGlyph } from "@/domain/game-glyphs";
import { GameSettingChoice, GameSettingSection } from "./party-game-controls";
import styles from "./party-game-controls.module.css";

const courseIcons: Record<ClocktowerCourseStyle, GameGlyph> = {
  classic: "tower",
  chaos: "shuffle",
  turbo: "pulse",
};

export function ClocktowerCoursePicker({
  value,
  disabled = false,
  onChange,
}: {
  value: ClocktowerCourseStyle;
  disabled?: boolean;
  onChange: (style: ClocktowerCourseStyle) => void;
}) {
  return (
    <GameSettingChoice
      label="시계탑 코스 선택"
      options={CLOCKTOWER_COURSE_STYLES.map((course) => ({
        value: course,
        label: CLOCKTOWER_COURSE_META[course].label,
        detail: CLOCKTOWER_COURSE_META[course].badge.split(" · ").at(-1)!,
        icon: courseIcons[course],
      }))}
      value={value}
      disabled={disabled}
      onChange={onChange}
      cards
    />
  );
}

export function ClocktowerSettingsFields({
  value,
  disabled = false,
  onChange,
}: {
  value: ClocktowerSettings;
  disabled?: boolean;
  onChange: (next: Partial<ClocktowerSettings>) => void;
}) {
  const [draft, setDraft] = useState<{ raw: string; parsed: string } | null>(null);
  const currentEntries = value.customEntries.join(", ");
  const needsPickCount = value.winRule === "top-n" || value.winRule === "bottom-n";

  return (
    <div className={styles.sheet}>
      <GameSettingSection title="레이스 규칙" icon="flag">
        <div className={styles.fields}>
          <label className={styles.field}>
            당첨 규칙
            <select
              aria-label="시계탑 당첨 규칙"
              value={value.winRule}
              disabled={disabled}
              onChange={(event) => onChange({ winRule: event.target.value as ClocktowerWinRule })}
            >
              {CLOCKTOWER_WIN_RULES.map((rule) => (
                <option key={rule} value={rule}>
                  {CLOCKTOWER_WIN_RULE_META[rule].label}
                </option>
              ))}
            </select>
          </label>
          {needsPickCount && (
            <label className={styles.field}>
              선정 개수
              <select
                aria-label="시계탑 선정 개수"
                value={value.pickCount}
                disabled={disabled}
                onChange={(event) => onChange({ pickCount: Number(event.target.value) })}
              >
                {Array.from({ length: 10 }, (_, index) => index + 1).map((count) => (
                  <option key={count} value={count}>
                    {count}개
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>
        <p className={styles.hint}>{CLOCKTOWER_WIN_RULE_META[value.winRule].description}</p>
        <ClocktowerCoursePicker
          value={value.courseStyle}
          disabled={disabled}
          onChange={(courseStyle) => onChange({ courseStyle })}
        />
      </GameSettingSection>

      <GameSettingSection title="구슬에 넣을 항목" icon="crowd">
        <GameSettingChoice
          label="구슬 대상"
          options={
            [
              { value: "members", label: "방 참가자", icon: "crowd" },
              { value: "custom", label: "직접 입력", icon: "pen" },
            ] as const
          }
          value={value.inputMode}
          disabled={disabled}
          onChange={(inputMode) =>
            onChange({
              inputMode,
              ...(inputMode === "custom" && value.customEntries.length < 2
                ? { customEntries: [...CLOCKTOWER_PRESETS[1]!.entries] }
                : {}),
            })
          }
        />
        {value.inputMode === "custom" && (
          <>
            <div className={styles.presets} aria-label="룰렛 예시">
              {CLOCKTOWER_PRESETS.filter((preset) => preset.id !== "bet-members").map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  disabled={disabled}
                  onClick={() => {
                    setDraft(null);
                    onChange({ customEntries: [...preset.entries], winRule: preset.defaultRule });
                  }}
                >
                  {preset.label}
                </button>
              ))}
            </div>
            <label className={styles.field}>
              이름 또는 항목
              <textarea
                aria-label="시계탑 룰렛 항목"
                disabled={disabled}
                rows={3}
                ref={(element) => {
                  element?.setCustomValidity(
                    value.customEntries.length < 2 ? "추첨할 항목을 2개 이상 입력해주세요." : "",
                  );
                }}
                value={draft?.parsed === currentEntries ? draft.raw : currentEntries}
                onChange={(event) => {
                  const raw = event.target.value;
                  const customEntries = parseClocktowerEntriesInput(raw);
                  setDraft({ raw, parsed: customEntries.join(", ") });
                  onChange({ customEntries });
                }}
                placeholder="김치찌개, 돈까스, 마라탕, 초밥"
              />
              <span className={styles.hint}>
                쉼표나 줄바꿈으로 구분하세요. 앞에서 최대 {CLOCKTOWER_MAX_ENTRIES}개까지 추첨해요.
                현재 {value.customEntries.length}개
              </span>
            </label>
          </>
        )}
      </GameSettingSection>
    </div>
  );
}
