"use client";

import { useId } from "react";
import type { MyProfile, ProfileAgeBand, ProfileGender } from "@/domain/profile";

export function MemberChoice<T extends string>({
  label,
  options,
  value,
  onChange,
  disabled,
}: {
  label: string;
  options: readonly (readonly [T, string])[];
  value: T;
  onChange: (next: T) => void;
  disabled?: boolean;
}) {
  const name = useId();
  return (
    <fieldset className="member-choice" disabled={disabled}>
      <legend>{label}</legend>
      <div className="ui-segments">
        {options.map(([id, text]) => (
          <label key={id}>
            <input
              className="sl-sr-only"
              type="radio"
              name={name}
              value={id}
              checked={id === value}
              onChange={() => onChange(id)}
            />
            {text}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

type PrivateFields = Pick<MyProfile, "ageBand" | "gender">;

export function MemberSwitch({
  label,
  title,
  hint,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  title: string;
  hint?: string;
  checked: boolean;
  disabled: boolean;
  onChange: (next: boolean) => void;
}) {
  const hintId = useId();
  return (
    <button
      type="button"
      role="switch"
      className="member-switch-row"
      aria-checked={checked}
      aria-label={label}
      aria-describedby={hint ? hintId : undefined}
      disabled={disabled}
      onClick={() => onChange(!checked)}
    >
      <span>
        <strong>{title}</strong>
        {hint && <small id={hintId}>{hint}</small>}
      </span>
      <span className={checked ? "crew-switch is-on" : "crew-switch"} aria-hidden="true">
        <span />
      </span>
    </button>
  );
}

export function ProfilePrivateFields({
  value,
  onChange,
}: {
  value: PrivateFields;
  onChange: (patch: Partial<PrivateFields>) => void;
}) {
  return (
    <div className="member-private-fields">
      <MemberChoice<ProfileAgeBand | "">
        label="연령대"
        options={[
          ["", "선택 안 함"],
          ["20s", "20대"],
          ["30s", "30대"],
          ["40s", "40대"],
          ["50plus", "50대 이상"],
        ]}
        value={value.ageBand ?? ""}
        onChange={(ageBand) => onChange({ ageBand: ageBand || null })}
      />
      <MemberChoice<ProfileGender | "">
        label="성별"
        options={[
          ["", "선택 안 함"],
          ["female", "여성"],
          ["male", "남성"],
          ["other", "그 외"],
        ]}
        value={value.gender ?? ""}
        onChange={(gender) => onChange({ gender: gender || null })}
      />
      <p className="member-private-note">연령대와 성별은 선택 사항이며 공개되지 않아요.</p>
    </div>
  );
}
