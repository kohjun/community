"use client";

import { useId, useState } from "react";
import {
  Camera,
  ChevronDown,
  Check,
  Dumbbell,
  FerrisWheel,
  Gamepad2,
  LayoutGrid,
  Music2,
  Palette,
  PawPrint,
  Sparkles,
  Ticket,
  Trees,
  Users,
  Utensils,
  Wine,
  type LucideIcon,
} from "lucide-react";
import { LIGHTNING_CATEGORIES, type LightningCategorySlug } from "@/domain/lightning-categories";

const CATEGORY_ICONS: Record<LightningCategorySlug, LucideIcon> = {
  "food-cafe": Utensils,
  drinks: Wine,
  games: Gamepad2,
  culture: Ticket,
  sports: Dumbbell,
  outdoors: Trees,
  crafting: Palette,
  music: Music2,
  photography: Camera,
  pets: PawPrint,
  attractions: FerrisWheel,
  social: Users,
  other: Sparkles,
};

export function LightningCategoryIcon({
  slug,
  size = 20,
}: {
  slug: LightningCategorySlug | null | undefined;
  size?: number;
}) {
  const Icon = CATEGORY_ICONS[slug ?? "other"];
  return <Icon size={size} strokeWidth={1.8} aria-hidden="true" />;
}

// Leave one of the six visible slots for the "전체 활동" option.
const COLLAPSED_CATEGORIES = 5;

export interface LightningCategoryPickerProps {
  value: LightningCategorySlug | "";
  onChange: (value: LightningCategorySlug | "") => void;
  variant?: "browse" | "form";
  disabled?: boolean;
}

export function LightningCategoryPicker({
  value,
  onChange,
  variant = "browse",
  disabled = false,
}: LightningCategoryPickerProps) {
  const [expanded, setExpanded] = useState(false);
  const gridId = useId();
  if (variant === "form") {
    return (
      <fieldset
        className="lightning-category-picker lightning-category-picker--form"
        disabled={disabled}
      >
        <legend className="lightning-category-legend">
          활동 카테고리
          <span className="lightning-category-required">필수</span>
        </legend>
        <div className="lightning-category-grid ui-segments" data-segment-layout="grid">
          {LIGHTNING_CATEGORIES.map((category) => (
            <label key={category.slug} className="lightning-category-radio lightning-category-tile">
              <input
                type="radio"
                name="activityCategory"
                value={category.slug}
                checked={value === category.slug}
                onChange={() => onChange(category.slug)}
                required
              />
              <span className="lightning-category-icon">
                <LightningCategoryIcon slug={category.slug} size={19} />
              </span>
              <span className="lightning-category-label">{category.name}</span>
              {value === category.slug && (
                <Check className="lightning-category-check" size={13} aria-hidden="true" />
              )}
            </label>
          ))}
        </div>
      </fieldset>
    );
  }

  const selected = LIGHTNING_CATEGORIES.find((category) => category.slug === value);
  const visible = LIGHTNING_CATEGORIES.slice(0, COLLAPSED_CATEGORIES);
  // Keep a deep link or a selection from the expanded list visible after collapsing.
  if (selected && !visible.includes(selected)) visible[visible.length - 1] = selected;

  return (
    <section
      className="lightning-category-picker lightning-category-picker--browse"
      aria-label="활동"
    >
      <div
        id={gridId}
        className="lightning-category-grid ui-segments"
        data-segment-layout="grid"
        data-collapsed={!expanded}
        role="group"
        aria-label="활동 선택"
      >
        <button
          type="button"
          className="lightning-category-tile"
          aria-pressed={value === ""}
          onClick={() => onChange("")}
          disabled={disabled}
        >
          <span className="lightning-category-icon">
            <LayoutGrid size={18} aria-hidden="true" />
          </span>
          <span className="lightning-category-label">전체 활동</span>
          {!value && <Check className="lightning-category-check" size={14} aria-hidden="true" />}
        </button>
        {(expanded ? LIGHTNING_CATEGORIES : visible).map((category) => (
          <button
            key={category.slug}
            type="button"
            className="lightning-category-tile"
            aria-pressed={value === category.slug}
            onClick={() => onChange(category.slug)}
            disabled={disabled}
          >
            <span className="lightning-category-icon">
              <LightningCategoryIcon slug={category.slug} size={18} />
            </span>
            <span className="lightning-category-label">{category.name}</span>
            {value === category.slug && (
              <Check className="lightning-category-check" size={14} aria-hidden="true" />
            )}
          </button>
        ))}
      </div>
      {LIGHTNING_CATEGORIES.length > COLLAPSED_CATEGORIES && (
        <button
          type="button"
          className="lightning-category-toggle"
          aria-expanded={expanded}
          aria-controls={gridId}
          onClick={() => setExpanded((open) => !open)}
        >
          {expanded ? "접기" : "더보기"}
          <ChevronDown size={16} aria-hidden="true" />
        </button>
      )}
    </section>
  );
}
