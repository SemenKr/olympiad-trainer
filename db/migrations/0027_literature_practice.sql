ALTER TABLE practice_finish_receipts
  DROP CONSTRAINT practice_finish_receipts_course_check,
  DROP CONSTRAINT practice_finish_receipts_course_plan_check,
  ADD CONSTRAINT practice_finish_receipts_course_check
    CHECK ((grade IS NULL AND subject IS NULL) OR
           (grade IS NOT NULL AND subject IS NOT NULL AND grade = 5 AND subject IN ('mathematics', 'russian', 'informatics', 'literature'))),
  ADD CONSTRAINT practice_finish_receipts_course_plan_check
    CHECK ((coalesce(subject, 'mathematics') IN ('russian', 'informatics', 'literature')) = (course_plan IS NOT NULL));

ALTER TABLE practice_completed_episodes
  DROP CONSTRAINT practice_completed_episodes_course_check,
  ADD CONSTRAINT practice_completed_episodes_course_check
    CHECK ((grade IS NULL AND subject IS NULL) OR
           (grade IS NOT NULL AND subject IS NOT NULL AND grade = 5 AND subject IN ('mathematics', 'russian', 'informatics', 'literature')));
