"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { readServerCatalogCompletion } from "../../learner/progress-client";
import type { PracticeSubject } from "../domain/practice-course";
import type { CatalogTask } from "../server/task-catalog";
import { courseHref, selectedPracticeHref } from "./course-routes";
import styles from "./task-catalog.module.scss";

const bands = ["Вводная", "Средняя", "Повышенная", "Уровень уточняется"];
const pageSize = 20;

function optionsFor(tasks: readonly CatalogTask[], field: "topic" | "skill") {
  return [...new Set(tasks.map((task) => task[field]))].sort((a, b) =>
    a.localeCompare(b, "ru"),
  );
}

export function TaskCatalog({
  subject,
  tasks,
  canStart,
  showSolved,
}: {
  subject: PracticeSubject;
  tasks: readonly CatalogTask[];
  canStart: boolean;
  showSolved: boolean;
}) {
  const [topic, setTopic] = useState("");
  const [skill, setSkill] = useState("");
  const [band, setBand] = useState("");
  const [status, setStatus] = useState(showSolved ? "solved" : "");
  const [visibleCount, setVisibleCount] = useState(pageSize);
  const [completion, setCompletion] = useState<
    Awaited<ReturnType<typeof readServerCatalogCompletion>> | "error" | null
  >(null);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let active = true;
    void readServerCatalogCompletion(subject).then(
      (result) => {
        if (active) setCompletion(result);
      },
      () => {
        if (active) setCompletion("error");
      },
    );
    return () => {
      active = false;
    };
  }, [retry, subject]);

  const solved =
    completion && completion !== "error" ? new Set(completion.solvedIds) : null;
  const results = tasks.filter(
    (task) =>
      (!topic || task.topic === topic) &&
      (!skill || task.skill === skill) &&
      (!band || String(task.band ?? 3) === band) &&
      (!status || (solved && solved.has(task.id) === (status === "solved"))),
  );

  function reset() {
    setTopic("");
    setSkill("");
    setBand("");
    setStatus("");
    setVisibleCount(pageSize);
  }

  return (
    <main className={styles.catalog}>
      <h1>Каталог задач</h1>
      <p>Выбери одну задачу для самостоятельной тренировки.</p>
      <p>
        <Link href={`${courseHref(subject)}/practice`}>
          Перейти к рекомендованной практике
        </Link>
      </p>
      {!canStart && <p role="status">Новые тренировки пока недоступны.</p>}
      <form
        className={styles.filters}
        aria-label="Фильтры задач"
        onSubmit={(event) => event.preventDefault()}
      >
        <div>
          <label htmlFor="catalog-topic">Тема</label>
          <select
            id="catalog-topic"
            value={topic}
            onChange={(event) => {
              setTopic(event.target.value);
              setVisibleCount(pageSize);
            }}
          >
            <option value="">Все темы</option>
            {optionsFor(tasks, "topic").map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="catalog-skill">Навык</label>
          <select
            id="catalog-skill"
            value={skill}
            onChange={(event) => {
              setSkill(event.target.value);
              setVisibleCount(pageSize);
            }}
          >
            <option value="">Все навыки</option>
            {optionsFor(tasks, "skill").map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="catalog-band">Сложность</label>
          <select
            id="catalog-band"
            value={band}
            onChange={(event) => {
              setBand(event.target.value);
              setVisibleCount(pageSize);
            }}
          >
            <option value="">Любая сложность</option>
            {bands.map(
              (label, index) =>
                tasks.some((task) => (task.band ?? 3) === index) && (
                  <option value={index} key={label}>
                    {label}
                  </option>
                ),
            )}
          </select>
        </div>
        <div>
          <label htmlFor="catalog-status">Выполнение</label>
          <select
            id="catalog-status"
            value={status}
            disabled={!solved}
            aria-describedby="catalog-completion"
            onChange={(event) => {
              setStatus(event.target.value);
              setVisibleCount(pageSize);
            }}
          >
            <option value="">Все задачи</option>
            <option value="solved">Решено</option>
            <option value="unmarked">Без отметки</option>
          </select>
        </div>
      </form>
      {completion === "error" ? (
        <p id="catalog-completion" role="status">
          Не удалось загрузить отметки.{" "}
          <button
            type="button"
            onClick={() => {
              setCompletion(null);
              setRetry((value) => value + 1);
            }}
          >
            Повторить
          </button>
        </p>
      ) : (
        <p id="catalog-completion" role="status">
          {solved
            ? "Отметки взяты из сохранённых тренировок."
            : "Загружаем отметки…"}
        </p>
      )}
      <div className={styles["result-controls"]}>
        <p role="status">
          {status && !solved
            ? "Результаты появятся после загрузки отметок"
            : `Найдено задач: ${results.length}`}
        </p>
        {(topic || skill || band || status) && (
          <button type="button" onClick={reset}>
            Сбросить фильтры
          </button>
        )}
      </div>
      {!results.length && (!status || solved) && (
        <p>Нет задач с такими фильтрами. Попробуй изменить условия поиска.</p>
      )}
      <ul className={styles.tasks}>
        {results.slice(0, visibleCount).map((task) => {
          const isSolved = solved?.has(task.id);
          const action = isSolved ? "Решить ещё раз" : "Решить задачу";
          return (
            <li key={task.id} tabIndex={-1}>
              <h2>{task.title}</h2>
              <p>
                {task.topic} · {task.skill}
              </p>
              <p>
                {bands[task.band ?? 3]}
                {isSolved && " · Решено"}
              </p>
              {canStart && (
                <Link
                  href={selectedPracticeHref(subject, task.id)}
                  prefetch={false}
                  aria-label={`${action}: ${task.title}`}
                >
                  {action}
                </Link>
              )}
            </li>
          );
        })}
      </ul>
      {visibleCount < results.length && (
        <button
          type="button"
          onClick={(event) => {
            const previousTask =
              event.currentTarget.previousElementSibling?.children[
                visibleCount - 1
              ];
            if (previousTask instanceof HTMLElement) previousTask.focus();
            setVisibleCount((count) => count + pageSize);
          }}
        >
          Показать ещё задачи
        </button>
      )}
    </main>
  );
}
