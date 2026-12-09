import { courseCopy } from "./course-presentation";
import Link from "next/link";
import type { PracticeTransition } from "./practice-session-storage";
import styles from "../../../app/page.module.scss";

export function PracticeTransitionEntry({
  pending,
  subject,
}: PracticeTransition) {
  return (
    <section aria-label="Текущая тренировка">
      <p role="status">
        {pending ? "Завершение" : "Начало"} тренировки{" "}
        {courseCopy[subject].topic} ещё сохраняется.
      </p>
      <Link className={styles.primary} href="/practice">
        {pending ? "Повторить сохранение" : courseCopy[subject].continue}
      </Link>
    </section>
  );
}
