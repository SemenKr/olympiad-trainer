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
  type UnfinishedPracticeSessionSnapshot,
} from "../modules/practice/ui/practice-session-storage";
import type { PracticeSubject } from "../modules/practice/domain/practice-course";
import styles from "./page.module.scss";
import { courseHref } from "../modules/practice/ui/course-routes";
import { PracticeTransitionEntry } from "../modules/practice/ui/practice-transition-entry";
import { verifyPersistedReasoningCheckpointObservation } from "./practice/actions";
import { savePracticeSubjectPreference } from "../modules/practice/ui/practice-subject-preference";
import { getUnfinishedPracticePosition } from "../modules/practice/ui/unfinished-practice-label";

export function CoursePracticeEntry({
  subject,
  canStart,
}: {
  subject: Exclude<PracticeSubject, "mathematics">;
  canStart: boolean;
}) {
  const ownerReady = useLearnerViewReady();
  const practiceHref = courseHref(subject) + "/practice";
  const [status, setStatus] = useState<
    | {
        kind: "ready";
        snapshot: UnfinishedPracticeSessionSnapshot | null;
        transition?: PracticeTransition;
        subject: PracticeSubject;
      }
    | { kind: "error" }
    | null
  >(null);
  const [retry, setRetry] = useState(0);
  const [previousSubject, setPreviousSubject] = useState(subject);
  if ((!ownerReady && status) || previousSubject !== subject) {
    setStatus(null);
    setPreviousSubject(subject);
  }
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
            transition,
            subject:
              value && "plan" in value
                ? (plannedCourse(value.plan) ?? "mathematics")
                : "mathematics",
            snapshot: value,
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
        <h1>Практика</h1>
        {(!ownerReady ||
          (status?.kind === "ready" &&
            !status.snapshot &&
            !status.transition)) &&
          (canStart ? (
            <>
              <p>
                Три задачи на разные навыки курса. При подборе учитываются
                завершённые тренировки.
              </p>
              <Link className={styles.primary} href={practiceHref}>
                {ownerReady
                  ? "Начать тренировку · 3 задачи"
                  : "Открыть тренировку · 3 задачи"}
              </Link>
            </>
          ) : (
            <p>Новые тренировки пока недоступны.</p>
          ))}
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
          ) : status.snapshot ? (
            <>
              <p>{getUnfinishedPracticePosition(status.snapshot)}</p>
              <Link
                className={styles.primary}
                href={
                  status.subject === subject
                    ? practiceHref + "?resume=1"
                    : "/practice"
                }
              >
                {"status" in status.snapshot
                  ? "Завершить тренировку"
                  : courseCopy[status.subject].continue}
              </Link>
            </>
          ) : null)}
      </section>
      <HomePracticeProgress subject={subject} enabled={ownerReady} />
    </div>
  );
}
