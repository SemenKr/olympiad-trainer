import type { Metadata } from "next";
import Link from "next/link";
import { SelectedCourseProgress } from "../../modules/practice/ui/selected-course-progress";
import { russianPracticeAdmissionEnabled } from "../../modules/practice/server/russian-practice-admission";
import { RussianProgress } from "../../modules/practice/ui/russian-progress";
import { readPracticeSubject } from "../../modules/practice/domain/practice-course";
import { ProgressOverview } from "@/modules/practice/ui/progress-overview";
import { recoveryEnabled } from "../../modules/learner/server/recovery-security";
import styles from "../page.module.scss";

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
  if (selected && russianPracticeAdmissionEnabled()) {
    return (
      <SelectedCourseProgress
        recoveryAvailable={recoveryAvailable}
        subject={subject === undefined ? undefined : selected}
      />
    );
  }
  return selected === "russian" ? (
    <RussianProgress
      recoveryAvailable={recoveryAvailable}
      subjectNavigation={
        <Link
          className={styles.secondary}
          href="/progress?grade=5&subject=mathematics"
        >
          Прогресс по математике
        </Link>
      }
    />
  ) : selected === "mathematics" ? (
    <ProgressOverview recoveryAvailable={recoveryAvailable} />
  ) : (
    <main>
      <h1>Этот курс пока недоступен</h1>
      <Link href="/">Выбрать предмет</Link>
    </main>
  );
}
