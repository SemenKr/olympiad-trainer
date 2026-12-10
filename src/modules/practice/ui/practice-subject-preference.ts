import { currentLocalLearnerOwner } from "../../learner/local-ownership";
import type { PracticeSubject } from "../domain/practice-course";

function preferenceKey() {
  const { learnerId, generation } = currentLocalLearnerOwner();
  return `olympiad-trainer:subject-v1:${learnerId}:${generation}`;
}

export function readPracticeSubjectPreference(): PracticeSubject | null {
  try {
    const value = localStorage.getItem(preferenceKey());
    if (
      value === "mathematics" ||
      value === "russian" ||
      value === "informatics" ||
      value === "literature"
    )
      return value;
  } catch {
    // The chooser still works without a saved preference.
  }
  return null;
}

export function savePracticeSubjectPreference(value: PracticeSubject) {
  try {
    localStorage.setItem(preferenceKey(), value);
  } catch {
    // The chooser still works without a saved preference.
  }
}
