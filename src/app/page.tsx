import type { Metadata } from "next";
import { productDescription, productOpenGraph } from "./site-metadata";
import Link from "next/link";
import { PRACTICE_COURSES } from "../modules/practice/domain/practice-course";
import { courseHref } from "../modules/practice/ui/course-routes";
import { visiblePracticeSubjects } from "../modules/practice/ui/course-presentation";
import {
  informaticsPracticeAdmissionEnabled,
  russianPracticeAdmissionEnabled,
} from "../modules/practice/server/russian-practice-admission";
import { HomeNavigation } from "./home-navigation";
import styles from "./page.module.scss";
import { recoveryEnabled } from "../modules/learner/server/recovery-security";

export const metadata: Metadata = {
  title: { absolute: productOpenGraph.title },
  description: productDescription,
  alternates: { canonical: "/" },
  robots: { index: true, follow: true },
  openGraph: { ...productOpenGraph, url: "/" },
};

export default function Home() {
  return (
    <main className={styles.home}>
      <HomeNavigation current="Главная" recoveryAvailable={recoveryEnabled()} />
      <header className={styles.introduction}>
        <h1>Выбери курс</h1>
      </header>
      <section aria-labelledby="grade-5">
        <h2 id="grade-5">5 класс</h2>
        <ul className={styles["course-list"]} role="list">
          {visiblePracticeSubjects(
            russianPracticeAdmissionEnabled(),
            informaticsPracticeAdmissionEnabled(),
          ).map((subject) => (
            <li key={subject}>
              <Link className={styles.secondary} href={courseHref(subject)}>
                {PRACTICE_COURSES[subject].label}
              </Link>
            </li>
          ))}
        </ul>
      </section>
      <Link className={styles["text-link"]} href="/journey">
        Моё путешествие
      </Link>
      <Link className={styles["text-link"]} href="/practice">
        Открыть текущую тренировку
      </Link>
    </main>
  );
}
