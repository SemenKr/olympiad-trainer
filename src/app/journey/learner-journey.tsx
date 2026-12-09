"use client";

import { useEffect, useState } from "react";
import { readServerPracticeJourney } from "../../modules/learner/progress-client";
import { ProgressPracticeJourney } from "../../modules/practice/ui/practice-journey";
import { ensureServerProgressImported } from "../../modules/practice/ui/server-progress-import";
import styles from "../page.module.scss";

export function LearnerJourney() {
  const [xp, setXp] = useState<number | "error" | null>(null);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let active = true;
    void ensureServerProgressImported()
      .then(readServerPracticeJourney)
      .then(
        (value) => {
          if (active) setXp(value);
        },
        () => {
          if (active) setXp("error");
        },
      );
    return () => {
      active = false;
    };
  }, [retry]);

  if (xp === null) return <p role="status">Загружаем путешествие…</p>;
  if (xp === "error")
    return (
      <div>
        <p role="alert">Не удалось загрузить путешествие.</p>
        <button
          className={styles.secondary}
          type="button"
          onClick={() => {
            setXp(null);
            setRetry((count) => count + 1);
          }}
        >
          Повторить
        </button>
      </div>
    );
  return <ProgressPracticeJourney totalXp={xp} />;
}
