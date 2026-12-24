CREATE DATABASE IF NOT EXISTS edgemont_results CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE korecome_ss_results;
CREATE TABLE academic_sessions(id INT AUTO_INCREMENT PRIMARY KEY,session_name VARCHAR(9) UNIQUE NOT NULL,start_date DATE NOT NULL,end_date DATE NOT NULL,is_active TINYINT DEFAULT 0,created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP) ENGINE=InnoDB;
CREATE TABLE terms(id TINYINT PRIMARY KEY,term_number TINYINT UNIQUE NOT NULL,term_name VARCHAR(20) UNIQUE NOT NULL) ENGINE=InnoDB;
INSERT IGNORE INTO terms VALUES(1,1,'First Term'),(2,2,'Second Term'),(3,3,'Third Term');
CREATE TABLE students(id INT AUTO_INCREMENT PRIMARY KEY,admission_no VARCHAR(30) UNIQUE NOT NULL,surname VARCHAR(80) NOT NULL,first_name VARCHAR(80) NOT NULL,other_names VARCHAR(120),gender ENUM('Male','Female') NOT NULL,status ENUM('Active','Completed','Withdrawn') DEFAULT 'Active',created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP) ENGINE=InnoDB;
CREATE TABLE staff(id INT AUTO_INCREMENT PRIMARY KEY,staff_no VARCHAR(30) UNIQUE NOT NULL,surname VARCHAR(80) NOT NULL,first_name VARCHAR(80) NOT NULL,status ENUM('Active','Inactive') DEFAULT 'Active') ENGINE=InnoDB;
CREATE TABLE users(id INT AUTO_INCREMENT PRIMARY KEY,username VARCHAR(80) UNIQUE NOT NULL,password_hash VARCHAR(255) NOT NULL,role ENUM('Admin','Teacher','Student') NOT NULL,staff_id INT UNIQUE NULL,student_id INT UNIQUE NULL,status ENUM('Active','Inactive','Suspended') DEFAULT 'Active',last_login DATETIME,created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,FOREIGN KEY(staff_id) REFERENCES staff(id),FOREIGN KEY(student_id) REFERENCES students(id)) ENGINE=InnoDB;
CREATE TABLE student_enrollments(id INT AUTO_INCREMENT PRIMARY KEY,student_id INT NOT NULL,session_id INT NOT NULL,class_level ENUM('JSS1','JSS2','JSS3','SS1','SS2','SS3') NOT NULL,department ENUM('Science','Arts','Commercial') NULL,is_current TINYINT DEFAULT 1,enrolled_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,UNIQUE(student_id,session_id),FOREIGN KEY(student_id) REFERENCES students(id),FOREIGN KEY(session_id) REFERENCES academic_sessions(id)) ENGINE=InnoDB;
CREATE TABLE subjects(id INT AUTO_INCREMENT PRIMARY KEY,subject_name VARCHAR(100) UNIQUE NOT NULL,is_active TINYINT DEFAULT 1) ENGINE=InnoDB;
CREATE TABLE department_subjects(id INT AUTO_INCREMENT PRIMARY KEY,department ENUM('Science','Arts','Commercial') NOT NULL,subject_id INT NOT NULL,is_compulsory TINYINT DEFAULT 0,UNIQUE(department,subject_id),FOREIGN KEY(subject_id) REFERENCES subjects(id)) ENGINE=InnoDB;
CREATE TABLE student_subjects(id INT AUTO_INCREMENT PRIMARY KEY,enrollment_id INT NOT NULL,subject_id INT NOT NULL,UNIQUE(enrollment_id,subject_id),FOREIGN KEY(enrollment_id) REFERENCES student_enrollments(id),FOREIGN KEY(subject_id) REFERENCES subjects(id)) ENGINE=InnoDB;
CREATE TABLE teaching_assignments(id INT AUTO_INCREMENT PRIMARY KEY,staff_id INT NOT NULL,subject_id INT NOT NULL,class_level ENUM('JSS1','JSS2','JSS3','SS1','SS2','SS3') NOT NULL,department ENUM('Science','Arts','Commercial') NULL,scope_key VARCHAR(20) NOT NULL,session_id INT NOT NULL,UNIQUE(staff_id,subject_id,class_level,scope_key,session_id),FOREIGN KEY(staff_id) REFERENCES staff(id),FOREIGN KEY(subject_id) REFERENCES subjects(id),FOREIGN KEY(session_id) REFERENCES academic_sessions(id)) ENGINE=InnoDB;
CREATE TABLE results(id BIGINT AUTO_INCREMENT PRIMARY KEY,enrollment_id INT NOT NULL,subject_id INT NOT NULL,term_id TINYINT NOT NULL,ca_score DECIMAL(6,2) NOT NULL,exam_score DECIMAL(6,2) NOT NULL,total_score DECIMAL(6,2) NOT NULL,grade ENUM('A1','B2','B3','C4','C5','C6','D7','E8','F9') NOT NULL,status ENUM('Draft','Submitted','Approved','Published') DEFAULT 'Draft',entered_by INT NULL,submitted_at DATETIME,approved_by INT NULL,approved_at DATETIME,published_at DATETIME,admin_edited_at DATETIME,created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,UNIQUE(enrollment_id,subject_id,term_id),FOREIGN KEY(enrollment_id) REFERENCES student_enrollments(id),FOREIGN KEY(subject_id) REFERENCES subjects(id),FOREIGN KEY(term_id) REFERENCES terms(id),FOREIGN KEY(entered_by) REFERENCES users(id),FOREIGN KEY(approved_by) REFERENCES users(id)) ENGINE=InnoDB;
CREATE TABLE result_pins(id INT AUTO_INCREMENT PRIMARY KEY,student_id INT UNIQUE NOT NULL,pin_hash VARCHAR(255) NOT NULL,is_active TINYINT DEFAULT 1,updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,FOREIGN KEY(student_id) REFERENCES students(id)) ENGINE=InnoDB;
CREATE TABLE audit_logs(id BIGINT AUTO_INCREMENT PRIMARY KEY,user_id INT NULL,action VARCHAR(80) NOT NULL,entity_type VARCHAR(80) NOT NULL,entity_id VARCHAR(80),details JSON,created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,FOREIGN KEY(user_id) REFERENCES users(id)) ENGINE=InnoDB;
INSERT IGNORE INTO subjects(subject_name) VALUES('Mathematics'),('Further Mathematics'),('English 1'),('English 3'),('Physics'),('Biology'),('Chemistry'),('Civic'),('Agricultural Science'),('Marketing'),('Economics'),('Geography'),('Data Processing'),('Livestock'),('CRS'),('Government'),('Literature'),('Yoruba'),('Commerce'),('Accounting');

