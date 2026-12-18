"use client";

import Link from "next/link";
import { courseHref } from "./course-routes";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  PRACTICE_COURSES,
  type CoursePracticeSubject,
} from "../domain/practice-course";
import { courseCopy } from "./course-presentation";
import { HomeNavigation } from "../../../app/home-navigation";
import { readServerCourseProgress } from "../../learner/progress-client";
import { ProgressPracticeJourney } from "./practice-journey";
import { RecentPracticeHistory } from "./progress-overview";
import { ensureServerProgressImported } from "./server-progress-import";
import styles from "./progress-overview.module.scss";
import navigationStyles from "../../../app/page.module.scss";

export function CourseProgress({
  subject,
  recoveryAvailable,
  subjectNavigation,
  workspace = false,
}: {
  subject: CoursePracticeSubject;
  recoveryAvailable?: boolean;
  subjectNavigation?: ReactNode;
  workspace?: boolean;
}) {
  const [data, setData] = useState<
    Awaited<ReturnType<typeof readServerCourseProgress>> | "error" | null
  >(null);
  const [retry, setRetry] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    let active = true;
    void ensureServerProgressImported()
      .then(() => readServerCourseProgress(subject))
      .then(
        (result) => {
          if (active) setData(result);
        },
        () => {
          if (active) setData("error");
        },
      );
    return () => {
      active = false;
    };
  }, [retry, subject]);

  useEffect(() => {
    if (data) heading.current?.focus();
  }, [data]);

  return (
    <main className={styles.progress} aria-busy={data === null}>
      {!workspace && (
        <HomeNavigation
          current="Мой прогресс"
          recoveryAvailable={recoveryAvailable}
        />
      )}
      <header className={styles.header}>
        <p className={styles.eyebrow}>
          {PRACTICE_COURSES[subject].label} · 5 класс
        </p>
        <h1 ref={heading} tabIndex={-1}>
          Мой прогресс
        </h1>
        {subjectNavigation}
        {workspace && (
          <p>
            <Link href={`${courseHref(subject)}/catalog?status=solved`}>
              Решённые задачи в каталоге
            </Link>
          </p>
        )}
      </header>
      {!data ? (
        <p role="status">Загружаем прогресс…</p>
      ) : data === "error" ? (
        <section>
          <p role="alert">Не удалось загрузить прогресс.</p>
          <button
            className={navigationStyles.primary}
            onClick={() => {
              setData(null);
              setRetry(retry + 1);
            }}
            type="button"
          >
            Повторить
          </button>
        </section>
      ) : (
        <>
          <ProgressPracticeJourney totalXp={data.totalXp} />
          {data.progress.since ? (
            <section className={styles.history}>
              <h2>Рекомендованные тренировки</h2>
              <p>
                До 50 последних тренировок с{" "}
                <time dateTime={data.progress.since}>
                  {new Date(data.progress.since).toLocaleDateString("ru-RU")}
                </time>
                .
              </p>
              <ul className={styles.episodes}>
                {data.progress.skills.map((skill) => (
                  <li key={skill.label}>
                    <h3>{skill.label}</h3>
                    <p>
                      Верных ответов: {skill.correct}. Самостоятельно:{" "}
                      {skill.unassisted}.
                    </p>
                    <p>
                      С подсказками: {skill.hinted}. Без ответа:{" "}
                      {skill.withoutSubmission}. Пропущено: {skill.skipped}.
                    </p>
                  </li>
                ))}
              </ul>
            </section>
          ) : (
            <p>
              Пока нет завершённых рекомендованных тренировок{" "}
              {courseCopy[subject].topic}.
            </p>
          )}
          {!workspace && data.history.length > 0 && (
            <RecentPracticeHistory
              episodes={data.history}
              subject={PRACTICE_COURSES[subject].label}
            />
          )}
        </>
      )}
    </main>
  );
}
