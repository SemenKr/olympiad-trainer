ALTER TABLE practice_finish_receipts
  ADD COLUMN grade integer,
  ADD COLUMN subject text,
  ADD COLUMN course_plan jsonb,
  ADD CONSTRAINT practice_finish_receipts_course_check
    CHECK ((grade IS NULL AND subject IS NULL) OR
           (grade IS NOT NULL AND subject IS NOT NULL AND grade = 5 AND subject IN ('mathematics', 'russian'))),
  ADD CONSTRAINT practice_finish_receipts_course_plan_check
    CHECK ((subject IS NOT DISTINCT FROM 'russian') = (course_plan IS NOT NULL));

ALTER TABLE practice_completed_episodes
  ADD COLUMN grade integer,
  ADD COLUMN subject text,
  ADD CONSTRAINT practice_completed_episodes_course_check
    CHECK ((grade IS NULL AND subject IS NULL) OR
           (grade IS NOT NULL AND subject IS NOT NULL AND grade = 5 AND subject IN ('mathematics', 'russian')));

CREATE INDEX practice_completed_episodes_course_recent_idx
  ON practice_completed_episodes (learner_id, COALESCE(subject, 'mathematics'), completed_at DESC, session_id DESC);

CREATE TABLE practice_russian_plans (
  learner_id uuid NOT NULL REFERENCES learners(id),
  session_id uuid NOT NULL,
  plan jsonb,
  PRIMARY KEY (learner_id, session_id)
);