CREATE TABLE class_subjects(
 id INT AUTO_INCREMENT PRIMARY KEY,
 session_id INT NOT NULL,
 class_level ENUM('JSS1','JSS2','JSS3','SS1','SS2','SS3') NOT NULL,
 department ENUM('Science','Arts','Commercial') NULL,
 scope_key VARCHAR(20) NOT NULL,
 subject_id INT NOT NULL,
 is_compulsory TINYINT DEFAULT 0,
 created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
 UNIQUE KEY uq_class_subject(session_id,class_level,scope_key,subject_id),
 KEY idx_class_subject_lookup(session_id,class_level,scope_key),
 FOREIGN KEY(session_id) REFERENCES academic_sessions(id),
 FOREIGN KEY(subject_id) REFERENCES subjects(id)
) ENGINE=InnoDB;
CREATE TABLE class_teacher_assignments(
 id INT AUTO_INCREMENT PRIMARY KEY,
 staff_id INT NOT NULL,
 session_id INT NOT NULL,
 class_level ENUM('JSS1','JSS2','JSS3','SS1','SS2','SS3') NOT NULL,
 department ENUM('Science','Arts','Commercial') NULL,
 scope_key VARCHAR(20) NOT NULL,
 created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
 UNIQUE KEY uq_class_teacher_slot(session_id,class_level,scope_key),
 FOREIGN KEY(staff_id) REFERENCES staff(id),
 FOREIGN KEY(session_id) REFERENCES academic_sessions(id)
) ENGINE=InnoDB;
CREATE TABLE class_teacher_comments(
 id BIGINT AUTO_INCREMENT PRIMARY KEY,
 enrollment_id INT NOT NULL,
 term_id TINYINT NOT NULL,
 staff_id INT NOT NULL,
 comment_text TEXT NOT NULL,
 created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
 updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
 UNIQUE KEY uq_class_comment(enrollment_id,term_id),
 FOREIGN KEY(enrollment_id) REFERENCES student_enrollments(id),
 FOREIGN KEY(term_id) REFERENCES terms(id),
 FOREIGN KEY(staff_id) REFERENCES staff(id)
) ENGINE=InnoDB;

-- General compulsory subjects for all senior departments; Further Mathematics is available but optional.
INSERT IGNORE INTO department_subjects(department,subject_id,is_compulsory)
SELECT d.department,s.id,IF(s.subject_name IN('Mathematics','English 1','English 3','Civic','Marketing','Economics','Data Processing'),1,0)
FROM (SELECT 'Science' department UNION ALL SELECT 'Arts' UNION ALL SELECT 'Commercial') d
JOIN subjects s ON s.subject_name IN('Mathematics','Further Mathematics','English 1','English 3','Civic','Marketing','Economics','Data Processing','Agricultural Science');
INSERT IGNORE INTO department_subjects(department,subject_id,is_compulsory) SELECT 'Science',id,0 FROM subjects WHERE subject_name IN('Physics','Biology','Chemistry','Geography','Livestock');
INSERT IGNORE INTO department_subjects(department,subject_id,is_compulsory) SELECT 'Arts',id,0 FROM subjects WHERE subject_name IN('CRS','Government','Literature','Yoruba');
INSERT IGNORE INTO department_subjects(department,subject_id,is_compulsory) SELECT 'Commercial',id,0 FROM subjects WHERE subject_name IN('Government','Commerce','Accounting');
