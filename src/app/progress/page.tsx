import type { Metadata } from "next";
import Link from "next/link";
import { SelectedCourseProgress } from "../../modules/practice/ui/selected-course-progress";
import {
  informaticsPracticeAdmissionEnabled,
  literaturePracticeAdmissionEnabled,
  russianPracticeAdmissionEnabled,
} from "../../modules/practice/server/russian-practice-admission";
import { visiblePracticeSubjects } from "../../modules/practice/ui/course-presentation";
import { readPracticeSubject } from "../../modules/practice/domain/practice-course";
import { ProgressOverview } from "@/modules/practice/ui/progress-overview";
import { recoveryEnabled } from "../../modules/learner/server/recovery-security";

export const metadata: Metadata = {
  title: "Прогресс",
  robots: { index: false, follow: false },
};

type ProgressQuery = Promise<Record<string, string | string[] | undefined>>;

export default function ProgressPage({
  searchParams,
}: {
  searchParams?: ProgressQuery;
}) {
  return searchParams ? (
    <ProgressCoursePage searchParams={searchParams} />
  ) : (
    <ProgressOverview recoveryAvailable={recoveryEnabled()} />
  );
}

async function ProgressCoursePage({
  searchParams,
}: {
  searchParams: ProgressQuery;
}) {
  const { grade, subject } = await searchParams;
  const recoveryAvailable = recoveryEnabled();
  const selected = readPracticeSubject(grade, subject);
  const subjects = visiblePracticeSubjects(
    russianPracticeAdmissionEnabled(),
    informaticsPracticeAdmissionEnabled(),
    literaturePracticeAdmissionEnabled(),
  );
  if (selected && !subjects.includes(selected)) subjects.push(selected);
  if (selected && subjects.length > 1) {
    return (
      <SelectedCourseProgress
        subjects={subjects}
        recoveryAvailable={recoveryAvailable}
        subject={subject === undefined ? undefined : selected}
      />
    );
  }
  return selected === "mathematics" ? (
    <ProgressOverview recoveryAvailable={recoveryAvailable} />
  ) : (
    <main>
      <h1>Этот курс пока недоступен</h1>
      <Link href="/">Выбрать предмет</Link>
    </main>
  );
}
