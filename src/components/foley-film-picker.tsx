"use client";

import Image from "next/image";
import { Check } from "lucide-react";
import { FOLEY_FILM_IDS, FOLEY_FILMS, type FoleyFilmId } from "@/domain/foley";
import styles from "./foley-film-picker.module.css";

export function FoleyFilmPicker({
  value,
  disabled,
  onChange,
}: {
  value: FoleyFilmId;
  disabled: boolean;
  onChange: (id: FoleyFilmId) => void;
}) {
  return (
    <fieldset className={styles.picker} disabled={disabled}>
      <legend>상영할 애니메이션</legend>
      <div className={styles.choices}>
        {FOLEY_FILM_IDS.map((id) => (
          <button
            className={styles.choice}
            key={id}
            type="button"
            aria-label={FOLEY_FILMS[id].title}
            aria-pressed={value === id}
            onClick={() => onChange(id)}
          >
            <Image src={`/images/foley/${id}.webp`} width={480} height={270} alt="" unoptimized />
            {value === id && (
              <span aria-hidden="true">
                <Check size={15} strokeWidth={3} />
              </span>
            )}
            <strong>{FOLEY_FILMS[id].title}</strong>
          </button>
        ))}
      </div>
      <p aria-live="polite">{FOLEY_FILMS[value].synopsis}</p>
    </fieldset>
  );
}
