-- Class-specific subject allocation.
-- Run once after reviewing and backing up the target database.
CREATE TABLE IF NOT EXISTS class_subjects (
  id INT AUTO_INCREMENT PRIMARY KEY,
  session_id INT NOT NULL,
  class_level ENUM('SS1','SS2','SS3') NOT NULL,
  department ENUM('Science','Arts','Commercial') NOT NULL,
  subject_id INT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_class_subject (session_id,class_level,department,subject_id),
  KEY idx_class_subject_lookup (session_id,class_level,department),
  CONSTRAINT fk_class_subject_session FOREIGN KEY (session_id) REFERENCES academic_sessions(id),
  CONSTRAINT fk_class_subject_subject FOREIGN KEY (subject_id) REFERENCES subjects(id)
) ENGINE=InnoDB;

-- Intentionally no automatic seed: an administrator must explicitly configure each
-- session/class/department combination in Admin > Subject management.
