import "server-only";

import {
  BROTHERS_REASONING_CHECKPOINT_ID,
  PAGES_REASONING_CHECKPOINT_ID,
  PARROTS_REASONING_CHECKPOINT_ID,
  SOCK_REASONING_CHECKPOINT_ID,
  TABLE_REASONING_CHECKPOINT_ID,
  type ReasoningCheckpointObservation,
  type ReasoningCheckpointOptionId,
} from "../application/reasoning-checkpoint";

type CheckpointFeedbackContent = Readonly<{
  corrections: Partial<Record<ReasoningCheckpointOptionId, string>>;
  exercise?: Readonly<{ statement: string; solution: string }>;
}>;

const feedbackByCheckpoint: Readonly<
  Record<
    ReasoningCheckpointObservation["checkpointId"],
    CheckpointFeedbackContent
  >
> = {
  [SOCK_REASONING_CHECKPOINT_ID]: {
    corrections: {
      B: "Нашлись два красных носка. Один из них дырявый. Получилась ли нужная пара? Проверь оба условия: носки должны быть одного цвета и оба целые.",
      C: "Представь четыре целых носка: два красных, один синий и один жёлтый. Все четыре одного цвета? Достаточно, чтобы повторился хотя бы один цвет.",
    },
    exercise: {
      statement:
        "В мешке 12 жетонов: четыре круглых, четыре квадратных и четыре треугольных. Ровно у двух жетонов отколот край. Жетоны достают не глядя и не возвращают в мешок. Сколько жетонов нужно достать, чтобы точно нашлись два целых жетона одной формы? Назови наименьшее число. Объясни вслух или на бумаге, почему его достаточно и почему меньшего числа может не хватить.",
      solution:
        "Ответ: 6. Пяти может не хватить: можно достать два жетона с отколотым краем и по одному целому жетону каждой формы. Среди шести жетонов хотя бы четыре целых, потому что повреждённых всего два. Форм всего три, поэтому хотя бы два целых жетона будут одной формы.",
    },
  },
  [TABLE_REASONING_CHECKPOINT_ID]: {
    corrections: {
      B: "Столбец с пятёркой может содержать, например, числа 5, 1, 2 и 3. Их сумма равна 11. Проверь, хватит ли трёх столбцов для всех пятёрок, если в каждом пятёрка встречается не больше одного раза.",
      C: "Четыре числа могут стоять в двух столбцах в разном порядке, без повторов внутри строк и столбцов. Посчитай, сколько пятёрок нужно разместить в трёх средних столбцах.",
    },
  },
  [BROTHERS_REASONING_CHECKPOINT_ID]: {
    corrections: {
      B: "Попробуй возраста 2, 3 и 5. Произведение 30 больше 24, но на 24 не делится. Сравни с 18 самое маленькое возможное произведение.",
      C: "Через год при возрастах 3, 4 и 5 произведение равно ровно 60. Попробуй сравнить с условием произведение возрастов в этом году.",
    },
  },
  [PARROTS_REASONING_CHECKPOINT_ID]: {
    corrections: {
      B: "Возьми 10 красных, 9 жёлтых и 1 зелёного. Числа идут в том же порядке, но можно выбрать 10 попугаев без красного. Посчитай, сколько попугаев без каждого нужного цвета в наборе из вопроса.",
      C: "Представь 12 красных, 6 жёлтых и 1 зелёного. Всего тоже 19, и можно выбрать 12 красных без единого жёлтого. Проверь, сколько попугаев без жёлтого в наборе из вопроса.",
    },
  },
  [PAGES_REASONING_CHECKPOINT_ID]: {
    corrections: {
      B: "Между двумя проверенными участками можно пропустить целый блок, например 200–209. Разбей все номера до ответа на блоки и проверь каждый.",
      C: "В числе 21 есть цифра 1, а в 22 её нет. Этот переход показывает, что 22 подходит. Чтобы узнать его место в списке, посчитай подходящие номера перед ним.",
    },
  },
};

export function getIncorrectCheckpointFeedback(
  checkpointId: ReasoningCheckpointObservation["checkpointId"],
  optionId: ReasoningCheckpointOptionId,
) {
  const { corrections, exercise } = feedbackByCheckpoint[checkpointId];
  const correction = corrections[optionId];
  return correction ? { correction, exercise } : undefined;
}
