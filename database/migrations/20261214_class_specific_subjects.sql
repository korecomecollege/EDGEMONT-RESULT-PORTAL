-- Edgemont class-specific subject allocation.
-- Primary and JSS use scope_key='ALL' and NULL department; SS uses its selected department.
CREATE TABLE IF NOT EXISTS class_subjects (
 id INT AUTO_INCREMENT PRIMARY KEY,
 session_id INT NOT NULL,
 class_level ENUM('Primary 1','Primary 2','Primary 3','Primary 4','Primary 5','JSS1','JSS2','JSS3','SS1','SS2','SS3') NOT NULL,
 department ENUM('Science','Arts','Commercial') NULL,
 scope_key VARCHAR(20) NOT NULL,
 subject_id INT NOT NULL,
 is_compulsory TINYINT DEFAULT 0,
 created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
 UNIQUE KEY uq_class_subject(session_id,class_level,scope_key,subject_id),
 KEY idx_class_subject_lookup(session_id,class_level,scope_key),
 CONSTRAINT fk_class_subject_session FOREIGN KEY(session_id) REFERENCES academic_sessions(id),
 CONSTRAINT fk_class_subject_subject FOREIGN KEY(subject_id) REFERENCES subjects(id)
) ENGINE=InnoDB;
-- No automatic class allocations are seeded. Configure each class and department in Admin.
