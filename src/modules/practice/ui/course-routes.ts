import {
  PRACTICE_COURSES,
  type PracticeSubject,
  readPracticeSubject,
} from "../domain/practice-course";

export function courseHref(subject: PracticeSubject) {
  return `/${PRACTICE_COURSES[subject].grade}/${subject}`;
}

export function readCoursePath(pathname: string) {
  const [, grade, subject, section, ...rest] = pathname.split("/");
  if (!grade || !subject || rest.length) return null;
  const course = readPracticeSubject(grade, subject);
  if (
    !course ||
    (section !== undefined &&
      section !== "practice" &&
      section !== "catalog" &&
      section !== "progress" &&
      section !== "history")
  )
    return null;
  return { subject: course, section };
}

export function selectedPracticeHref(
  subject: PracticeSubject,
  problemId: string,
) {
  return `${courseHref(subject)}/practice?task=${encodeURIComponent(problemId)}`;
}
