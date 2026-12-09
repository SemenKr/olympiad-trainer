import { HomeNavigation } from "../home-navigation";
import { recoveryEnabled } from "../../modules/learner/server/recovery-security";
import { LearnerJourney } from "./learner-journey";
import styles from "../page.module.scss";

export default function JourneyPage() {
  return (
    <main className={styles.home}>
      <HomeNavigation
        current="Моё путешествие"
        recoveryAvailable={recoveryEnabled()}
      />
      <h1>Моё путешествие</h1>
      <LearnerJourney />
    </main>
  );
}
