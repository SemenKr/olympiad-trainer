import { notFound } from "next/navigation";
import { readAdmittedCourse } from "../../../../modules/practice/server/russian-practice-admission";
import { CourseProgress } from "../../../../modules/practice/ui/course-progress";
import { ProgressOverview } from "../../../../modules/practice/ui/progress-overview";
import { PracticePageContent } from "../../../practice/practice-page-content";
import { CourseHistory } from "../../../../modules/practice/ui/course-history";
import { CourseNavigation } from "../course-navigation";

export default async function CourseSectionPage({
  params,
  searchParams,
}: {
  params: Promise<{ grade: string; subject: string; section: string }>;
  searchParams?: Promise<{ resume?: string | string[] }>;
}) {
  const { grade, subject, section } = await params;
  const course = readAdmittedCourse(grade, subject);
  if (
    !course ||
    (section !== "practice" && section !== "progress" && section !== "history")
  )
    notFound();
  return (
    <>
      <CourseNavigation subject={course} section={`/${section}`} />
      {section === "practice" ? (
        <PracticePageContent
          subject={course}
          workspaceCourse={course}
          resumeOnly={(await searchParams)?.resume === "1"}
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
