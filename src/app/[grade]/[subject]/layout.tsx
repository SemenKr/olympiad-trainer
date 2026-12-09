import { notFound } from "next/navigation";
import { readPracticeSubject } from "../../../modules/practice/domain/practice-course";
import { coursePracticeAdmissionEnabled } from "../../../modules/practice/server/russian-practice-admission";

export default async function CourseLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ grade: string; subject: string }>;
}) {
  const { grade, subject } = await params;
  const course = readPracticeSubject(grade, subject);
  if (
    !course ||
    (course !== "mathematics" && !coursePracticeAdmissionEnabled(course))
  )
    notFound();
  return children;
}
