ALTER TABLE practice_journey_awards
  ADD COLUMN task_details jsonb,
  ADD CONSTRAINT practice_journey_awards_task_details_check
    CHECK (task_details IS NULL OR jsonb_typeof(task_details) = 'object');
