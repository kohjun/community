import { BookOpen, ChevronDown } from "lucide-react";
import { MAFIA_ROLE_META, type MafiaRole } from "@/domain/mafia-game";
import { MafiaRoleMark } from "./party-game-marks";
import styles from "./mafia-game-stage.module.css";

export function MafiaRoleGuide() {
  return (
    <details className={styles.roleGuide}>
      <summary>
        <BookOpen size={16} aria-hidden="true" /> 역할 안내{" "}
        <ChevronDown size={16} aria-hidden="true" />
      </summary>
      <div className={styles.guideGrid}>
        {(Object.keys(MAFIA_ROLE_META) as MafiaRole[]).map((role) => {
          const meta = MAFIA_ROLE_META[role];
          return (
            <div className={styles.guideRole} key={role} data-tone={meta.tone}>
              <div>
                <MafiaRoleMark role={role} />
                <strong>{meta.name}</strong>{" "}
                <small>
                  {meta.team === "citizens"
                    ? "시민 팀"
                    : meta.team === "mafia"
                      ? "마피아 팀"
                      : "개인"}
                </small>
              </div>
              <p>{meta.mission}</p>
              <p>{meta.nightPrompt}</p>
              {role === "doctor" && <small>5명 이상일 때 등장</small>}
              {role === "jester" && <small>6명 이상이며 광대 설정을 켰을 때 등장</small>}
            </div>
          );
        })}
      </div>
    </details>
  );
}
