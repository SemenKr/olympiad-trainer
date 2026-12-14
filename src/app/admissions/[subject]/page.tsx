import Link from "next/link";
import { notFound } from "next/navigation";
import { isSupervisedCourseSubject } from "../../../modules/practice/domain/supervised-course-route";
import { supervisedCourseAdmissionEnabled } from "../../../modules/practice/server/supervised-course-admission";
import { PracticePageContent } from "../../practice/practice-page-content";
import { PRACTICE_COURSES } from "../../../modules/practice/domain/practice-course";
import { coursePracticeAdmissionEnabled } from "../../../modules/practice/server/russian-practice-admission";
import { courseHref } from "../../../modules/practice/ui/course-routes";
import LearnerIdentityGate from "../../identity/learner-identity-gate";
import styles from "../../page.module.scss";

export default async function SupervisedPracticePage({
  params,
}: {
  params: Promise<{ subject: string }>;
}) {
  const { subject } = await params;
  if (
    !isSupervisedCourseSubject(subject) ||
    !supervisedCourseAdmissionEnabled(subject)
  )
    notFound();

  return (
    <LearnerIdentityGate required>
      <nav
        className={`${styles.home} ${styles["course-utilities"]}`}
        aria-label="Маршрут"
      >
        <Link href="/admissions">Вступительная подготовка</Link>
        {coursePracticeAdmissionEnabled(subject) && (
          <Link href={courseHref(subject)}>
            Курс «{PRACTICE_COURSES[subject].label}»
          </Link>
        )}
      </nav>
      <PracticePageContent
        subject={subject}
        workspaceCourse={subject}
        admissions
      />
    </LearnerIdentityGate>
  );
}
