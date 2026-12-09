"use client";

import { useEffect, useState } from "react";
import {
  readServerCourseProgress,
  readServerRecentPracticeEpisodes,
} from "../../learner/progress-client";
import {
  PRACTICE_COURSES,
  type PracticeSubject,
} from "../domain/practice-course";
import type { RecentPracticeEpisode } from "../server/learner-progress-persistence";
import { RecentPracticeHistory } from "./progress-overview";
import { ensureServerProgressImported } from "./server-progress-import";
import styles from "./progress-overview.module.scss";

export function CourseHistory({ subject }: { subject: PracticeSubject }) {
  const [history, setHistory] = useState<
    readonly RecentPracticeEpisode[] | "error" | null
  >(null);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let active = true;
    void ensureServerProgressImported()
      .then(() =>
        subject === "mathematics"
          ? readServerRecentPracticeEpisodes()
          : readServerCourseProgress(subject).then(({ history }) => history),
      )
      .then(
        (episodes) => {
          if (active) setHistory(episodes);
        },
        () => {
          if (active) setHistory("error");
        },
      );
    return () => {
      active = false;
    };
  }, [retry, subject]);

  return (
    <main className={styles.progress} aria-busy={history === null}>
      <h1>История тренировок</h1>
      {history === null ? (
        <p role="status">Загружаем историю…</p>
      ) : history === "error" ? (
        <section className={styles.error}>
          <p role="alert">Не удалось загрузить историю.</p>
          <button
            className={styles.secondary}
            type="button"
            onClick={() => {
              setHistory(null);
              setRetry((count) => count + 1);
            }}
          >
            Повторить
          </button>
        </section>
      ) : history.length ? (
        <RecentPracticeHistory
          episodes={history}
          subject={PRACTICE_COURSES[subject].label}
        />
      ) : (
        <p>В этом курсе пока нет завершённых тренировок.</p>
      )}
    </main>
  );
}
