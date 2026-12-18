import { notFound } from "next/navigation";
import { readAdmittedCourse } from "../../../../modules/practice/server/russian-practice-admission";
import { CourseProgress } from "../../../../modules/practice/ui/course-progress";
import { ProgressOverview } from "../../../../modules/practice/ui/progress-overview";
import { PracticePageContent } from "../../../practice/practice-page-content";
import { CourseHistory } from "../../../../modules/practice/ui/course-history";
import {
  canStartCatalogTask,
  readTaskCatalog,
  selectedPracticePlan,
} from "../../../../modules/practice/server/task-catalog";
import { TaskCatalog } from "../../../../modules/practice/ui/task-catalog";
import { CourseNavigation } from "../course-navigation";

export default async function CourseSectionPage({
  params,
  searchParams,
}: {
  params: Promise<{ grade: string; subject: string; section: string }>;
  searchParams?: Promise<{
    resume?: string | string[];
    task?: string | string[];
    status?: string | string[];
  }>;
}) {
  const { grade, subject, section } = await params;
  const course = readAdmittedCourse(grade, subject);
  if (
    !course ||
    (section !== "practice" &&
      section !== "progress" &&
      section !== "history" &&
      section !== "catalog")
  )
    notFound();
  const query = await searchParams;
  const selected =
    section === "practice" && query?.resume !== "1" && query?.task !== undefined
      ? selectedPracticePlan(course, query.task)
      : undefined;
  if (selected === null) notFound();
  return (
    <>
      <CourseNavigation subject={course} section={`/${section}`} />
      {section === "catalog" ? (
        <TaskCatalog
          key={course}
          subject={course}
          tasks={readTaskCatalog(course)}
          canStart={canStartCatalogTask(course)}
          showSolved={query?.status === "solved"}
        />
      ) : section === "practice" ? (
        <PracticePageContent
          subject={course}
          workspaceCourse={course}
          resumeOnly={query?.resume === "1"}
          selectedProblemId={selected ? selected.problemIds[0] : undefined}
        />
      ) : section === "history" ? (
        <CourseHistory subject={course} />
      ) : course === "mathematics" ? (
        <ProgressOverview workspace />
      ) : (
        <CourseProgress subject={course} workspace />
      )}
    </>
  );
}
