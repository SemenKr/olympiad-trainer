import Link from "next/link";

export function AdaptiveCoreEntry({
  actionClassName,
  className,
}: {
  actionClassName?: string;
  className?: string;
}) {
  return (
    <section className={className}>
      <h2>Подбор задач для тренировки</h2>
      <p>Выбери длину тренировки. Подбор учитывает сохранённые результаты.</p>
      <Link href="/practice" className={actionClassName}>
        Выбрать длину
      </Link>
    </section>
  );
}
