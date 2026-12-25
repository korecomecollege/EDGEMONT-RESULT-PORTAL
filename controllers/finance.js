const db = require('../config/db');
const crypto = require('crypto');

const METHODS = new Set(['Cash', 'Transfer', 'POS']);
const money = n => Number(n || 0);

function lagosDate() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Lagos', year: 'numeric', month: '2-digit', day: '2-digit'
  }).format(new Date());
}
function reference(prefix) {
  const date = lagosDate().replace(/-/g, '');
  return prefix + '-' + date + '-' + crypto.randomBytes(4).toString('hex').toUpperCase();
}
function validDate(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    !Number.isNaN(Date.parse(value + 'T00:00:00Z')) &&
    new Date(value + 'T00:00:00Z').toISOString().slice(0, 10) === value;
}
function validDateTime(value) {
  if (typeof value !== 'string' || !/^(\d{4}-\d{2}-\d{2})T([01]\d|2[0-3]):([0-5]\d)$/.test(value)) return false;
  return validDate(value.slice(0, 10));
}

exports.dashboard = async (q, s) => {
  try {
    const today = lagosDate();
    const [[total]] = await db.query(
      'SELECT COALESCE(SUM(amount),0) total, COUNT(*) transactions FROM payments WHERE status="Confirmed" AND paid_date=?',
      [today]
    );
    const [methods] = await db.query(
      'SELECT payment_method, COALESCE(SUM(amount),0) total, COUNT(*) transactions FROM payments WHERE status="Confirmed" AND paid_date=? GROUP BY payment_method',
      [today]
    );
    const [[allTime]] = await db.query(
      'SELECT COALESCE(SUM(amount),0) total FROM payments WHERE status="Confirmed"'
    );
    const [[outstanding]] = await db.query(
      `SELECT COALESCE(SUM(billed.total_amount),0)-COALESCE(SUM(received.total_amount),0) amount
       FROM (SELECT COALESCE(SUM(i.line_amount),0) total_amount FROM student_bill_items i
             JOIN student_bills b ON b.id=i.bill_id WHERE b.status IN ('Issued','PartiallyPaid','Paid')) billed
       CROSS JOIN (SELECT COALESCE(SUM(amount),0) total_amount FROM payments WHERE status='Confirmed') received`
    );
    const breakdown = { Cash: 0, Transfer: 0, POS: 0 };
    for (const row of methods) if (Object.hasOwn(breakdown, row.payment_method)) breakdown[row.payment_method] = money(row.total);
    s.json({ success: true, date: today, daily_total: money(total.total), transaction_count: Number(total.transactions),
      methods: breakdown, method_counts: Object.fromEntries(methods.map(x => [x.payment_method, Number(x.transactions)])),
      all_time_collected: money(allTime.total), outstanding_balance: Math.max(0, money(outstanding.amount)) });
  } catch (e) {
    console.error('Finance dashboard:', e);
    s.status(500).json({ success: false, message: 'Unable to load Finance Dashboard' });
  }
};

exports.students = async (q, s) => {
  try {
    const search = String(q.query.search || '').trim();
    if (search.length < 2) return s.json({ success: true, students: [] });
    const like = '%' + search + '%';
    const [students] = await db.query(
      `SELECT st.id student_id,st.admission_no,st.surname,st.first_name,st.other_names,
              e.id enrollment_id,e.class_level,e.department,ac.session_name,
              COALESCE((SELECT SUM(i.line_amount) FROM student_bills b JOIN student_bill_items i ON i.bill_id=b.id
                        WHERE b.enrollment_id=e.id AND b.status IN ('Issued','PartiallyPaid','Paid')),0) billed,
              COALESCE((SELECT SUM(p.amount) FROM payments p WHERE p.enrollment_id=e.id AND p.status='Confirmed'),0) paid
       FROM students st JOIN student_enrollments e ON e.student_id=st.id
       JOIN academic_sessions ac ON ac.id=e.session_id
       WHERE st.status='Active' AND e.is_current=1
         AND CONCAT_WS(' ',st.admission_no,st.surname,st.first_name,st.other_names) LIKE ?
       ORDER BY st.surname,st.first_name LIMIT 50`,
      [like]
    );
    s.json({ success: true, students: students.map(x => ({ ...x, billed: money(x.billed), paid: money(x.paid), balance: Math.max(0, money(x.billed)-money(x.paid)) })) });
  } catch (e) {
    console.error('Finance student search:', e);
    s.status(500).json({ success: false, message: 'Unable to search student accounts' });
  }
};

exports.account = async (q, s) => {
  try {
    const enrollmentId = Number(q.params.enrollmentId);
    const [[student]] = await db.query(
      `SELECT st.id student_id,st.admission_no,st.surname,st.first_name,st.other_names,
              e.id enrollment_id,e.class_level,e.department,ac.session_name
       FROM student_enrollments e JOIN students st ON st.id=e.student_id
       JOIN academic_sessions ac ON ac.id=e.session_id WHERE e.id=?`,
      [enrollmentId]
    );
    if (!student) return s.status(404).json({ success: false, message: 'Student enrollment not found' });
    const [bills] = await db.query(
      `SELECT b.id,b.bill_number,b.status,b.issue_date,b.due_date,
              COALESCE(SUM(i.line_amount),0) total
       FROM student_bills b LEFT JOIN student_bill_items i ON i.bill_id=b.id
       WHERE b.enrollment_id=? GROUP BY b.id ORDER BY b.created_at DESC`,
      [enrollmentId]
    );
    const [payments] = await db.query(
      `SELECT p.id,p.payment_number,p.amount,p.payment_method,p.paid_date,p.paid_at,p.bank_name,p.bank_transaction_reference,p.status,p.narration,
              r.receipt_number
       FROM payments p LEFT JOIN payment_receipts r ON r.payment_id=p.id
       WHERE p.enrollment_id=? ORDER BY p.paid_date DESC,p.id DESC`,
      [enrollmentId]
    );
    const billed = bills.filter(x => x.status !== 'Cancelled' && x.status !== 'Draft').reduce((a,x)=>a+money(x.total),0);
    const paid = payments.filter(x=>x.status==='Confirmed').reduce((a,x)=>a+money(x.amount),0);
    s.json({ success: true, student, bills: bills.map(x=>({...x,total:money(x.total)})),
      payments: payments.map(x=>({...x,amount:money(x.amount)})), billed, paid, balance: Math.max(0,billed-paid) });
  } catch (e) {
    console.error('Finance account:', e);
    s.status(500).json({ success: false, message: 'Unable to load student account' });
  }
};

