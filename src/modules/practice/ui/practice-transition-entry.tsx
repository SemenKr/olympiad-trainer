import Link from "next/link";
import type { PracticeTransition } from "./practice-session-storage";
import styles from "../../../app/page.module.scss";

export function PracticeTransitionEntry({
  pending,
  subject,
}: PracticeTransition) {
  const russian = subject === "russian";
  return (
    <section aria-label="Текущая тренировка">
      <p role="status">
        {pending
          ? russian
            ? "Завершение тренировки по русскому языку ещё сохраняется."
            : "Завершение тренировки по математике ещё сохраняется."
          : "Начало тренировки по русскому языку ещё сохраняется."}
      </p>
      <Link className={styles.primary} href="/practice">
        {pending ? "Повторить сохранение" : "Продолжить русский язык"}
      </Link>
    </section>
  );
}
