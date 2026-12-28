-- Add Primary 1–5 to all class-level columns without changing existing enrollments or results.
-- Run once against the production edgemont_results database before deploying the application.
ALTER TABLE student_enrollments
  MODIFY COLUMN class_level ENUM('Primary 1','Primary 2','Primary 3','Primary 4','Primary 5','JSS1','JSS2','JSS3','SS1','SS2','SS3') NOT NULL;

ALTER TABLE teaching_assignments
  MODIFY COLUMN class_level ENUM('Primary 1','Primary 2','Primary 3','Primary 4','Primary 5','JSS1','JSS2','JSS3','SS1','SS2','SS3') NOT NULL;

ALTER TABLE class_subjects
  MODIFY COLUMN class_level ENUM('Primary 1','Primary 2','Primary 3','Primary 4','Primary 5','JSS1','JSS2','JSS3','SS1','SS2','SS3') NOT NULL;

ALTER TABLE class_teacher_assignments
  MODIFY COLUMN class_level ENUM('Primary 1','Primary 2','Primary 3','Primary 4','Primary 5','JSS1','JSS2','JSS3','SS1','SS2','SS3') NOT NULL;
