const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const schema = fs.readFileSync(path.join(root, 'database/schema.sql'), 'utf8');
const financeMigration = fs.readFileSync(path.join(root, 'database/migrations/20261224_finance_foundation.sql'), 'utf8');

test('Edgemont schema uses its own database and all eleven class levels', () => {
  assert.match(schema, /CREATE DATABASE IF NOT EXISTS edgemont_results/);
  assert.match(schema, /USE edgemont_results/);
  for (const level of ['Primary 1', 'Primary 2', 'Primary 3', 'Primary 4', 'Primary 5', 'JSS1', 'JSS2', 'JSS3', 'SS1', 'SS2', 'SS3']) {
    assert.ok(schema.includes(level), level + ' must exist in the schema');
  }
  assert.doesNotMatch(schema, /arm\s+ENUM/i);
  assert.doesNotMatch(schema, /korecome/i);
});

test('Primary, JSS and SS class allocations have explicit non-null scope keys', () => {
  assert.ok(schema.includes('CREATE TABLE class_subjects('));
  assert.ok(schema.includes('CREATE TABLE class_teacher_assignments('));
  assert.ok(schema.includes('scope_key VARCHAR(20) NOT NULL'));
  const classSubjects = schema.split('CREATE TABLE class_subjects(')[1].split(') ENGINE=InnoDB')[0];
  const classTeachers = schema.split('CREATE TABLE class_teacher_assignments(')[1].split(') ENGINE=InnoDB')[0];
  assert.ok(classSubjects.includes('scope_key VARCHAR(20) NOT NULL'));
  assert.ok(classTeachers.includes('scope_key VARCHAR(20) NOT NULL'));
});

test('finance migration adds scoped fee structures, student bills and payment allocation ledger', () => {
  for (const table of [
    'fee_categories', 'fee_structures', 'student_bills', 'student_bill_items',
    'payments', 'payment_allocations', 'payment_receipts',
    'payment_gateway_events', 'financial_audit_logs'
  ]) {
    assert.match(financeMigration, new RegExp('CREATE TABLE IF NOT EXISTS ' + table + '\\b'), table);
  }
  assert.match(financeMigration, /UNIQUE KEY uq_student_bill_period/);
  assert.match(financeMigration, /UNIQUE KEY uq_payment_provider_reference/);
  assert.match(financeMigration, /UNIQUE KEY uq_gateway_event/);
  assert.match(financeMigration, /payment_channel ENUM\('Manual'\)/);
  assert.match(financeMigration, /ENUM\('Cash','Transfer','POS'\)/);
  assert.match(financeMigration, /ENUM\('Pending','Confirmed','Failed','Reversed'\)/);
  assert.match(financeMigration, /ENUM\('Admin','Teacher','Student'\)/);
  assert.doesNotMatch(financeMigration, /FinanceOfficer/);
  assert.match(financeMigration, /bank_name VARCHAR\(100\) NULL/);
  assert.match(financeMigration, /bank_transaction_reference VARCHAR\(120\) NULL/);
  assert.match(financeMigration, /paid_date DATE NOT NULL/);
  assert.match(financeMigration, /KEY idx_payment_status_date \(status,paid_date\)/);
  assert.match(financeMigration, /recorded_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP/);
  assert.match(financeMigration, /verified_at DATETIME NULL/);
  assert.match(financeMigration, /payment_number VARCHAR\(40\) NOT NULL UNIQUE/);
});

test('finance ledger supports NGN and keeps receipts unique per confirmed payment', () => {
  assert.match(financeMigration, /currency CHAR\(3\) NOT NULL DEFAULT 'NGN'/);
  assert.match(financeMigration, /receipt_number VARCHAR\(40\) NOT NULL UNIQUE/);
  assert.match(financeMigration, /payment_id BIGINT NOT NULL UNIQUE/);
});

test('admin controller exposes Edgemont class allocation workflows', () => {
  const admin = require('../controllers/admin');
  for (const name of ['addStudent', 'updateStudent', 'classSubjects', 'saveClassSubjects', 'classTeachers', 'saveClassTeacher']) {
    assert.equal(typeof admin[name], 'function', name + ' controller must be available');
  }
});

test('teacher controller exposes score and class-teacher workflows', () => {
  const teacher = require('../controllers/teacher');
  for (const name of ['assignments', 'sheet', 'save', 'submit', 'classTeacherClasses', 'classTeacherStudents', 'saveClassTeacherComment']) {
    assert.equal(typeof teacher[name], 'function', name + ' controller must be available');
  }
});

