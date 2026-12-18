CREATE TABLE practice_selected_receipts (
  learner_id uuid NOT NULL REFERENCES learners(id),
  session_id uuid NOT NULL,
  contribution_hash text NOT NULL,
  episode_facts jsonb NOT NULL CHECK (jsonb_typeof(episode_facts) = 'object'),
  completed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (learner_id, session_id)
);

CREATE INDEX practice_selected_receipts_course_recent_idx
  ON practice_selected_receipts (
    learner_id, (episode_facts->'plan'->>'subject'), completed_at DESC, session_id DESC
  );

DO $$
BEGIN
  IF to_regrole('ot_learning_runtime') IS NOT NULL THEN
    GRANT SELECT, INSERT ON practice_selected_receipts TO ot_learning_runtime;
  END IF;
END
$$;
