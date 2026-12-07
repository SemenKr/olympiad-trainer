"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  HomePracticeEntry,
  HomePracticeProgress,
} from "./home-practice-action";
import { useLearnerViewReady } from "./identity/learner-view-readiness";
import { hasLocalLearnerBytes } from "../modules/learner/local-ownership";
import {
  readVerifiedPracticeSessionSnapshot,
  type PracticeTransition,
} from "../modules/practice/ui/practice-session-storage";
import {
  PRACTICE_COURSES,
  type PracticeSubject,
} from "../modules/practice/domain/practice-course";
import styles from "./page.module.scss";
import { PracticeTransitionEntry } from "../modules/practice/ui/practice-transition-entry";
import { verifyPersistedReasoningCheckpointObservation } from "./practice/actions";
import {
  readPracticeSubjectPreference,
  savePracticeSubjectPreference,
} from "../modules/practice/ui/practice-subject-preference";

const russianPractice = "/practice?grade=5&subject=russian";

export function SubjectPracticeEntry({ admission }: { admission: boolean }) {
  if (!admission) return <HomePracticeEntry />;
  return <SubjectChooser />;
}

function SubjectChooser() {
  const ownerReady = useLearnerViewReady();
  const [subject, setSubject] = useState<PracticeSubject>("mathematics");
  const [status, setStatus] = useState<
    | {
        kind: "ready";
        resume: boolean;
        transition?: PracticeTransition;
        subject: PracticeSubject;
      }
    | { kind: "error" }
    | null
  >(null);
  const [retry, setRetry] = useState(0);
  const [publicEntry, setPublicEntry] = useState(false);

  useEffect(() => {
    if (!ownerReady) {
      queueMicrotask(() => {
        try {
          setPublicEntry(!hasLocalLearnerBytes(localStorage));
        } catch {
          setPublicEntry(true);
        }
      });
      return;
    }
    let active = true;
    queueMicrotask(async () => {
      if (!active) return;
      const preferred = readPracticeSubjectPreference();
      if (preferred) setSubject(preferred);
      try {
        const { value, transition } = await readVerifiedPracticeSessionSnapshot(
          verifyPersistedReasoningCheckpointObservation,
        );
        if (active)
          setStatus({
            kind: "ready",
            resume: !!value,
            transition,
            subject:
              value && "plan" in value && value.plan?.version === 3
                ? "russian"
                : "mathematics",
          });
      } catch {
        if (active) setStatus({ kind: "error" });
      }
    });
    const refresh = () => setRetry((value) => value + 1);
    window.addEventListener("focus", refresh);
    window.addEventListener("pageshow", refresh);
    return () => {
      active = false;
      window.removeEventListener("focus", refresh);
      window.removeEventListener("pageshow", refresh);
    };
  }, [ownerReady, retry]);

  function choose(value: PracticeSubject) {
    setSubject(value);
    savePracticeSubjectPreference(value);
  }

  return (
    <>
      <fieldset className={styles["subject-picker"]}>
        <legend>Предмет · 5 класс</legend>
        {(["mathematics", "russian"] as const).map((value) => (
          <label key={value}>
            <input
              type="radio"
              name="practice-subject"
              checked={value === subject}
              onChange={() => choose(value)}
            />
            {PRACTICE_COURSES[value].label}
          </label>
        ))}
      </fieldset>
      {subject === "mathematics" ? (
        <HomePracticeEntry />
      ) : (
        <div className={styles.content}>
          <section className={styles["subject-entry"]}>
            <h1>Русский язык</h1>
            {!ownerReady && (
              <Link
                className={styles.primary}
                href={publicEntry ? russianPractice : "/practice"}
              >
                {publicEntry
                  ? "Начать тренировку · 3 задачи"
                  : "Открыть тренировку"}
              </Link>
            )}
            {ownerReady && !status && (
              <p role="status">Проверяем сохранённую тренировку…</p>
            )}
            {ownerReady && status?.kind === "error" && (
              <>
                <p role="alert">Не удалось проверить тренировку.</p>
                <button
                  className={styles.primary}
                  onClick={() => {
                    setStatus(null);
                    setRetry(retry + 1);
                  }}
                  type="button"
                >
                  Повторить
                </button>
              </>
            )}
            {ownerReady &&
              status?.kind === "ready" &&
              (status.transition ? (
                <PracticeTransitionEntry {...status.transition} />
              ) : status.resume ? (
                <Link className={styles.primary} href="/practice">
                  {status.subject === "russian"
                    ? "Продолжить русский язык"
                    : "Продолжить математику"}
                </Link>
              ) : (
                <Link className={styles.primary} href={russianPractice}>
                  Начать тренировку · 3 задачи
                </Link>
              ))}
          </section>
          <HomePracticeProgress subject="russian" enabled={ownerReady} />
        </div>
      )}
    </>
  );
}
