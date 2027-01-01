"use client";

import { useId, type ReactNode } from "react";
import type { GameGlyph } from "@/domain/game-glyphs";
import { GameMark } from "./party-game-marks";
import styles from "./party-game-controls.module.css";

export function GameSettingSection({
  title,
  icon,
  children,
}: {
  title: string;
  icon: GameGlyph;
  children: ReactNode;
}) {
  return (
    <section className={styles.section} aria-label={title}>
      <h3 className={styles.sectionHeading}>
        <GameMark name={icon} size={19} />
        {title}
      </h3>
      {children}
    </section>
  );
}

export function GameSettingChoice<T extends string | number>({
  label,
  options,
  value,
  disabled,
  onChange,
  cards = false,
}: {
  label: string;
  options: readonly { value: T; label: string; detail?: string; icon?: GameGlyph }[];
  value: T;
  disabled: boolean;
  onChange: (value: T) => void;
  cards?: boolean;
}) {
  const name = useId();
  return (
    <fieldset className={styles.choice} disabled={disabled}>
      <legend>{label}</legend>
      <div className={cards ? styles.courseOptions : "ui-segments"}>
        {options.map((option) => (
          <label key={option.value} className={cards ? styles.option : undefined}>
            <input
              className={styles.controlInput}
              type="radio"
              name={name}
              value={option.value}
              checked={value === option.value}
              onChange={() => onChange(option.value)}
            />
            {option.icon && <GameMark name={option.icon} size={18} />}
            {option.label}
            {option.detail && <small>{option.detail}</small>}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function GameSettingSwitch({
  label,
  detail,
  icon,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  detail?: string;
  icon: GameGlyph;
  checked: boolean;
  disabled: boolean;
  onChange: (checked: boolean) => void;
}) {
  const description = useId();
  return (
    <label className={styles.toggle}>
      <GameMark name={icon} size={20} />
      <span>
        <strong>{label}</strong>
        {detail && <small id={description}>{detail}</small>}
      </span>
      <input
        type="checkbox"
        {...{ switch: "" }}
        role="switch"
        className={styles.controlInput}
        aria-label={label}
        aria-describedby={detail ? description : undefined}
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
      />
      <span className={styles.track} aria-hidden="true" />
    </label>
  );
}
