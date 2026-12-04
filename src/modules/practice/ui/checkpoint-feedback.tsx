"use client";

import { useEffect, useRef, useState } from "react";
import {
  readCheckpointFeedback,
  revealCheckpointReinforcementSolution,
} from "../../../app/practice/checkpoint-feedback-actions";
import { requestForLocalOwner } from "../../learner/local-ownership";
import type { ReasoningCheckpointObservation } from "../application/reasoning-checkpoint";
import type { PracticeSummary } from "../application/practice-state";
import styles from "../../../app/page.module.scss";

type CheckpointFeedbackProps = {
  problemId: string;
  observation: ReasoningCheckpointObservation;
  summary: PracticeSummary;
};

export function CheckpointFeedback(props: CheckpointFeedbackProps) {
  const { problemId, observation } = props;
  const { checkpointId, selectedOptionId, validSubmissionCountAtSubmit } =
    observation;
  return (
    <CheckpointFeedbackContent
      key={`${problemId}:${checkpointId}:${selectedOptionId}:${validSubmissionCountAtSubmit}`}
      {...props}
    />
  );
}

function CheckpointFeedbackContent(props: CheckpointFeedbackProps) {
  const evidence = useRef(props);
  const [feedback, setFeedback] = useState<Awaited<
    ReturnType<typeof readCheckpointFeedback>
  > | null>(null);
  const [feedbackFailed, setFeedbackFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const [solution, setSolution] = useState<string | null>(null);
  const [revealPending, setRevealPending] = useState(false);
  const [revealFailed, setRevealFailed] = useState(false);
  const revealInFlight = useRef(false);

  useEffect(() => {
    let active = true;
    const { problemId, observation, summary } = evidence.current;
    void requestForLocalOwner((owner) =>
      readCheckpointFeedback(problemId, observation, summary, owner),
    ).then(
      (result) => {
        if (active) setFeedback(result);
      },
      () => {
        if (active) setFeedbackFailed(true);
      },
    );
    return () => {
      active = false;
    };
  }, [retry]);

  async function reveal() {
    if (revealInFlight.current || solution) return;
    revealInFlight.current = true;
    setRevealPending(true);
    setRevealFailed(false);
    try {
      const { problemId, observation, summary } = evidence.current;
      setSolution(
        await requestForLocalOwner((owner) =>
          revealCheckpointReinforcementSolution(
            problemId,
            observation,
            summary,
            owner,
          ),
        ),
      );
    } catch {
      setRevealFailed(true);
    } finally {
      revealInFlight.current = false;
      setRevealPending(false);
    }
  }

  return (
    <div>
      <div aria-live="polite">
        {feedback ? <p>{feedback.correction}</p> : null}
        {feedbackFailed ? <p>Не удалось загрузить разбор.</p> : null}
        {!feedback && !feedbackFailed ? <p>Загружаем разбор…</p> : null}
      </div>
      {feedbackFailed ? (
        <button
          className={styles.secondary}
          type="button"
          onClick={() => {
            setFeedbackFailed(false);
            setRetry((count) => count + 1);
          }}
        >
          Загрузить разбор ещё раз
        </button>
      ) : null}
      {feedback?.example ? (
        <details>
          <summary>Попробовать похожую задачу</summary>
          <p>{feedback.example}</p>
          <button
            className={styles.secondary}
            type="button"
            aria-disabled={revealPending || solution !== null}
            onClick={() => void reveal()}
          >
            {revealPending ? "Открываем разбор…" : "Показать ответ и разбор"}
          </button>
          <div aria-live="polite">
            {revealFailed ? (
              <p>Не удалось открыть ответ. Попробуй ещё раз.</p>
            ) : null}
            {solution ? <p>{solution}</p> : null}
          </div>
        </details>
      ) : null}
    </div>
  );
}
