import Link from "next/link";
import { courseHref } from "../../../modules/practice/ui/course-routes";
import { notFound } from "next/navigation";
import {
  coursePracticeStartEnabled,
  readAdmittedCourse,
} from "../../../modules/practice/server/russian-practice-admission";
import { HomePracticeEntry } from "../../home-practice-action";
import { CoursePracticeEntry } from "../../subject-practice-entry";
import styles from "../../page.module.scss";
import { CourseNavigation } from "./course-navigation";

export default async function CoursePage({
  params,
}: {
  params: Promise<{ grade: string; subject: string }>;
}) {
  const { grade, subject } = await params;
  const course = readAdmittedCourse(grade, subject);
  if (!course) notFound();

  return (
    <>
      <CourseNavigation subject={course} />
      <main className={`${styles.home} ${styles["course-overview"]}`}>
        {course === "mathematics" ? (
          <HomePracticeEntry practiceHref="/5/mathematics/practice" />
        ) : (
          <CoursePracticeEntry
            subject={course}
            canStart={coursePracticeStartEnabled(course)}
          />
        )}
        <section
          className={styles["next-action"]}
          aria-labelledby="catalog-entry"
        >
          <h2 id="catalog-entry">Своя тренировка</h2>
          <p>Выбери одну задачу по теме или вернись к уже решённой.</p>
          <Link
            className={styles.secondary}
            href={`${courseHref(course)}/catalog`}
          >
            Открыть каталог задач
          </Link>
        </section>
      </main>
    </>
  );
}
