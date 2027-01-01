import { useId } from "react";

/** Native radios keep keyboard navigation and form submission in sync with the selected option. */
export function EventOptions<T extends string>({
  label,
  name,
  options,
  value,
  disabled,
  onChange,
}: {
  label: string;
  name?: string;
  options: readonly (readonly [T, string])[];
  value: T;
  disabled?: boolean;
  onChange?: (value: T) => void;
}) {
  const id = useId();
  return (
    <div className="event-options">
      <span id={id}>{label}</span>
      <div
        role="radiogroup"
        aria-labelledby={id}
        className="ui-segments"
        data-segment-layout="grid"
      >
        {options.map(([key, text]) => (
          <label key={key}>
            <input
              type="radio"
              name={name ?? id}
              value={key}
              disabled={disabled}
              {...(onChange
                ? { checked: value === key, onChange: () => onChange(key) }
                : { defaultChecked: value === key })}
            />
            {text}
          </label>
        ))}
      </div>
    </div>
  );
}
