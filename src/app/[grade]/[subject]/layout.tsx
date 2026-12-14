import { notFound } from "next/navigation";
import { readAdmittedCourse } from "../../../modules/practice/server/russian-practice-admission";

export default async function CourseLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ grade: string; subject: string }>;
}) {
  const { grade, subject } = await params;
  const course = readAdmittedCourse(grade, subject);
  if (!course) notFound();
  return children;
}
