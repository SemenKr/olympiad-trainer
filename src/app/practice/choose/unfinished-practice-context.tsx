"use client";

import Link from "next/link";
import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";

import { LOCAL_IDENTITY_EVENT } from "../../../modules/learner/local-ownership";
import {
  readVerifiedPracticeSessionSnapshot,
  type UnfinishedPracticeSessionSnapshot,
  type PracticeTransition,
} from "../../../modules/practice/ui/practice-session-storage";
import { PracticeTransitionEntry } from "../../../modules/practice/ui/practice-transition-entry";
import styles from "../../page.module.scss";
import { LearningPathGuideLoader } from "../../../modules/practice/ui/learning-path";
import { verifyPersistedReasoningCheckpointObservation } from "../actions";
import { useLearnerViewReady } from "../../identity/learner-view-readiness";

const PackStartsAvailable = createContext(true);

export function PackStartLink({ href, name }: { href: string; name: string }) {
  const available = useContext(PackStartsAvailable);
  return available ? (
    <Link
      className={styles.secondary}
      href={href}
      aria-label={`Начать набор «${name}»`}
    >
      Начать набор
    </Link>
  ) : null;
}

export function OptionalUnfinishedPracticeContext({
  children,
}: {
  children?: ReactNode;
}) {
  return (
    <UnfinishedPracticeContext available={useLearnerViewReady()}>
      {children}
    </UnfinishedPracticeContext>
  );
}

export function UnfinishedPracticeContext({
  children,
  available = true,
}: {
  children?: ReactNode;
  available?: boolean;
}) {
  const [state, setState] = useState<
    | { status: "loading" | "error" }
    | { status: "transition"; transition: PracticeTransition }
    | { status: "ready"; snapshot: UnfinishedPracticeSessionSnapshot | null }
  >({ status: "loading" });
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    if (!available) return;
    let active = true;
    let readId = 0;
    const read = async () => {
      const id = ++readId;
      setState({ status: "loading" });
      try {
        const { value, transition } = await readVerifiedPracticeSessionSnapshot(
          verifyPersistedReasoningCheckpointObservation,
        );
        if (active && id === readId)
          setState(
            transition
              ? { status: "transition", transition }
              : { status: "ready", snapshot: value },
          );
      } catch {
        if (active && id === readId) setState({ status: "error" });
      }
    };
    const refresh = () => void read();
    queueMicrotask(() => {
      if (active) refresh();
    });
    window.addEventListener("storage", refresh);
    window.addEventListener("focus", refresh);
    window.addEventListener(LOCAL_IDENTITY_EVENT, refresh);
    return () => {
      active = false;
      window.removeEventListener("storage", refresh);
      window.removeEventListener("focus", refresh);
      window.removeEventListener(LOCAL_IDENTITY_EVENT, refresh);
    };
  }, [available, retry]);

  return (
    <>
      {available && state.status === "transition" ? (
        <PracticeTransitionEntry {...state.transition} />
      ) : (
        <LearningPathGuideLoader
          available={available}
          unfinished={state.status === "transition" ? undefined : state}
          retryUnfinished={() => setRetry((value) => value + 1)}
        />
      )}
      <PackStartsAvailable value={!available || state.status !== "transition"}>
        {children}
      </PackStartsAvailable>
    </>
  );
}
