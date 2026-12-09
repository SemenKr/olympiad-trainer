import Link from "next/link";

export function AdaptiveCoreEntry({
  actionClassName,
  className,
  practiceHref = "/practice",
}: {
  actionClassName?: string;
  className?: string;
  practiceHref?: string;
}) {
  return (
    <section className={className}>
      <h2>Подбор задач для тренировки</h2>
      <p>Выбери длину тренировки. Подбор учитывает сохранённые результаты.</p>
      <Link href={practiceHref} className={actionClassName}>
        Выбрать длину
      </Link>
    </section>
  );
}
