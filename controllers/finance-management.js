const db = require('../config/db');
const crypto = require('crypto');

const CLASSES = new Set(['JSS1','JSS2','JSS3','SS1','SS2','SS3']);
const DEPARTMENTS = new Set(['Science','Arts','Commercial']);
const datePattern = /^\d{4}-\d{2}-\d{2}$/;

function validDate(value) {
  return value == null || value === '' || (typeof value === 'string' &&
    datePattern.test(value) && !Number.isNaN(Date.parse(value + 'T00:00:00Z')) &&
    new Date(value + 'T00:00:00Z').toISOString().slice(0,10) === value);
}
function billReference() {
  const date = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Lagos', year: 'numeric', month: '2-digit', day: '2-digit'
  }).format(new Date()).replace(/-/g, '');
  return 'EDG-BILL-' + date + '-' + crypto.randomBytes(4).toString('hex').toUpperCase();
}
function audit(connection, userId, action, entityType, entityId, details) {
  return connection.query(
    'INSERT INTO financial_audit_logs(user_id,action,entity_type,entity_id,details) VALUES(?,?,?,?,?)',
    [userId, action, entityType, String(entityId), JSON.stringify(details)]
  );
}

exports.categories = async (req, res) => {
  try {
    const [rows] = await db.query(
      'SELECT id,code,name,description,is_active FROM fee_categories ORDER BY name'
    );
    res.json({ success: true, categories: rows });
  } catch (error) {
    console.error('Finance fee categories:', error);
    res.status(500).json({ success: false, message: 'Unable to load fee categories' });
  }
};

exports.createCategory = async (req, res) => {
  const code = String(req.body?.code || '').trim().toUpperCase();
  const name = String(req.body?.name || '').trim();
  const description = String(req.body?.description || '').trim().slice(0,255);
  if (!/^[A-Z0-9_-]{2,40}$/.test(code) || name.length < 2 || name.length > 120) {
    return res.status(400).json({ success: false, message: 'Enter a valid fee code and category name.' });
  }
  try {
    const [result] = await db.query(
      'INSERT INTO fee_categories(code,name,description) VALUES(?,?,?)',
      [code, name, description || null]
    );
    res.status(201).json({ success: true, category_id: result.insertId, message: 'Fee category created.' });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') return res.status(409).json({ success: false, message: 'That fee code already exists.' });
    console.error('Finance create category:', error);
    res.status(500).json({ success: false, message: 'Unable to create fee category' });
  }
};

exports.feeStructures = async (req, res) => {
  try {
    const [rows] = await db.query(
      `SELECT f.id,f.session_id,s.session_name,f.term_id,t.term_name,f.class_level,
              f.department,f.scope_key,f.fee_category_id,c.code category_code,c.name category_name,
              f.amount,f.due_date,f.is_active
       FROM fee_structures f
       JOIN academic_sessions s ON s.id=f.session_id
       JOIN terms t ON t.id=f.term_id
       JOIN fee_categories c ON c.id=f.fee_category_id
       ORDER BY s.session_name DESC,f.term_id,f.class_level,f.scope_key,c.name`
    );
    res.json({ success: true, fee_structures: rows });
  } catch (error) {
    console.error('Finance fee structures:', error);
    res.status(500).json({ success: false, message: 'Unable to load fee structures' });
  }
};

exports.saveFeeStructure = async (req, res) => {
  const sessionId = Number(req.body?.session_id);
  const termId = Number(req.body?.term_id);
  const categoryId = Number(req.body?.fee_category_id);
  const classLevel = req.body?.class_level;
  const department = req.body?.department || null;
  const amount = Number(req.body?.amount);
  const dueDate = req.body?.due_date || null;
  if (!Number.isSafeInteger(sessionId) || sessionId < 1 ||
      ![1,2,3].includes(termId) || !Number.isSafeInteger(categoryId) || categoryId < 1 ||
      !CLASSES.has(classLevel) || (department && !DEPARTMENTS.has(department)) ||
      !Number.isFinite(amount) || amount < 0 || amount > 9999999999.99 ||
      !validDate(dueDate)) {
    return res.status(400).json({ success: false, message: 'Enter valid session, term, class, fee category, amount and due date.' });
  }
  if (classLevel.startsWith('JSS') && department) {
    return res.status(400).json({ success: false, message: 'Junior classes do not have departments.' });
  }
  const scopeKey = department || 'ALL';
  try {
    const [result] = await db.query(
      `INSERT INTO fee_structures
       (session_id,term_id,class_level,department,scope_key,fee_category_id,amount,due_date,created_by)
       VALUES(?,?,?,?,?,?,?,?,?)
       ON DUPLICATE KEY UPDATE department=VALUES(department),amount=VALUES(amount),
         due_date=VALUES(due_date),is_active=1,updated_at=CURRENT_TIMESTAMP`,
      [sessionId,termId,classLevel,department,scopeKey,categoryId,amount,dueDate,req.user.id]
    );
    res.status(201).json({ success: true, fee_structure_id: result.insertId || null, message: 'Fee structure saved.' });
  } catch (error) {
    console.error('Finance save fee structure:', error);
    res.status(500).json({ success: false, message: 'Unable to save fee structure' });
  }
};

