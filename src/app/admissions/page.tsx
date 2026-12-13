import Link from "next/link";
import { notFound } from "next/navigation";
import { PRACTICE_COURSES } from "../../modules/practice/domain/practice-course";
import { supervisedCourseRoutes } from "../../modules/practice/domain/supervised-course-route";
import { visibleSupervisedCourseSubjects } from "../../modules/practice/server/supervised-course-admission";
import styles from "../page.module.scss";

const moscowArchive =
  "https://vos.olimpiada.ru/upload/files/Arhive_tasks/2025-26/school";
const lnmoSamples = "https://lnmo.ru/admission/primery-zadaniy/";

export default function AdmissionsPage() {
  const subjects = visibleSupervisedCourseSubjects();
  if (subjects.length === 0) notFound();

  return (
    <main className={styles.home}>
      <nav className={styles["course-utilities"]} aria-label="Тренажёр">
        <Link href="/">Все курсы</Link>
        <Link href="/practice">Текущая тренировка</Link>
      </nav>
      <header className={styles.introduction}>
        <h1>Вступительная подготовка</h1>
        <p>
          Выбери маршрут для 5 класса вместе с педагогом. Первую попытку сделай
          самостоятельно. Если застрянешь, открой подсказку. Тренажёр отметит
          это в истории. Попроси педагога отметить помощь вне тренажёра. После
          попытки объясни ход решения.
        </p>
        <p>
          Перед третьей задачей скажи педагогу, встречал ли ты её. Если задача
          новая, сначала попробуй сам.
        </p>
      </header>
      {subjects.map((subject) => (
        <section className={styles.introduction} key={subject}>
          <h2>{PRACTICE_COURSES[subject].label}</h2>
          <h3>{supervisedCourseRoutes[subject].title}</h3>
          <ol>
            {supervisedCourseRoutes[subject].steps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
          <Link className={styles.primary} href={`/admissions/${subject}`}>
            Открыть маршрут · {PRACTICE_COURSES[subject].label}
          </Link>
          {subject === "literature" && (
            <p>
              Для ещё одной пробы прочитай стихотворение перед заданиями 7–12 и
              ответь на вопрос 8 в{" "}
              <a
                href={`${moscowArchive}/litr/tasks-litr-5-sch-msk-25-26.pdf#page=6`}
              >
                комплекте Москвы 2025/26
              </a>
              . Объясни, какая строка подтверждает ответ.
            </p>
          )}
        </section>
      ))}
      <section className={styles.introduction}>
        <h2>Задачи на сайтах организаторов</h2>
        <p>Решай на бумаге и обсуди запись с педагогом.</p>
        <h3>Математика · время и величины</h3>
        <p>
          Реши 1.1 в{" "}
          <a
            href={`${moscowArchive}/math/tasks-math-5-sch-msk-25-26.pdf#page=1`}
          >
            комплекте Москвы 2025/26
          </a>
          . Покажи, как считаешь первый день и переходишь между месяцами. В{" "}
          <a href={lnmoSamples}>примерах ЛНМО для 5 класса</a> найди письменную
          математику, № 5. Запиши единицы величин, которые сравниваешь.
        </p>
        <h3>Русский язык · проверка по тексту</h3>
        <p>
          Выполни задание 2 в{" "}
          <a
            href={`${moscowArchive}/russ/tasks-russ-5-6-sch-msk-25-26.pdf#page=2`}
          >
            комплекте Москвы 2025/26 для 5–6 классов
          </a>
          . Текст начинается на предыдущей странице. В{" "}
          <a href={lnmoSamples}>примерах ЛНМО для 5 класса</a> выбери русский
          язык и попробуй проверить одно утверждение по тексту. Укажи
          предложение, на которое опираешься, и объясни, что проверял.
        </p>
      </section>
    </main>
  );
}
