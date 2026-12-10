import { LatestCompletedSummary } from "@/modules/practice/ui/latest-completed-summary";
import {
  informaticsPracticeAdmissionEnabled,
  literaturePracticeAdmissionEnabled,
  russianPracticeAdmissionEnabled,
} from "@/modules/practice/server/russian-practice-admission";

export default function PracticeSummaryPage() {
  return (
    <LatestCompletedSummary
      russianPracticeAvailable={russianPracticeAdmissionEnabled()}
      informaticsPracticeAvailable={informaticsPracticeAdmissionEnabled()}
      literaturePracticeAvailable={literaturePracticeAdmissionEnabled()}
    />
  );
}
