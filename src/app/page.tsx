import { HomeCurrentPracticeLink } from "./home-practice-action";
import type { Metadata } from "next";
import {
  productDescription,
  productName,
  productOpenGraph,
} from "./site-metadata";
import Link from "next/link";
import { PRACTICE_COURSES } from "../modules/practice/domain/practice-course";
import { courseHref } from "../modules/practice/ui/course-routes";
import { visiblePracticeSubjects } from "../modules/practice/ui/course-presentation";
import {
  informaticsPracticeAdmissionEnabled,
  literaturePracticeAdmissionEnabled,
  russianPracticeAdmissionEnabled,
} from "../modules/practice/server/russian-practice-admission";
import { CourseIcon } from "./course-icon";
import styles from "./page.module.scss";
import { recoveryEnabled } from "../modules/learner/server/recovery-security";
import { visibleSupervisedCourseSubjects } from "../modules/practice/server/supervised-course-admission";

export const metadata: Metadata = {
  title: { absolute: productOpenGraph.title },
  description: productDescription,
  alternates: { canonical: "/" },
  robots: { index: true, follow: true },
  openGraph: { ...productOpenGraph, url: "/" },
};

export default function Home() {
  return (
    <main className={`${styles.home} ${styles["course-picker"]}`}>
      <header className={styles["picker-header"]}>
        <p>{productName}</p>
        <h1>Выбери курс</h1>
      </header>
      <section aria-labelledby="grade-5" className={styles["course-group"]}>
        <h2 id="grade-5">5 класс</h2>
        <ul className={styles["course-list"]} role="list">
          {visiblePracticeSubjects(
            russianPracticeAdmissionEnabled(),
            informaticsPracticeAdmissionEnabled(),
            literaturePracticeAdmissionEnabled(),
          ).map((subject) => (
            <li key={subject}>
              <Link
                className={styles["course-card"]}
                href={courseHref(subject)}
              >
                <CourseIcon subject={subject} />
                <span className={styles["course-name"]}>
                  {PRACTICE_COURSES[subject].label}
                </span>
                <svg
                  className={styles["course-arrow"]}
                  aria-hidden="true"
                  focusable="false"
                  width="20"
                  height="20"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.7"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M5 12h14m-6-6 6 6-6 6" />
                </svg>
              </Link>
            </li>
          ))}
        </ul>
      </section>
      <nav className={styles["course-utilities"]} aria-label="Тренажёр">
        <Link href="/journey">Моё путешествие</Link>
        <HomeCurrentPracticeLink />
        {visibleSupervisedCourseSubjects().length > 0 && (
          <Link href="/admissions">Вступительная подготовка</Link>
        )}
        {recoveryEnabled() && <Link href="/restore">Сохранить доступ</Link>}
      </nav>
    </main>
  );
}
