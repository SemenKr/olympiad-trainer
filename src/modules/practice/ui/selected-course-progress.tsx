"use client";

import { useEffect, useState } from "react";
import type { PracticeSubject } from "../domain/practice-course";
import { ProgressOverview } from "./progress-overview";
import { RussianProgress } from "./russian-progress";
import { readPracticeSubjectPreference } from "./practice-subject-preference";

export function SelectedCourseProgress({
  recoveryAvailable,
}: {
  recoveryAvailable: boolean;
}) {
  const [subject, setSubject] = useState<PracticeSubject | null>(null);
  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (active) setSubject(readPracticeSubjectPreference() ?? "mathematics");
    });
    return () => {
      active = false;
    };
  }, []);
  if (!subject)
    return (
      <main>
        <p role="status">Загружаем прогресс…</p>
      </main>
    );
  return subject === "russian" ? (
    <RussianProgress recoveryAvailable={recoveryAvailable} />
  ) : (
    <ProgressOverview recoveryAvailable={recoveryAvailable} />
  );
}
