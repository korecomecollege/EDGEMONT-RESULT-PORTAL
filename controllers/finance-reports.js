const db = require('../config/db');

const validDate = v => typeof v === 'string' && /^\\d{4}-\\d{2}-\\d{2}$/.test(v) &&
  !Number.isNaN(Date.parse(v + 'T00:00:00Z')) &&
  new Date(v + 'T00:00:00Z').toISOString().slice(0,10) === v;
const amount = v => Number(v || 0);

exports.sessions = async (req, res) => {
  try {
    const [rows] = await db.query('SELECT id,session_name,is_active FROM academic_sessions ORDER BY start_date DESC');
    res.json({ success: true, sessions: rows });
  } catch (e) {
    console.error('Finance report sessions:', e);
    res.status(500).json({ success: false, message: 'Unable to load report filters.' });
  }
};

exports.summary = async (req, res) => {
  const { start_date: start, end_date: end, session_id: sessionRaw, term_id: termRaw } = req.query;
  if ((start && !validDate(start)) || (end && !validDate(end)) || (start && end && start > end)) {
    return res.status(400).json({ success: false, message: 'Enter a valid date range.' });
  }
  const sessionId = sessionRaw ? Number(sessionRaw) : null;
  const termId = termRaw ? Number(termRaw) : null;
  if ((sessionId !== null && (!Number.isSafeInteger(sessionId) || sessionId < 1)) ||
      (termId !== null && (![1,2,3].includes(termId)))) {
    return res.status(400).json({ success: false, message: 'Invalid session or term filter.' });
  }
  try {
    const paymentWhere = ["p.status='Confirmed'"];
    const paymentArgs = [];
    if (start) { paymentWhere.push('p.paid_date>=?'); paymentArgs.push(start); }
    if (end) { paymentWhere.push('p.paid_date<=?'); paymentArgs.push(end); }
    if (sessionId) { paymentWhere.push('e.session_id=?'); paymentArgs.push(sessionId); }
    const paymentSql = paymentWhere.join(' AND ');
    const [[totals]] = await db.query(
      `SELECT COALESCE(SUM(p.amount),0) collected,COUNT(*) transactions,
              MIN(p.paid_date) first_date,MAX(p.paid_date) last_date
       FROM payments p JOIN student_enrollments e ON e.id=p.enrollment_id WHERE ${paymentSql}`, paymentArgs);
    const [methods] = await db.query(
      `SELECT p.payment_method,COALESCE(SUM(p.amount),0) total,COUNT(*) transactions
       FROM payments p JOIN student_enrollments e ON e.id=p.enrollment_id WHERE ${paymentSql}
       GROUP BY p.payment_method ORDER BY p.payment_method`, paymentArgs);
    const [daily] = await db.query(
      `SELECT p.paid_date,COALESCE(SUM(p.amount),0) total,COUNT(*) transactions
       FROM payments p JOIN student_enrollments e ON e.id=p.enrollment_id WHERE ${paymentSql}
       GROUP BY p.paid_date ORDER BY p.paid_date`, paymentArgs);

    const billWhere = ["b.status IN ('Issued','PartiallyPaid','Paid')"];
    const billArgs = [];
    if (sessionId) { billWhere.push('b.session_id=?'); billArgs.push(sessionId); }
    if (termId) { billWhere.push('b.term_id=?'); billArgs.push(termId); }
    const billSql = billWhere.join(' AND ');
    const [classes] = await db.query(
      `SELECT e.class_level,COALESCE(e.department,'—') department,
              COALESCE(SUM(i.line_amount),0) billed,
              COALESCE(SUM(COALESCE(a.allocated,0)),0) allocated
       FROM student_bills b JOIN student_enrollments e ON e.id=b.enrollment_id
       JOIN student_bill_items i ON i.bill_id=b.id
       LEFT JOIN (SELECT pa.bill_item_id,SUM(pa.amount) allocated
                  FROM payment_allocations pa JOIN payments p ON p.id=pa.payment_id AND p.status='Confirmed'
                  GROUP BY pa.bill_item_id) a ON a.bill_item_id=i.id
       WHERE ${billSql}
       GROUP BY e.class_level,e.department ORDER BY e.class_level,e.department`, billArgs);
    const [unpaid] = await db.query(
      `SELECT st.admission_no,st.surname,st.first_name,st.other_names,e.class_level,e.department,
              ac.session_name,b.bill_number,b.term_id,
              COALESCE(SUM(i.line_amount),0) billed,
              COALESCE(SUM(COALESCE(a.allocated,0)),0) allocated
       FROM student_bills b JOIN student_enrollments e ON e.id=b.enrollment_id
       JOIN students st ON st.id=e.student_id JOIN academic_sessions ac ON ac.id=b.session_id
       JOIN student_bill_items i ON i.bill_id=b.id
       LEFT JOIN (SELECT pa.bill_item_id,SUM(pa.amount) allocated
                  FROM payment_allocations pa JOIN payments p ON p.id=pa.payment_id AND p.status='Confirmed'
                  GROUP BY pa.bill_item_id) a ON a.bill_item_id=i.id
       WHERE ${billSql}
       GROUP BY b.id,st.admission_no,st.surname,st.first_name,st.other_names,e.class_level,e.department,ac.session_name,b.bill_number,b.term_id
       HAVING billed>allocated ORDER BY e.class_level,e.department,st.surname,st.first_name`, billArgs);
    const methodTotals = { Cash: 0, Transfer: 0, POS: 0 };
    const methodCounts = { Cash: 0, Transfer: 0, POS: 0 };
    for (const row of methods) { if (Object.hasOwn(methodTotals,row.payment_method)) { methodTotals[row.payment_method]=amount(row.total); methodCounts[row.payment_method]=Number(row.transactions); } }
    res.json({
      success: true,
      filters: { start_date: start || null, end_date: end || null, session_id: sessionId, term_id: termId },
      collections: { total: amount(totals.collected), transactions: Number(totals.transactions), first_date: totals.first_date, last_date: totals.last_date, methods: methodTotals, method_counts: methodCounts, by_day: daily.map(x=>({ date:x.paid_date, total:amount(x.total), transactions:Number(x.transactions) })) },
      classes: classes.map(x=>({ class_level:x.class_level, department:x.department, billed:amount(x.billed), allocated:amount(x.allocated), outstanding:Math.max(0,amount(x.billed)-amount(x.allocated)) })),
      unpaid: unpaid.map(x=>({ ...x, billed:amount(x.billed), allocated:amount(x.allocated), outstanding:Math.max(0,amount(x.billed)-amount(x.allocated)) })),
      outstanding_total: unpaid.reduce((sum,x)=>sum+Math.max(0,amount(x.billed)-amount(x.allocated)),0)
    });
  } catch (e) {
    console.error('Finance reports:', e);
    res.status(500).json({ success: false, message: 'Unable to generate financial reports.' });
  }
};
