import Link from "next/link";
import {
  PRACTICE_COURSES,
  type PracticeSubject,
} from "../../../modules/practice/domain/practice-course";
import { courseHref } from "../../../modules/practice/ui/course-routes";
import { recoveryEnabled } from "../../../modules/learner/server/recovery-security";
import { CourseIcon } from "../../course-icon";
import styles from "../../page.module.scss";

const sections = [
  ["", "Обзор"],
  ["/practice", "Практика"],
  ["/catalog", "Каталог задач"],
  ["/progress", "Прогресс"],
  ["/history", "История"],
] as const;

export function CourseNavigation({
  subject,
  section = "",
}: {
  subject: PracticeSubject;
  section?: string;
}) {
  const course = PRACTICE_COURSES[subject];
  return (
    <header className={styles["course-navigation"]}>
      <nav className={styles["course-utilities"]} aria-label="Тренажёр">
        <Link href="/">Все курсы</Link>
        <Link href="/journey">Моё путешествие</Link>
        {recoveryEnabled() && <Link href="/restore">Сохранить доступ</Link>}
      </nav>
      <div className={styles["course-identity"]}>
        <CourseIcon subject={subject} />
        <div>
          <p>{course.grade} класс</p>
          <strong>{course.label}</strong>
        </div>
      </div>
      <nav
        className={styles["course-links"]}
        aria-label={`Курс «${course.label}»`}
      >
        {sections.map(([path, label]) => (
          <Link
            key={path}
            href={courseHref(subject) + path}
            aria-current={path === section ? "page" : undefined}
          >
            {label}
          </Link>
        ))}
      </nav>
    </header>
  );
}
