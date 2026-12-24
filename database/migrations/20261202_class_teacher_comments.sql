-- Edgemont class teacher assignment and comment tables.
-- JSS: one class teacher per class. SS: one class teacher per class and department.
CREATE TABLE IF NOT EXISTS class_teacher_assignments (
 id INT AUTO_INCREMENT PRIMARY KEY,
 staff_id INT NOT NULL,
 session_id INT NOT NULL,
 class_level ENUM('JSS1','JSS2','JSS3','SS1','SS2','SS3') NOT NULL,
 department ENUM('Science','Arts','Commercial') NULL,
 scope_key VARCHAR(20) NOT NULL,
 created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
 UNIQUE KEY uq_class_teacher_slot(session_id,class_level,scope_key),
 CONSTRAINT fk_cta_staff FOREIGN KEY(staff_id) REFERENCES staff(id),
 CONSTRAINT fk_cta_session FOREIGN KEY(session_id) REFERENCES academic_sessions(id)
) ENGINE=InnoDB;
CREATE TABLE IF NOT EXISTS class_teacher_comments (
 id BIGINT AUTO_INCREMENT PRIMARY KEY,
 enrollment_id INT NOT NULL,
 term_id TINYINT NOT NULL,
 staff_id INT NOT NULL,
 comment_text TEXT NOT NULL,
 created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
 updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
 UNIQUE KEY uq_class_comment(enrollment_id,term_id),
 CONSTRAINT fk_ctc_enrollment FOREIGN KEY(enrollment_id) REFERENCES student_enrollments(id),
 CONSTRAINT fk_ctc_term FOREIGN KEY(term_id) REFERENCES terms(id),
 CONSTRAINT fk_ctc_staff FOREIGN KEY(staff_id) REFERENCES staff(id)
) ENGINE=InnoDB;
