"use client";

import {
  plannedCourse,
  visiblePracticeSubjects,
  courseCopy,
} from "../modules/practice/ui/course-presentation";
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

export function SubjectPracticeEntry({
  russian,
  informatics,
}: {
  russian: boolean;
  informatics: boolean;
}) {
  if (!russian && !informatics) return <HomePracticeEntry />;
  return <SubjectChooser russian={russian} informatics={informatics} />;
}

function SubjectChooser({
  russian,
  informatics,
}: {
  russian: boolean;
  informatics: boolean;
}) {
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
      if (
        preferred &&
        visiblePracticeSubjects(russian, informatics).includes(preferred)
      )
        setSubject(preferred);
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
              value && "plan" in value
                ? (plannedCourse(value.plan) ?? "mathematics")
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
  }, [ownerReady, retry, russian, informatics]);

  function choose(value: PracticeSubject) {
    setSubject(value);
    savePracticeSubjectPreference(value);
  }

  return (
    <>
      <fieldset className={styles["subject-picker"]}>
        <legend>Предмет · 5 класс</legend>
        {visiblePracticeSubjects(russian, informatics).map((value) => (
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
            <h1>{PRACTICE_COURSES[subject].label}</h1>
            {!ownerReady && (
              <Link
                className={styles.primary}
                href={
                  publicEntry
                    ? `/practice?grade=5&subject=${subject}`
                    : "/practice"
                }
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
                  {courseCopy[status.subject].continue}
                </Link>
              ) : (
                <Link
                  className={styles.primary}
                  href={`/practice?grade=5&subject=${subject}`}
                >
                  Начать тренировку · 3 задачи
                </Link>
              ))}
          </section>
          <HomePracticeProgress subject={subject} enabled={ownerReady} />
        </div>
      )}
    </>
  );
}
