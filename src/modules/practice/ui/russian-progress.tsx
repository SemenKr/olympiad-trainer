"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { HomeNavigation } from "../../../app/home-navigation";
import { readServerRussianProgress } from "../../learner/progress-client";
import { ProgressPracticeJourney } from "./practice-journey";
import { RecentPracticeHistory } from "./progress-overview";
import { ensureServerProgressImported } from "./server-progress-import";
import styles from "./progress-overview.module.scss";
import navigationStyles from "../../../app/page.module.scss";

export function RussianProgress({
  recoveryAvailable,
}: {
  recoveryAvailable: boolean;
}) {
  const [data, setData] = useState<
    Awaited<ReturnType<typeof readServerRussianProgress>> | "error" | null
  >(null);
  const [retry, setRetry] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    let active = true;
    void ensureServerProgressImported()
      .then(readServerRussianProgress)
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
  }, [retry]);

  useEffect(() => {
    if (data) heading.current?.focus();
  }, [data]);

  return (
    <main className={styles.progress} aria-busy={data === null}>
      <HomeNavigation
        current="Мой прогресс"
        recoveryAvailable={recoveryAvailable}
      />
      <header className={styles.header}>
        <p className={styles.eyebrow}>Русский язык · 5 класс</p>
        <h1 ref={heading} tabIndex={-1}>
          Мой прогресс
        </h1>
        <Link
          className={navigationStyles.secondary}
          href="/progress?grade=5&subject=mathematics"
        >
          Прогресс по математике
        </Link>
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
          {data.progress.since ? (
            <section className={styles.history}>
              <h2>Что ты пробовал</h2>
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
            <p>Пока нет завершённых тренировок по русскому языку.</p>
          )}
          {data.history.length > 0 && (
            <RecentPracticeHistory
              episodes={data.history}
              subject="Русский язык"
            />
          )}
          <ProgressPracticeJourney totalXp={data.totalXp} />
        </>
      )}
    </main>
  );
}