test('Express application can be loaded for local and Vercel hosting', () => {
  const app = require('../app');
  assert.equal(typeof app, 'function');
});

test('finance module exposes manual payment methods and dedicated access controls', () => {
  const finance = fs.readFileSync(path.join(root, 'controllers/finance.js'), 'utf8');
  const api = fs.readFileSync(path.join(root, 'routes/api.js'), 'utf8');
  const page = fs.readFileSync(path.join(root, 'public/finance.html'), 'utf8');
  const script = fs.readFileSync(path.join(root, 'public/js/finance.js'), 'utf8');
  for (const method of ['Cash', 'Transfer', 'POS']) assert.ok(finance.includes(method));
  assert.ok(finance.includes('Africa/Lagos'));
  assert.match(finance, /payment_number/);
  assert.match(finance, /receipt_number/);
  assert.ok(api.includes("roles('Admin')"));
  assert.ok(!api.includes('FinanceOfficer'));
  assert.match(page, /name="payment_method"/);
  assert.match(page, /value="Transfer"/);
  assert.match(page, /value="Cash"/);
  assert.match(page, /value="POS"/);
  assert.match(script, /daily_total/);
  assert.match(script, /role!=='Admin'/);
});


test('finance management provides admin-only fee setup and student bill generation', () => {
  const management = require('../controllers/finance-management');
  const api = fs.readFileSync(path.join(root, 'routes/api.js'), 'utf8');
  for (const name of ['categories', 'createCategory', 'feeStructures', 'saveFeeStructure', 'generateBill']) {
    assert.equal(typeof management[name], 'function', name + ' controller must be available');
  }
  for (const endpoint of [
    "/finance/categories", "/finance/fee-structures",
    "/finance/accounts/:enrollmentId/bills"
  ]) {
    assert.ok(api.includes(endpoint), endpoint + ' route must exist');
  }
  assert.match(api, /financeManagement\.generateBill/);
  assert.match(api, /roles\('Admin'\), financeManagement/);
});


