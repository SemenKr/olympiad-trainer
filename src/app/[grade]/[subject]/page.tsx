import { notFound } from "next/navigation";
import { readPracticeSubject } from "../../../modules/practice/domain/practice-course";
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
  const course = readPracticeSubject(grade, subject);
  if (!course) notFound();

  return (
    <>
      <CourseNavigation subject={course} />
      <main className={`${styles.home} ${styles["course-overview"]}`}>
        {course === "mathematics" ? (
          <HomePracticeEntry practiceHref="/5/mathematics/practice" />
        ) : (
          <CoursePracticeEntry subject={course} />
        )}
      </main>
    </>
  );
}
