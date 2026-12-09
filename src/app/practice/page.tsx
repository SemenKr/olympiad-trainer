import Link from "next/link";
import { readPracticeSubject } from "../../modules/practice/domain/practice-course";
import { PracticePageContent } from "./practice-page-content";

type PracticeQuery = Promise<Record<string, string | string[] | undefined>>;

export default function PracticePage({
  searchParams,
}: {
  searchParams?: PracticeQuery;
}) {
  return searchParams ? (
    <PracticeCoursePage searchParams={searchParams} />
  ) : (
    PracticePageContent({})
  );
}

async function PracticeCoursePage({
  searchParams,
}: {
  searchParams: PracticeQuery;
}) {
  const { grade, subject } = await searchParams;
  const selected = readPracticeSubject(grade, subject);
  if (!selected)
    return (
      <main>
        <h1>Этот курс пока недоступен</h1>
        <Link href="/">Выбрать предмет</Link>
      </main>
    );
  return <PracticePageContent subject={selected} />;
}
