import type {
  CoursePracticeSubject,
  PracticeSubject,
} from "../practice/domain/practice-course";
import * as actions from "../../app/progress/actions";
import { requestForLocalOwner as readForCurrentOwner } from "./local-ownership";

// Scope derived responses as well as writes. These are never authentication caches.
export const readServerPracticeJourney = () =>
  readForCurrentOwner(actions.readServerPracticeJourney);
export const readServerLearningPath = () =>
  readForCurrentOwner(actions.readServerLearningPath);
export const readServerNextUsefulProblem = () =>
  readForCurrentOwner(actions.readServerNextUsefulProblem);
export const readServerAdaptiveRecommendation = () =>
  readForCurrentOwner(actions.readServerAdaptiveRecommendation);
export const readServerProgress = () =>
  readForCurrentOwner(actions.readServerProgress);
export const readServerRecentPracticeEpisodes = () =>
  readForCurrentOwner(actions.readServerRecentPracticeEpisodes);
export const readServerReviewAvailability = () =>
  readForCurrentOwner(actions.readServerReviewAvailability);
export const startServerReview = () =>
  readForCurrentOwner(actions.startServerReview);
export const readServerPracticeJourneyFinish = (sessionId: string) =>
  readForCurrentOwner((owner) =>
    actions.readServerPracticeJourneyFinish(sessionId, owner),
  );
export const persistPracticeFinishEvidence = (
  ...args: Parameters<typeof actions.persistPracticeFinishEvidence>
) => actions.persistPracticeFinishEvidence(...args);

export const prepareServerAdaptiveCore = (length: 3 | 5 | 10) =>
  readForCurrentOwner((owner) =>
    actions.prepareServerAdaptiveCore(length, owner),
  );

export const prepareCoursePractice = (
  sessionId: string,
  subject: CoursePracticeSubject,
  storage?: Storage,
  admissions?: true,
) =>
  readForCurrentOwner(
    (owner) =>
      admissions
        ? actions.prepareCoursePractice(sessionId, owner, subject, admissions)
        : subject === "russian"
          ? actions.prepareRussianPractice(sessionId, owner)
          : actions.prepareCoursePractice(sessionId, owner, subject),
    storage,
  );

export const prepareSelectedPractice = (
  sessionId: string,
  subject: PracticeSubject,
  problemId: string,
  storage?: Storage,
) =>
  readForCurrentOwner(
    (owner) =>
      actions.prepareSelectedPractice(sessionId, owner, subject, problemId),
    storage,
  );

export const readServerCatalogCompletion = (subject: PracticeSubject) =>
  readForCurrentOwner((owner) =>
    actions.readServerCatalogCompletion(owner, subject),
  );

export const readServerCourseProgress = (subject: CoursePracticeSubject) =>
  readForCurrentOwner((owner) =>
    subject === "russian"
      ? actions.readServerRussianProgress(owner)
      : actions.readServerCourseProgress(owner, subject),
  );

export const cancelServerCourseStart = (
  ...[sessionId, owner, subject]: Parameters<
    typeof actions.cancelServerCourseStart
  >
) =>
  subject === "russian"
    ? actions.cancelServerRussianStart(sessionId, owner)
    : actions.cancelServerCourseStart(sessionId, owner, subject);
