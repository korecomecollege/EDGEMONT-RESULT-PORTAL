-- Edgemont Finance Portal foundation.
-- Apply once to the dedicated edgemont_results database.
-- Financial records are append-oriented: do not delete confirmed payments.

ALTER TABLE users
  MODIFY COLUMN role ENUM('Admin','Teacher','Student','FinanceOfficer') NOT NULL;

CREATE TABLE IF NOT EXISTS fee_categories (
  id INT AUTO_INCREMENT PRIMARY KEY,
  code VARCHAR(40) NOT NULL UNIQUE,
  name VARCHAR(120) NOT NULL,
  description VARCHAR(255) NULL,
  is_active TINYINT NOT NULL DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS fee_structures (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  session_id INT NOT NULL,
  term_id TINYINT NOT NULL,
  class_level ENUM('JSS1','JSS2','JSS3','SS1','SS2','SS3') NOT NULL,
  department ENUM('Science','Arts','Commercial') NULL,
  scope_key VARCHAR(20) NOT NULL,
  fee_category_id INT NOT NULL,
  amount DECIMAL(12,2) NOT NULL,
  due_date DATE NULL,
  is_active TINYINT NOT NULL DEFAULT 1,
  created_by INT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_fee_structure_scope (session_id,term_id,class_level,scope_key,fee_category_id),
  KEY idx_fee_structure_lookup (session_id,term_id,class_level,scope_key,is_active),
  CONSTRAINT fk_fee_structure_session FOREIGN KEY (session_id) REFERENCES academic_sessions(id),
  CONSTRAINT fk_fee_structure_term FOREIGN KEY (term_id) REFERENCES terms(id),
  CONSTRAINT fk_fee_structure_category FOREIGN KEY (fee_category_id) REFERENCES fee_categories(id),
  CONSTRAINT fk_fee_structure_creator FOREIGN KEY (created_by) REFERENCES users(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS student_bills (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  bill_number VARCHAR(40) NOT NULL UNIQUE,
  enrollment_id INT NOT NULL,
  session_id INT NOT NULL,
  term_id TINYINT NOT NULL,
  status ENUM('Draft','Issued','PartiallyPaid','Paid','Cancelled') NOT NULL DEFAULT 'Draft',
  issue_date DATE NULL,
  due_date DATE NULL,
  notes VARCHAR(500) NULL,
  created_by INT NULL,
  issued_by INT NULL,
  issued_at DATETIME NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_student_bill_period (enrollment_id,session_id,term_id),
  KEY idx_student_bill_status (status,session_id,term_id),
  CONSTRAINT fk_student_bill_enrollment FOREIGN KEY (enrollment_id) REFERENCES student_enrollments(id),
  CONSTRAINT fk_student_bill_session FOREIGN KEY (session_id) REFERENCES academic_sessions(id),
  CONSTRAINT fk_student_bill_term FOREIGN KEY (term_id) REFERENCES terms(id),
  CONSTRAINT fk_student_bill_creator FOREIGN KEY (created_by) REFERENCES users(id),
  CONSTRAINT fk_student_bill_issuer FOREIGN KEY (issued_by) REFERENCES users(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS student_bill_items (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  bill_id BIGINT NOT NULL,
  fee_category_id INT NOT NULL,
  description VARCHAR(180) NOT NULL,
  quantity DECIMAL(8,2) NOT NULL DEFAULT 1,
  unit_amount DECIMAL(12,2) NOT NULL,
  line_amount DECIMAL(12,2) NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  KEY idx_bill_items_bill (bill_id),
  CONSTRAINT fk_bill_item_bill FOREIGN KEY (bill_id) REFERENCES student_bills(id),
  CONSTRAINT fk_bill_item_category FOREIGN KEY (fee_category_id) REFERENCES fee_categories(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS payments (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  payment_number VARCHAR(40) NOT NULL UNIQUE,
  student_id INT NOT NULL,
  enrollment_id INT NOT NULL,
  payment_channel ENUM('Manual','Online') NOT NULL,
  payment_method ENUM('Cash','BankTransfer','POS','OnlineGateway','Other') NOT NULL,
  provider VARCHAR(40) NULL,
  provider_reference VARCHAR(120) NULL,
  idempotency_key VARCHAR(100) NULL,
  amount DECIMAL(12,2) NOT NULL,
  currency CHAR(3) NOT NULL DEFAULT 'NGN',
  status ENUM('Pending','Confirmed','Failed','Reversed') NOT NULL DEFAULT 'Pending',
  payer_name VARCHAR(160) NULL,
  payer_email VARCHAR(190) NULL,
  payer_phone VARCHAR(40) NULL,
  bank_name VARCHAR(100) NULL,
  bank_transaction_reference VARCHAR(120) NULL,
  reported_paid_at DATETIME NULL,
  paid_at DATETIME NULL,
  payment_proof_path VARCHAR(500) NULL,
  narration VARCHAR(255) NULL,
  created_by INT NULL,
  verified_by INT NULL,
  verified_at DATETIME NULL,
  recorded_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_payment_provider_reference (provider,provider_reference),
  UNIQUE KEY uq_payment_idempotency (idempotency_key),
  KEY idx_payment_student_date (student_id,paid_at),
  KEY idx_payment_enrollment_status (enrollment_id,status),
  KEY idx_payment_status_date (status,recorded_at),
  KEY idx_payment_bank_reference (bank_name,bank_transaction_reference),
  CONSTRAINT fk_payment_student FOREIGN KEY (student_id) REFERENCES students(id),
  CONSTRAINT fk_payment_enrollment FOREIGN KEY (enrollment_id) REFERENCES student_enrollments(id),
  CONSTRAINT fk_payment_creator FOREIGN KEY (created_by) REFERENCES users(id),
  CONSTRAINT fk_payment_verifier FOREIGN KEY (verified_by) REFERENCES users(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS payment_allocations (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  payment_id BIGINT NOT NULL,
  bill_item_id BIGINT NOT NULL,
  amount DECIMAL(12,2) NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_payment_bill_item (payment_id,bill_item_id),
  KEY idx_allocation_bill_item (bill_item_id),
  CONSTRAINT fk_allocation_payment FOREIGN KEY (payment_id) REFERENCES payments(id),
  CONSTRAINT fk_allocation_bill_item FOREIGN KEY (bill_item_id) REFERENCES student_bill_items(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS payment_receipts (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  receipt_number VARCHAR(40) NOT NULL UNIQUE,
  payment_id BIGINT NOT NULL UNIQUE,
  issued_by INT NULL,
  issued_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_receipt_payment FOREIGN KEY (payment_id) REFERENCES payments(id),
  CONSTRAINT fk_receipt_issuer FOREIGN KEY (issued_by) REFERENCES users(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS payment_gateway_events (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  provider VARCHAR(40) NOT NULL,
  provider_event_id VARCHAR(160) NOT NULL,
  event_type VARCHAR(100) NOT NULL,
  payment_reference VARCHAR(120) NULL,
  processing_status ENUM('Received','Processed','Rejected') NOT NULL DEFAULT 'Received',
  payload JSON NULL,
  received_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  processed_at DATETIME NULL,
  UNIQUE KEY uq_gateway_event (provider,provider_event_id),
  KEY idx_gateway_reference (provider,payment_reference)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS financial_audit_logs (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NULL,
  action VARCHAR(80) NOT NULL,
  entity_type VARCHAR(80) NOT NULL,
  entity_id VARCHAR(80) NULL,
  details JSON NULL,
  ip_address VARCHAR(45) NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  KEY idx_finance_audit_entity (entity_type,entity_id),
  KEY idx_finance_audit_user_date (user_id,created_at),
  CONSTRAINT fk_finance_audit_user FOREIGN KEY (user_id) REFERENCES users(id)
) ENGINE=InnoDB;