exports.recordPayment = async (q, s) => {
  const studentId = Number(q.body?.student_id);
  const enrollmentId = Number(q.body?.enrollment_id);
  const amount = Number(q.body?.amount);
  const method = q.body?.payment_method;
  const paidAtInput = q.body?.paid_at;
  const paidDate = typeof paidAtInput === 'string' ? paidAtInput.slice(0, 10) : '';
  const paidAt = typeof paidAtInput === 'string' ? paidAtInput.replace('T', ' ') + ':00' : '';
  const bankName = String(q.body?.bank_name || '').trim().slice(0, 100);
  const bankReference = String(q.body?.bank_transaction_reference || '').trim().slice(0, 120);
  const narration = String(q.body?.narration || '').trim().slice(0, 255);
  if (!Number.isSafeInteger(studentId) || studentId < 1 ||
      !Number.isSafeInteger(enrollmentId) || enrollmentId < 1 ||
      !Number.isFinite(amount) || amount <= 0 || amount > 9999999999.99 ||
      !METHODS.has(method) || !validDateTime(paidAtInput) ||
      (method === 'Transfer' && (!bankName || !bankReference))) {
    return s.status(400).json({ success: false, message: 'Enter a valid student, amount, payment method and transaction date/time. Bank name and transfer reference are required for transfers.' });
  }
  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const [[enrollment]] = await connection.query(
      `SELECT e.id,e.student_id FROM student_enrollments e
       JOIN students st ON st.id=e.student_id WHERE e.id=? AND st.id=? FOR UPDATE`,
      [enrollmentId, studentId]
    );
    if (!enrollment) throw new Error('The selected student enrollment is invalid.');
    const paymentNumber = reference('EDG-PAY');
    const receiptNumber = reference('EDG-RCT');
    const [insert] = await connection.query(
      `INSERT INTO payments
       (payment_number,student_id,enrollment_id,payment_channel,payment_method,amount,currency,status,paid_date,paid_at,bank_name,bank_transaction_reference,narration,created_by,verified_by,verified_at)
       VALUES(?,?,?,'Manual',?,?,'NGN','Confirmed',?,?,?,?,?,?,?,NOW())`,
      [paymentNumber, studentId, enrollmentId, method, amount, paidDate, paidAt, bankName || null, bankReference || null, narration || null, q.user.id, q.user.id]
    );
    await connection.query(
      'INSERT INTO payment_receipts(receipt_number,payment_id,issued_by) VALUES(?,?,?)',
      [receiptNumber, insert.insertId, q.user.id]
    );
    await connection.query(
      'INSERT INTO financial_audit_logs(user_id,action,entity_type,entity_id,details) VALUES(?,?,?,?,?)',
      [q.user.id, 'PAYMENT_RECORDED', 'payment', String(insert.insertId),
       JSON.stringify({ payment_number: paymentNumber, receipt_number: receiptNumber, student_id: studentId,
         enrollment_id: enrollmentId, amount, payment_method: method, paid_date: paidDate, paid_at: paidAt, bank_name: bankName || null, bank_transaction_reference: bankReference || null })]
    );
    await connection.commit();
    s.status(201).json({ success: true, payment_id: insert.insertId, payment_number: paymentNumber,
      receipt_number: receiptNumber, amount, payment_method: method, paid_date: paidDate, paid_at: paidAt,
      message: 'Payment recorded and receipt number generated.' });
  } catch (e) {
    await connection.rollback();
    console.error('Finance payment:', e);
    s.status(400).json({ success: false, message: e.message || 'Unable to record payment' });
  } finally {
    connection.release();
  }
};

exports.receipt = async (q, s) => {
  try {
    const [[receipt]] = await db.query(
      `SELECT r.receipt_number,r.issued_at,p.payment_number,p.amount,p.currency,p.payment_method,p.paid_date,p.paid_at,p.bank_name,p.bank_transaction_reference,p.narration,
              st.admission_no,st.surname,st.first_name,st.other_names,e.class_level,e.department,ac.session_name
       FROM payment_receipts r JOIN payments p ON p.id=r.payment_id
       JOIN students st ON st.id=p.student_id JOIN student_enrollments e ON e.id=p.enrollment_id
       JOIN academic_sessions ac ON ac.id=e.session_id
       WHERE p.id=? AND p.status='Confirmed'`,
      [Number(q.params.paymentId)]
    );
    if (!receipt) return s.status(404).json({ success: false, message: 'Receipt not found' });
    s.json({ success: true, receipt });
  } catch (e) {
    console.error('Finance receipt:', e);
    s.status(500).json({ success: false, message: 'Unable to load receipt' });
  }
};
