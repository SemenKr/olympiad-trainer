"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useLearnerViewReady } from "../../../app/identity/learner-view-readiness";
import {
  PRACTICE_COURSES,
  type PracticeSubject,
} from "../domain/practice-course";
import { ProgressOverview } from "./progress-overview";
import { CourseProgress } from "./course-progress";
import {
  readPracticeSubjectPreference,
  savePracticeSubjectPreference,
} from "./practice-subject-preference";
import styles from "./progress-overview.module.scss";

export function SelectedCourseProgress({
  subjects,
  recoveryAvailable,
  subject,
}: {
  subjects: readonly PracticeSubject[];
  recoveryAvailable: boolean;
  subject?: PracticeSubject;
}) {
  const ownerReady = useLearnerViewReady();
  const [preferred, setPreferred] = useState<PracticeSubject | null>(null);
  useEffect(() => {
    if (subject) return;
    let active = true;
    queueMicrotask(() => {
      if (active) {
        setPreferred(readPracticeSubjectPreference() ?? "mathematics");
      }
    });
    return () => {
      active = false;
    };
  }, [subject, ownerReady]);

  const selected = subject ?? preferred;
  if (!selected)
    return (
      <main>
        <p role="status">Загружаем прогресс…</p>
      </main>
    );
  const subjectNavigation = (
    <nav aria-label="Предмет · 5 класс" className={styles.subjects}>
      {(subjects.includes(selected) ? subjects : [...subjects, selected]).map(
        (value) => (
          <Link
            key={value}
            aria-current={value === selected ? "page" : undefined}
            className={styles.secondary}
            href={`/progress?grade=5&subject=${value}`}
            onNavigate={() => {
              if (ownerReady) savePracticeSubjectPreference(value);
            }}
          >
            {PRACTICE_COURSES[value].label}
          </Link>
        ),
      )}
    </nav>
  );

  return selected !== "mathematics" ? (
    <CourseProgress
      key={selected}
      subject={selected}
      recoveryAvailable={recoveryAvailable}
      subjectNavigation={subjectNavigation}
    />
  ) : (
    <ProgressOverview
      recoveryAvailable={recoveryAvailable}
      subjectNavigation={subjectNavigation}
    />
  );
}