exports.generateBill = async (req, res) => {
  const enrollmentId = Number(req.params.enrollmentId);
  const termId = Number(req.body?.term_id);
  const dueDate = req.body?.due_date || null;
  const notes = String(req.body?.notes || '').trim().slice(0,500);
  if (!Number.isSafeInteger(enrollmentId) || enrollmentId < 1 ||
      ![1,2,3].includes(termId) || !validDate(dueDate)) {
    return res.status(400).json({ success: false, message: 'Enter a valid enrollment, term and due date.' });
  }
  const connection = await db.getConnection();
  try {
    await connection.beginTransaction();
    const [[enrollment]] = await connection.query(
      `SELECT e.id,e.student_id,e.session_id,e.class_level,e.department
       FROM student_enrollments e JOIN students st ON st.id=e.student_id
       WHERE e.id=? AND st.status='Active' FOR UPDATE`,
      [enrollmentId]
    );
    if (!enrollment) throw new Error('The selected student enrollment is not active.');
    const [existing] = await connection.query(
      'SELECT id,bill_number,status FROM student_bills WHERE enrollment_id=? AND session_id=? AND term_id=? FOR UPDATE',
      [enrollment.id,enrollment.session_id,termId]
    );
    if (existing.length) throw new Error('A bill already exists for this student, session and term.');
    const scopeKey = enrollment.department || 'ALL';
    const [fees] = await connection.query(
      `SELECT f.fee_category_id,c.name category_name,f.amount,f.due_date
       FROM fee_structures f JOIN fee_categories c ON c.id=f.fee_category_id
       WHERE f.session_id=? AND f.term_id=? AND f.class_level=? AND f.is_active=1
         AND f.scope_key IN ('ALL',?)
         AND (f.scope_key=? OR NOT EXISTS (
           SELECT 1 FROM fee_structures specific
           WHERE specific.session_id=f.session_id AND specific.term_id=f.term_id
             AND specific.class_level=f.class_level AND specific.scope_key=?
             AND specific.fee_category_id=f.fee_category_id AND specific.is_active=1
         ))
       ORDER BY c.name`,
      [enrollment.session_id,termId,enrollment.class_level,scopeKey,scopeKey,scopeKey]
    );
    if (!fees.length) throw new Error('No active fee structure is configured for this student\'s class, department, session and term.');
    const total = fees.reduce((sum, fee) => sum + Number(fee.amount || 0), 0);
    if (total <= 0) throw new Error('The configured fee total must be greater than zero.');
    const billNumber = billReference();
    const issueDate = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Africa/Lagos', year: 'numeric', month: '2-digit', day: '2-digit'
    }).format(new Date());
    const effectiveDueDate = dueDate || fees.map(x => x.due_date).filter(Boolean).sort()[0] || null;
    const [bill] = await connection.query(
      `INSERT INTO student_bills
       (bill_number,enrollment_id,session_id,term_id,status,issue_date,due_date,notes,created_by,issued_by,issued_at)
       VALUES(?,?,?,?,'Issued',?,?,?,?,?,NOW())`,
      [billNumber,enrollment.id,enrollment.session_id,termId,issueDate,effectiveDueDate,notes || null,req.user.id,req.user.id]
    );
    for (const fee of fees) {
      await connection.query(
        `INSERT INTO student_bill_items(bill_id,fee_category_id,description,quantity,unit_amount,line_amount)
         VALUES(?,?,?,1,?,?)`,
        [bill.insertId,fee.fee_category_id,fee.category_name,fee.amount,fee.amount]
      );
    }
    await audit(connection,req.user.id,'BILL_ISSUED','student_bill',bill.insertId,
      { bill_number:billNumber,enrollment_id:enrollment.id,session_id:enrollment.session_id,term_id:termId,total });
    await connection.commit();
    res.status(201).json({ success:true,bill_id:bill.insertId,bill_number:billNumber,total,
      item_count:fees.length,issue_date:issueDate,due_date:effectiveDueDate,message:'Student bill generated and issued.' });
  } catch (error) {
    await connection.rollback();
    const conflict = error.code === 'ER_DUP_ENTRY';
    res.status(conflict ? 409 : 400).json({ success:false,message:error.message || 'Unable to generate student bill' });
  } finally {
    connection.release();
  }
};

