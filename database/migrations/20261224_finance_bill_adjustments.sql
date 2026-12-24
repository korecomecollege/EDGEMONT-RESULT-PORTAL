-- Edgemont Finance: auditable bill-item discounts and waivers.
-- Apply once to the dedicated edgemont_results database after the code is deployed.
-- The adjustment record is append-only; bill item line_amount stores the current net charge.

CREATE TABLE IF NOT EXISTS bill_adjustments (
  id BIGINT AUTO_INCREMENT PRIMARY KEY,
  bill_id BIGINT NOT NULL,
  bill_item_id BIGINT NOT NULL,
  adjustment_type ENUM('Discount','Waiver') NOT NULL,
  amount DECIMAL(12,2) NOT NULL,
  original_line_amount DECIMAL(12,2) NOT NULL,
  adjusted_line_amount DECIMAL(12,2) NOT NULL,
  reason VARCHAR(500) NOT NULL,
  created_by INT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_bill_adjustment_bill (bill_id,created_at),
  KEY idx_bill_adjustment_item (bill_item_id,created_at),
  CONSTRAINT fk_bill_adjustment_bill FOREIGN KEY (bill_id) REFERENCES student_bills(id),
  CONSTRAINT fk_bill_adjustment_item FOREIGN KEY (bill_item_id) REFERENCES student_bill_items(id),
  CONSTRAINT fk_bill_adjustment_user FOREIGN KEY (created_by) REFERENCES users(id)
) ENGINE=InnoDB;