test('finance allocates confirmed receipts to oldest bill items and tracks unapplied credit', () => {
  const finance = fs.readFileSync(path.join(root, 'controllers/finance.js'), 'utf8');
  const page = fs.readFileSync(path.join(root, 'public/finance.html'), 'utf8');
  const script = fs.readFileSync(path.join(root, 'public/js/finance.js'), 'utf8');
  assert.match(finance, /INSERT INTO payment_allocations/);
  assert.match(finance, /ORDER BY b\.issue_date,b\.id,i\.id/);
  assert.match(finance, /allocated_amount/);
  assert.match(finance, /unapplied_credit/);
  assert.ok(finance.includes('GREATEST(0,i.line_amount-COALESCE(SUM(CASE WHEN allocation_payment.id IS NOT NULL THEN pa.amount ELSE 0 END),0))'));
  assert.match(page, /id="setupSection"/);
  assert.match(page, /id="feeStructureForm"/);
  assert.match(page, /id="billForm"/);
  assert.match(script, /\/api\/finance\/fee-structures/);
  assert.match(script, /\/api\/finance\/accounts\//);
  assert.match(script, /accountCredit/);
});

test('payment reversals are Admin-only, reasoned, audited and excluded from confirmed allocation totals', () => {
  const finance = fs.readFileSync(path.join(root, 'controllers/finance.js'), 'utf8');
  const api = fs.readFileSync(path.join(root, 'routes/api.js'), 'utf8');
  const script = fs.readFileSync(path.join(root, 'public/js/finance.js'), 'utf8');
  assert.ok(finance.includes('exports.reversePayment'));
  assert.ok(finance.includes('PAYMENT_REVERSED'));
  assert.ok(finance.includes("status='Reversed'"));
  assert.ok(finance.includes("p.status='Confirmed'"));
  assert.ok(finance.includes("allocation_payment.status='Confirmed'"));
  assert.ok(api.includes("r.post('/finance/payments/:paymentId/reverse', auth, roles('Admin'), finance.reversePayment)"));
  assert.ok(script.includes('reverse-payment'));
  assert.ok(script.includes('minimum 8 characters'));
  assert.ok(script.includes('View reversed receipt'));
});

test('finance supports audited Admin discounts and waivers against outstanding bill items',()=>{const management=fs.readFileSync(path.join(root,'controllers/finance-management.js'),'utf8');const finance=fs.readFileSync(path.join(root,'controllers/finance.js'),'utf8');const api=fs.readFileSync(path.join(root,'routes/api.js'),'utf8');const page=fs.readFileSync(path.join(root,'public/finance.html'),'utf8');const script=fs.readFileSync(path.join(root,'public/js/finance.js'),'utf8');assert.ok(management.includes('exports.adjustBillItem'));assert.ok(management.includes("['Discount','Waiver']"));assert.ok(management.includes('original_line_amount'));assert.ok(finance.includes('items:itemsByBill.get'));assert.ok(api.includes("r.post('/finance/bill-items/:billItemId/adjustments', auth, roles('Admin'), financeManagement.adjustBillItem)"));assert.ok(page.includes('id="billAdjustmentForm"'));assert.ok(page.includes('value="Discount"'));assert.ok(page.includes('value="Waiver"'));assert.ok(script.includes('/api/finance/bill-items/'));});

test('bill adjustment migration retains discount and waiver audit records',()=>{const migration=fs.readFileSync(path.join(root,'database/migrations/20261224_finance_bill_adjustments.sql'),'utf8');assert.match(migration,/CREATE TABLE IF NOT EXISTS bill_adjustments/);assert.match(migration,/ENUM\('Discount','Waiver'\)/);assert.match(migration,/original_line_amount DECIMAL/);assert.match(migration,/adjusted_line_amount DECIMAL/);assert.match(migration,/reason VARCHAR\(500\) NOT NULL/);assert.match(migration,/created_by INT NOT NULL/);});


test('finance reports are Admin-only and provide collection, class and outstanding summaries',()=>{
 const reports=fs.readFileSync(path.join(root,'controllers/finance-reports.js'),'utf8');
 const api=fs.readFileSync(path.join(root,'routes/api.js'),'utf8');
 const page=fs.readFileSync(path.join(root,'public/finance.html'),'utf8');
 const script=fs.readFileSync(path.join(root,'public/js/finance.js'),'utf8');
 assert.ok(api.includes("r.get('/finance/reports/sessions', auth, roles('Admin'), financeReports.sessions)"));
 assert.ok(api.includes("r.get('/finance/reports/summary', auth, roles('Admin'), financeReports.summary)"));
 assert.ok(reports.includes("p.status='Confirmed'"));
 assert.ok(reports.includes('p.paid_date>=?'));
 assert.ok(reports.includes('p.paid_date<=?'));
 assert.ok(reports.includes('payment_method'));
 assert.ok(reports.includes('payment_allocations'));
 assert.ok(reports.includes('student_bills'));
 assert.ok(page.includes('id="reportsSection"'));
 assert.ok(page.includes('id="reportFilterForm"'));
 assert.ok(page.includes('id="exportReportCsv"'));
 assert.ok(page.includes('id="printReport"'));
 assert.ok(script.includes('edgemont-financial-report.csv'));
 assert.ok(script.includes('window.print()'));
});


test('login routes Admin, Teacher and Student accounts to their correct portals',()=>{
  const login=fs.readFileSync(path.join(root,'public/js/login.js'),'utf8');
  const auth=fs.readFileSync(path.join(root,'controllers/auth.js'),'utf8');
  assert.ok(login.includes("Admin:'/admin.html'"));
  assert.ok(login.includes("Teacher:'/teacher.html'"));
  assert.ok(login.includes("Student:'/student.html'"));
  assert.match(auth,/JWT_SECRET/);
  assert.match(auth,/Invalid login details/);
  assert.match(auth,/Unable to sign in right now/);
});

test('Primary class migration updates every class-level database enum without touching result data', () => {
  const migration = fs.readFileSync(path.join(root, 'database/migrations/20261228_primary_classes.sql'), 'utf8');
  for (const table of ['student_enrollments', 'teaching_assignments', 'class_subjects', 'class_teacher_assignments']) {
    assert.match(migration, new RegExp('ALTER TABLE ' + table + '[\\s\\S]*?MODIFY COLUMN class_level ENUM'));
  }
  for (const level of ['Primary 1', 'Primary 2', 'Primary 3', 'Primary 4', 'Primary 5']) {
    assert.ok(migration.includes(level), level + ' must be supported by the production migration');
  }
  assert.doesNotMatch(migration, /DELETE FROM results|TRUNCATE|DROP TABLE/i);
});

test('Admin class selectors expose Primary, JSS and SS classes and only SS uses departments', () => {
  const page = fs.readFileSync(path.join(root, 'public/admin.html'), 'utf8');
  const script = fs.readFileSync(path.join(root, 'public/js/admin.js'), 'utf8');
  for (const level of ['Primary 1', 'Primary 2', 'Primary 3', 'Primary 4', 'Primary 5']) assert.ok(page.includes(level));
  assert.match(script, /startsWith\('SS'\)/);
  assert.match(script, /departmentSelect\.disabled=!senior/);
});
