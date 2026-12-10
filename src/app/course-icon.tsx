import type { PracticeSubject } from "../modules/practice/domain/practice-course";
import styles from "./page.module.scss";

const courseSymbols = {
  mathematics: <path d="M5 7h6M8 4v6m6 7h6m-6 4h6M6 15l5 5m0-5-5 5" />,
  russian: (
    <path d="M12 6.5C10 5 7 4.5 3.5 5.5v13C7 17.5 10 18 12 19.5c2-1.5 5-2 8.5-1v-13C17 4.5 14 5 12 6.5Zm0 0v13M6.5 9.5c1-.1 2.1.1 3 .5m-3 3c1-.1 2.1.1 3 .5m5-3.5c.9-.4 2-.6 3-.5m-3 4c.9-.4 2-.6 3-.5" />
  ),
  literature: (
    <path d="M12 6C9 4 5 4 3 5v13c3-1 6-1 9 1 3-2 6-2 9-1V5c-2-1-6-1-9 1v13" />
  ),
  informatics: <path d="m8 7-5 5 5 5m8-10 5 5-5 5m-5 3 2-16" />,
};

export function CourseIcon({ subject }: { subject: PracticeSubject }) {
  return (
    <span className={styles["course-icon"]} aria-hidden="true">
      <svg
        viewBox="0 0 24 24"
        width="24"
        height="24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.65"
        strokeLinecap="round"
        strokeLinejoin="round"
        focusable="false"
      >
        {courseSymbols[subject]}
      </svg>
    </span>
  );
}
