"use client";

import {
  plannedCourse,
  courseCopy,
} from "../modules/practice/ui/course-presentation";
import Link from "next/link";
import { useEffect, useState } from "react";
import { HomePracticeProgress } from "./home-practice-action";
import { useLearnerViewReady } from "./identity/learner-view-readiness";
import {
  readVerifiedPracticeSessionSnapshot,
  type PracticeTransition,
} from "../modules/practice/ui/practice-session-storage";
import {
  PRACTICE_COURSES,
  type PracticeSubject,
} from "../modules/practice/domain/practice-course";
import styles from "./page.module.scss";
import { courseHref } from "../modules/practice/ui/course-routes";
import { PracticeTransitionEntry } from "../modules/practice/ui/practice-transition-entry";
import { verifyPersistedReasoningCheckpointObservation } from "./practice/actions";
import { savePracticeSubjectPreference } from "../modules/practice/ui/practice-subject-preference";

export function CoursePracticeEntry({
  subject,
}: {
  subject: Exclude<PracticeSubject, "mathematics">;
}) {
  const ownerReady = useLearnerViewReady();
  const practiceHref = courseHref(subject) + "/practice";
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
  useEffect(() => {
    if (!ownerReady) return;
    let active = true;
    queueMicrotask(async () => {
      if (!active) return;
      savePracticeSubjectPreference(subject);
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
  }, [ownerReady, retry, subject]);

  return (
    <div className={styles.content}>
      <section className={styles["subject-entry"]}>
        <h1>{PRACTICE_COURSES[subject].label}</h1>
        {!ownerReady && (
          <Link className={styles.primary} href={practiceHref}>
            Открыть тренировку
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
            <Link
              className={styles.primary}
              href={status.subject === subject ? practiceHref : "/practice"}
            >
              {courseCopy[status.subject].continue}
            </Link>
          ) : (
            <Link className={styles.primary} href={practiceHref}>
              Начать тренировку · 3 задачи
            </Link>
          ))}
      </section>
      <HomePracticeProgress subject={subject} enabled={ownerReady} />
    </div>
  );
}