exports.adjustBillItem = async (req, res) => {
 const itemId=Number(req.params.billItemId), type=req.body?.adjustment_type, amount=Number(req.body?.amount), reason=String(req.body?.reason||'').trim();
 if(!Number.isSafeInteger(itemId)||itemId<1||!['Discount','Waiver'].includes(type)||!Number.isFinite(amount)||amount<=0||amount>9999999999.99||Math.round(amount*100)!==amount*100||reason.length<8||reason.length>500) return res.status(400).json({success:false,message:'Enter a valid discount or waiver amount and a reason of at least 8 characters.'});
 const connection=await db.getConnection();
 try {
  await connection.beginTransaction();
  const [[item]]=await connection.query('SELECT i.id,i.bill_id,i.description,i.line_amount,b.status,b.bill_number FROM student_bill_items i JOIN student_bills b ON b.id=i.bill_id WHERE i.id=? FOR UPDATE',[itemId]);
  if(!item){await connection.rollback();return res.status(404).json({success:false,message:'Bill item not found.'});}
  if(!['Issued','PartiallyPaid','Paid'].includes(item.status)){await connection.rollback();return res.status(409).json({success:false,message:'Only issued bills can be adjusted.'});}
  const [[allocation]]=await connection.query("SELECT COALESCE(SUM(pa.amount),0) allocated FROM payment_allocations pa JOIN payments p ON p.id=pa.payment_id AND p.status='Confirmed' WHERE pa.bill_item_id=?",[itemId]);
  const original=Number(item.line_amount), allocated=Number(allocation.allocated), outstanding=Math.max(0,Math.round((original-allocated)*100)/100);
  if(amount>outstanding+0.000001){await connection.rollback();return res.status(409).json({success:false,message:'Adjustment exceeds this bill item outstanding balance of NGN '+outstanding.toFixed(2)+'.'});}
  const adjusted=Math.round((original-amount)*100)/100;
  await connection.query('UPDATE student_bill_items SET line_amount=? WHERE id=?',[adjusted,itemId]);
  const [inserted]=await connection.query('INSERT INTO bill_adjustments(bill_id,bill_item_id,adjustment_type,amount,original_line_amount,adjusted_line_amount,reason,created_by) VALUES(?,?,?,?,?,?,?,?)',[item.bill_id,itemId,type,amount,original,adjusted,reason,req.user.id]);
  const [[totals]]=await connection.query("SELECT COALESCE(SUM(i.line_amount),0) total,COALESCE(SUM((SELECT SUM(pa.amount) FROM payment_allocations pa JOIN payments p ON p.id=pa.payment_id AND p.status='Confirmed' WHERE pa.bill_item_id=i.id)),0) allocated FROM student_bill_items i WHERE i.bill_id=?",[item.bill_id]);
  const total=Number(totals.total), paid=Number(totals.allocated), status=paid>=total?'Paid':paid>0?'PartiallyPaid':'Issued';
  await connection.query('UPDATE student_bills SET status=? WHERE id=?',[status,item.bill_id]);
  await audit(connection,req.user.id,type.toUpperCase()+'_APPLIED','bill_adjustment',inserted.insertId,{bill_number:item.bill_number,bill_id:item.bill_id,bill_item_id:itemId,description:item.description,amount,original_line_amount:original,adjusted_line_amount:adjusted,reason});
  await connection.commit();
  return res.status(201).json({success:true,adjustment_id:inserted.insertId,adjustment_type:type,amount,adjusted_line_amount:adjusted,bill_total:total,bill_status:status,message:type+' applied successfully. The adjustment and reason have been recorded.'});
 } catch(error){await connection.rollback();console.error('Finance bill adjustment:',error);return res.status(500).json({success:false,message:'Unable to apply bill adjustment.'});}
 finally{connection.release();}
};
