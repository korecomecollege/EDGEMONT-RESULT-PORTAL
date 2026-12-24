const db = require('../config/db');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');

const departments = ['Science', 'Arts', 'Commercial'];
const classes = ['JSS1', 'JSS2', 'JSS3', 'SS1', 'SS2', 'SS3'];

function validId(v) { return Number.isInteger(Number(v)) && Number(v) > 0; }
function randomPin() { return String(crypto.randomInt(100000, 1000000)); }
function classLevelIsJunior(classLevel) { return classLevel.startsWith('JSS'); }
function scopeKey(classLevel, department) {
  return classLevel.startsWith('JSS') ? 'ALL' : department;
}
function validPlacement(classLevel, department) {
  return classes.includes(classLevel) &&
    (classLevel.startsWith('JSS') ? !department : departments.includes(department));
}

async function issueStudentPin(connection, student) {
  const pin = randomPin();
  const hash = await bcrypt.hash(pin, 12);
  const username = student.admission_no;
  const [existingByStudent] = await connection.query(
    'SELECT id, username FROM users WHERE student_id=? AND role="Student" FOR UPDATE',
    [student.id]
  );
  const [existingByUsername] = await connection.query(
    'SELECT id, student_id FROM users WHERE username=? FOR UPDATE',
    [username]
  );
  if (existingByUsername.length && Number(existingByUsername[0].student_id) !== Number(student.id)) {
    throw new Error('The admission number is already used by another login account.');
  }
  if (existingByStudent.length) {
    await connection.query(
      'UPDATE users SET username=?, password_hash=?, status="Active" WHERE id=?',
      [username, hash, existingByStudent[0].id]
    );
  } else {
    await connection.query(
      'INSERT INTO users(username,password_hash,role,student_id,status) VALUES(?,?,"Student",?,"Active")',
      [username, hash, student.id]
    );
  }
  await connection.query(
    'INSERT INTO result_pins(student_id,pin_hash,is_active) VALUES(?,?,1) ON DUPLICATE KEY UPDATE pin_hash=VALUES(pin_hash),is_active=1',
    [student.id, hash]
  );
  return pin;
}

exports.dashboard = async (q, s) => {
  try {
    const [[a]] = await db.query('SELECT COUNT(*) n FROM students WHERE status="Active"');
    const [[b]] = await db.query('SELECT COUNT(*) n FROM staff WHERE status="Active"');
    const [[c]] = await db.query('SELECT COUNT(*) n FROM subjects WHERE is_active=1');
    const [[d]] = await db.query('SELECT COUNT(*) n FROM results WHERE status="Submitted"');
    const [[p]] = await db.query('SELECT COUNT(*) n FROM results WHERE status="Approved"');
    s.json({ success: true, stats: { students: a.n, teachers: b.n, subjects: c.n, pending: d.n, approved: p.n } });
  } catch (e) { console.error(e); s.status(500).json({ success: false, message: 'Unable to load dashboard' }); }
};

exports.lookups = async (q, s) => {
  try {
    const [sessions] = await db.query(
      'SELECT id,session_name,start_date,end_date,is_active FROM academic_sessions ORDER BY start_date DESC'
    );
    const [subjects] = await db.query(
      `SELECT s.id,s.subject_name,s.is_active,ds.department,ds.is_compulsory
       FROM subjects s LEFT JOIN department_subjects ds ON ds.subject_id=s.id
       ORDER BY s.subject_name,ds.department`
    );
    s.json({ success: true, sessions, subjects });
  } catch (e) { console.error(e); s.status(500).json({ success: false, message: 'Unable to load academic lists' }); }
};

exports.students = async (q, s) => {
  try {
    const { session_id = '', class_level = '', department = '', search = '' } = q.query;
    const params = [session_id || null, class_level || null, department || null, `%${search.trim()}%`];
    const [students] = await db.query(
      `SELECT st.id,st.admission_no,st.surname,st.first_name,st.other_names,st.gender,st.status,
              e.id enrollment_id,e.session_id,e.class_level,e.department,ac.session_name,
              CASE WHEN rp.id IS NULL THEN 0 ELSE 1 END has_pin
       FROM students st
       LEFT JOIN student_enrollments e ON e.student_id=st.id
         AND (e.session_id=COALESCE(?,(SELECT id FROM academic_sessions WHERE is_active=1 LIMIT 1))
              OR (? IS NULL AND e.session_id=(SELECT id FROM academic_sessions ORDER BY start_date DESC LIMIT 1)))
       LEFT JOIN academic_sessions ac ON ac.id=e.session_id
       LEFT JOIN result_pins rp ON rp.student_id=st.id AND rp.is_active=1
       WHERE (? IS NULL OR e.class_level=?)
         AND (? IS NULL OR e.department=?)
         AND (?='' OR CONCAT_WS(' ',st.admission_no,st.surname,st.first_name,st.other_names) LIKE ?)
       ORDER BY st.surname,st.first_name`,
      [session_id || null, session_id || null, class_level || null, class_level || null,
       department || null, department || null, search.trim(), `%${search.trim()}%`]
    );
    s.json({ success: true, students });
  } catch (e) { console.error(e); s.status(500).json({ success: false, message: 'Unable to load students' }); }
};

exports.student = async (q, s) => {
  try {
    const [[student]] = await db.query(
      `SELECT st.id,st.admission_no,st.surname,st.first_name,st.other_names,st.gender,st.status,
              e.id enrollment_id,e.session_id,e.class_level,e.department,ac.session_name,
              (SELECT COUNT(*) FROM results r WHERE r.enrollment_id=e.id) result_count
       FROM students st LEFT JOIN student_enrollments e ON e.student_id=st.id
       LEFT JOIN academic_sessions ac ON ac.id=e.session_id
       WHERE st.id=? AND (? IS NULL OR e.id=?) ORDER BY e.enrolled_at DESC LIMIT 1`,
      [q.params.id, q.query.enrollment_id || null, q.query.enrollment_id || null]
    );
    if (!student) return s.status(404).json({ success: false, message: 'Student not found' });
    const [subjects] = student.enrollment_id
      ? await db.query('SELECT subject_id FROM student_subjects WHERE enrollment_id=? ORDER BY subject_id', [student.enrollment_id])
      : [[]];
    s.json({ success: true, student: { ...student, subject_ids: subjects.map(x => x.subject_id) } });
  } catch (e) { console.error(e); s.status(500).json({ success: false, message: 'Unable to load student record' }); }
};

exports.addStudent = async (q, s) => {
  const { surname, first_name, other_names = '', gender, class_level, department = '', session_id, subject_ids = [] } = q.body || {};
  if (!surname?.trim() || !first_name?.trim() || !['Male','Female'].includes(gender) ||
      !validPlacement(class_level, department) || !validId(session_id) ||
      !Array.isArray(subject_ids) || !subject_ids.every(validId)) {
    return s.status(400).json({ success:false, message:'Complete all required student details. JSS classes do not use departments; SS classes require a department.' });
  }
  const normalizedDepartment = class_level.startsWith('JSS') ? null : department;
  const key = scopeKey(class_level, normalizedDepartment);
  const ids = [...new Set(subject_ids.map(Number))];
  const c = await db.getConnection();
  try {
    await c.beginTransaction();
    const [[session]] = await c.query('SELECT id FROM academic_sessions WHERE id=? AND is_active=1', [session_id]);
    if (!session) throw new Error('Choose an active academic session.');
    const [allocated] = await c.query(
      `SELECT cs.subject_id,cs.is_compulsory FROM class_subjects cs
       JOIN subjects sub ON sub.id=cs.subject_id AND sub.is_active=1
       WHERE cs.session_id=? AND cs.class_level=? AND cs.scope_key=?`,
      [session_id,class_level,key]
    );
    if (!allocated.length) throw new Error('No subjects have been allocated to this class and session. Configure class subjects first.');
    const allowedIds = new Set(allocated.map(x=>Number(x.subject_id)));
    if (ids.some(id=>!allowedIds.has(id))) throw new Error('One or more selected subjects are not allocated to this class.');
    if (allocated.some(x=>Number(x.is_compulsory)===1&&!ids.includes(Number(x.subject_id)))) throw new Error('Select every compulsory subject allocated to this class.');
    const [insert] = await c.query(
      'INSERT INTO students(admission_no,surname,first_name,other_names,gender) VALUES("PENDING",?,?,?,?)',
      [surname.trim(),first_name.trim(),other_names.trim(),gender]
    );
    const admissionNo = `EDGEMONT${String(insert.insertId).padStart(5,'0')}`;
    await c.query('UPDATE students SET admission_no=? WHERE id=?',[admissionNo,insert.insertId]);
    const [enrollment] = await c.query(
      'INSERT INTO student_enrollments(student_id,session_id,class_level,department,is_current) VALUES(?,?,?,?,1)',
      [insert.insertId,session_id,class_level,normalizedDepartment]
    );
    for (const id of ids) await c.query('INSERT INTO student_subjects(enrollment_id,subject_id) VALUES(?,?)',[enrollment.insertId,id]);
    const pin = await issueStudentPin(c,{id:insert.insertId,admission_no:admissionNo});
    await c.commit();
    s.status(201).json({success:true,admission_no:admissionNo,pin,message:'Student registered. Give the admission number and PIN to the student privately.'});
  } catch(e) {
    await c.rollback();
    s.status(400).json({success:false,message:e.message||'Student registration failed'});
  } finally { c.release(); }
};

exports.updateStudent = async (q, s) => {
  const { surname,first_name,other_names='',gender,class_level,department='',subject_ids=[],enrollment_id } = q.body || {};
  if (!surname?.trim() || !first_name?.trim() || !['Male','Female'].includes(gender) ||
      !validPlacement(class_level,department) || !Array.isArray(subject_ids) || !subject_ids.every(validId)) {
    return s.status(400).json({success:false,message:'Invalid student details. JSS classes do not use departments; SS classes require a department.'});
  }
  const normalizedDepartment = class_level.startsWith('JSS') ? null : department;
  const key = scopeKey(class_level,normalizedDepartment);
  const ids=[...new Set(subject_ids.map(Number))];
  const c=await db.getConnection();
  try {
    await c.beginTransaction();
    const [[student]]=await c.query('SELECT id FROM students WHERE id=? FOR UPDATE',[q.params.id]);
    if(!student)throw new Error('Student not found.');
    const [[enrollment]]=await c.query(
      'SELECT * FROM student_enrollments WHERE student_id=? AND (? IS NULL OR id=?) ORDER BY enrolled_at DESC LIMIT 1 FOR UPDATE',
      [q.params.id,enrollment_id||null,enrollment_id||null]
    );
    if(!enrollment)throw new Error('Student has no academic enrollment.');
    const [allocated]=await c.query(
      `SELECT cs.subject_id,cs.is_compulsory FROM class_subjects cs
       JOIN subjects sub ON sub.id=cs.subject_id AND sub.is_active=1
       WHERE cs.session_id=? AND cs.class_level=? AND cs.scope_key=?`,
      [enrollment.session_id,class_level,key]
    );
    if(!allocated.length)throw new Error('No subjects have been allocated to this class and session.');
    const allowedIds=new Set(allocated.map(x=>Number(x.subject_id)));
    if(ids.some(id=>!allowedIds.has(id)))throw new Error('One or more selected subjects are not allocated to this class.');
    if(allocated.some(x=>Number(x.is_compulsory)===1&&!ids.includes(Number(x.subject_id))))throw new Error('Select every compulsory subject allocated to this class.');
    const [existingResults]=await c.query('SELECT COUNT(*) n FROM results WHERE enrollment_id=?',[enrollment.id]);
    const [oldSubjects]=await c.query('SELECT subject_id FROM student_subjects WHERE enrollment_id=?',[enrollment.id]);
    const oldIds=oldSubjects.map(x=>Number(x.subject_id)).sort((a,b)=>a-b);
    const newIds=[...ids].sort((a,b)=>a-b);
    const placementChanged=enrollment.class_level!==class_level || enrollment.department!==normalizedDepartment;
    const subjectsChanged=oldIds.join(',')!==newIds.join(',');
    const hasResults=Number(existingResults[0].n)>0;
    if(hasResults&&(placementChanged||subjectsChanged)&&q.body.clear_results!==true)
      throw new Error('This enrollment has recorded results. Confirm permanent deletion of its results before changing class, department or subjects.');
    if(hasResults&&(placementChanged||subjectsChanged))await c.query('DELETE FROM results WHERE enrollment_id=?',[enrollment.id]);
    await c.query('UPDATE students SET surname=?,first_name=?,other_names=?,gender=? WHERE id=?',
      [surname.trim(),first_name.trim(),other_names.trim(),gender,q.params.id]);
    await c.query('UPDATE student_enrollments SET class_level=?,department=? WHERE id=?',
      [class_level,normalizedDepartment,enrollment.id]);
    if(placementChanged) await c.query('DELETE FROM class_teacher_comments WHERE enrollment_id=?',[enrollment.id]);
    if(subjectsChanged){
      await c.query('DELETE FROM student_subjects WHERE enrollment_id=?',[enrollment.id]);
      for(const id of ids)await c.query('INSERT INTO student_subjects(enrollment_id,subject_id) VALUES(?,?)',[enrollment.id,id]);
    }
    await c.commit();
    s.json({success:true,message:'Student record updated.'});
  } catch(e) {
    await c.rollback();
    s.status(400).json({success:false,message:e.message||'Student update failed'});
  } finally { c.release(); }
};

exports.deleteStudent = async (q, s) => {
  const id = Number(q.params.id);
  if (!Number.isInteger(id) || id < 1) {
    return s.status(400).json({ success: false, message: 'Invalid student record.' });
  }
  const c = await db.getConnection();
  try {
    await c.beginTransaction();
    const [[student]] = await c.query(
      'SELECT id,admission_no FROM students WHERE id=? FOR UPDATE', [id]
    );
    if (!student) throw new Error('Student not found.');
    const [accounts] = await c.query(
      'SELECT id FROM users WHERE student_id=? AND role="Student" FOR UPDATE', [id]
    );
    const accountIds = accounts.map(x => Number(x.id));
    if (accountIds.length) {
      await c.query('UPDATE audit_logs SET user_id=NULL WHERE user_id IN (?)', [accountIds]);
      await c.query('UPDATE results SET entered_by=NULL WHERE entered_by IN (?)', [accountIds]);
      await c.query('UPDATE results SET approved_by=NULL WHERE approved_by IN (?)', [accountIds]);
    }
    await c.query(
      "DELETE FROM audit_logs WHERE entity_type='Student' AND entity_id=?",
      [String(id)]
    );
    const [enrollments] = await c.query(
      'SELECT id FROM student_enrollments WHERE student_id=? FOR UPDATE', [id]
    );
    const enrollmentIds = enrollments.map(x => Number(x.id));
    if (enrollmentIds.length) {
      // Class-teacher comments are installed by an optional migration.
      // Check for the table before deleting dependent rows.
      const [[commentTable]] = await c.query(
        "SELECT COUNT(*) AS n FROM information_schema.tables WHERE table_schema=DATABASE() AND table_name='class_teacher_comments'"
      );
      if (Number(commentTable.n) > 0) {
        await c.query('DELETE FROM class_teacher_comments WHERE enrollment_id IN (?)', [enrollmentIds]);
      }
      await c.query('DELETE FROM results WHERE enrollment_id IN (?)', [enrollmentIds]);
      await c.query('DELETE FROM student_subjects WHERE enrollment_id IN (?)', [enrollmentIds]);
      await c.query('DELETE FROM student_enrollments WHERE id IN (?)', [enrollmentIds]);
    }
    await c.query('DELETE FROM result_pins WHERE student_id=?', [id]);
    await c.query('DELETE FROM users WHERE student_id=? AND role="Student"', [id]);
    await c.query('DELETE FROM students WHERE id=?', [id]);
    await c.commit();
    s.json({ success: true, message: 'Student and all associated enrollment, result and login records were permanently deleted.' });
  } catch (e) {
    await c.rollback();
    console.error('Permanent student deletion failed:', e);
    s.status(400).json({ success: false, message: e.message || 'Unable to permanently delete student.' });
  } finally {
    c.release();
  }
};

exports.issueStudentPin = async (q, s) => {
  const c = await db.getConnection();
  try {
    await c.beginTransaction();
    const [[student]] = await c.query(
      'SELECT id,admission_no FROM students WHERE id=? AND status="Active" FOR UPDATE', [q.params.id]
    );
    if (!student) throw new Error('Active student not found.');
    const pin = await issueStudentPin(c, student);
    await c.commit();
    s.json({ success: true, admission_no: student.admission_no, pin, message: 'New student PIN generated. The previous PIN is no longer valid.' });
  } catch (e) {
    await c.rollback();
    s.status(400).json({ success: false, message: e.message || 'Unable to issue PIN' });
  } finally { c.release(); }
};

exports.addTeacher = async (q, s) => {

  const { staff_no, surname, first_name, username, password } = q.body || {};
  if (!staff_no?.trim() || !surname?.trim() || !first_name?.trim() || !username?.trim() || !password || password.length < 10)
    return s.status(400).json({ success: false, message: 'Complete fields; password must be at least 10 characters.' });
  const c = await db.getConnection();
  try {
    await c.beginTransaction();
    const [i] = await c.query('INSERT INTO staff(staff_no,surname,first_name) VALUES(?,?,?)',
      [staff_no.trim(),surname.trim(),first_name.trim()]);
    const hash = await bcrypt.hash(password, 12);
    await c.query('INSERT INTO users(username,password_hash,role,staff_id) VALUES(?,?,"Teacher",?)',
      [username.trim(),hash,i.insertId]);
    await c.commit();
    s.status(201).json({ success: true, message: 'Teacher account created.' });
  } catch (e) {
    await c.rollback();
    s.status(400).json({ success: false, message: 'Staff number or username already exists.' });
  } finally { c.release(); }
};

exports.teachers = async (q, s) => {
  try {
    const [teachers] = await db.query(
      `SELECT st.id,st.staff_no,st.surname,st.first_name,st.status,u.username
       FROM staff st LEFT JOIN users u ON u.staff_id=st.id ORDER BY st.surname,st.first_name`
    );
    s.json({ success: true, teachers });
  } catch (e) { console.error(e); s.status(500).json({ success: false, message: 'Unable to load teachers' }); }
};
exports.updateTeacher = async (q, s) => {
  const { staff_no, surname, first_name, username, status } = q.body || {};
  const id = Number(q.params.id);

  if (!Number.isInteger(id) || id < 1 ||
      !staff_no?.trim() || !surname?.trim() ||
      !first_name?.trim() || !username?.trim() ||
      !['Active', 'Inactive'].includes(status)) {
    return s.status(400).json({
      success: false,
      message: 'Please complete all teacher details.'
    });
  }

  const c = await db.getConnection();

  try {
    await c.beginTransaction();

    const [[teacher]] = await c.query(
      'SELECT id FROM staff WHERE id=? FOR UPDATE', [id]
    );

    if (!teacher) throw new Error('Teacher not found.');

    await c.query(
      'UPDATE staff SET staff_no=?, surname=?, first_name=?, status=? WHERE id=?',
      [staff_no.trim(), surname.trim(), first_name.trim(), status, id]
    );

    const [account] = await c.query(
      'UPDATE users SET username=? WHERE staff_id=? AND role="Teacher"',
      [username.trim(), id]
    );

    if (!account.affectedRows) throw new Error('Teacher account not found.');

    await c.commit();
    s.json({ success: true, message: 'Teacher profile updated.' });

  } catch (e) {
    await c.rollback();
    s.status(400).json({
      success: false,
      message: e.code === 'ER_DUP_ENTRY'
        ? 'Staff number or username already exists.'
        : e.message
    });
  } finally {
    c.release();
  }
};
exports.resetTeacherPassword = async (q, s) => {
  const id = Number(q.params.id);
  const { password } = q.body || {};

  if (!Number.isInteger(id) || id < 1) {
    return s.status(400).json({
      success: false,
      message: 'Invalid teacher account.'
    });
  }

  if (typeof password !== 'string' || password.length < 10) {
    return s.status(400).json({
      success: false,
      message: 'Password must be at least 10 characters.'
    });
  }

  try {
    const [[account]] = await db.query(
      'SELECT id FROM users WHERE staff_id=? AND role="Teacher"',
      [id]
    );

    if (!account) {
      return s.status(404).json({
        success: false,
        message: 'Teacher login account not found.'
      });
    }

    const hash = await bcrypt.hash(password, 12);

    await db.query(
      'UPDATE users SET password_hash=? WHERE id=?',
      [hash, account.id]
    );

    s.json({
      success: true,
      message: 'Teacher password reset successfully.'
    });

  } catch (e) {
    console.error('Teacher password reset failed:', e);
    s.status(500).json({
      success: false,
      message: 'Unable to reset teacher password.'
    });
  }
};
exports.addSession = async (q, s) => {
  const { session_name, start_date, end_date } = q.body || {};
  if (!/^\d{4}\/\d{4}$/.test(session_name || '') || !start_date || !end_date || end_date <= start_date)
    return s.status(400).json({ success: false, message: 'Use YYYY/YYYY and ensure the end date is after the start date.' });
  try {
    await db.query('INSERT INTO academic_sessions(session_name,start_date,end_date) VALUES(?,?,?)',
      [session_name,start_date,end_date]);
    s.status(201).json({ success: true, message: 'Academic session created. Activate it before registering students.' });
  } catch (e) { s.status(400).json({ success: false, message: 'Session already exists or dates are invalid.' }); }
};

exports.activate = async (q, s) => {
  const c = await db.getConnection();
  try {
    await c.beginTransaction();
    const [r] = await c.query('UPDATE academic_sessions SET is_active=0');
    const [result] = await c.query('UPDATE academic_sessions SET is_active=1 WHERE id=?', [q.params.id]);
    if (!result.affectedRows) throw new Error('Session not found.');
    await c.commit();
    s.json({ success: true, message: 'Active academic session changed.' });
  } catch (e) {
    await c.rollback();
    s.status(400).json({ success: false, message: e.message });
  } finally { c.release(); }
};

async function validateAssignment(data) {
  const {staff_id,subject_id,class_level,department='',session_id}=data;
  if(![staff_id,subject_id,session_id].every(validId)||!validPlacement(class_level,department))
    throw new Error('Select a valid teacher, subject, class, department (for SS only) and session.');
  const normalizedDepartment=classLevelIsJunior(class_level)?null:department;
  const key=scopeKey(class_level,normalizedDepartment);
  const [[staff]]=await db.query('SELECT id FROM staff WHERE id=? AND status="Active"',[staff_id]);
  const [[subject]]=await db.query(
    `SELECT sub.id FROM class_subjects cs JOIN subjects sub ON sub.id=cs.subject_id
     WHERE cs.session_id=? AND cs.class_level=? AND cs.scope_key=? AND cs.subject_id=? AND sub.is_active=1`,
    [session_id,class_level,key,subject_id]
  );
  const [[session]]=await db.query('SELECT id FROM academic_sessions WHERE id=?',[session_id]);
  if(!staff||!subject||!session)throw new Error('Teacher, class subject allocation or academic session is invalid.');
  return {department:normalizedDepartment,scope_key:key};
}

exports.assignments = async (q, s) => {
  try {
    const [assignments] = await db.query(
      `SELECT ta.id,ta.staff_id,ta.subject_id,ta.class_level,ta.department,ta.session_id,
              st.staff_no,st.surname,st.first_name,sub.subject_name,ac.session_name
       FROM teaching_assignments ta
       JOIN staff st ON st.id=ta.staff_id
       JOIN subjects sub ON sub.id=ta.subject_id
       JOIN academic_sessions ac ON ac.id=ta.session_id
       ORDER BY ac.start_date DESC,ta.class_level,ta.department,sub.subject_name,st.surname`
    );
    s.json({ success: true, assignments });
  } catch (e) { console.error(e); s.status(500).json({ success: false, message: 'Unable to load teacher assignments' }); }
};

exports.assignment = async (q,s) => {
  try {
    const placement=await validateAssignment(q.body||{});
    const {staff_id,subject_id,class_level,session_id}=q.body;
    await db.query(
      'INSERT INTO teaching_assignments(staff_id,subject_id,class_level,department,scope_key,session_id) VALUES(?,?,?,?,?,?)',
      [staff_id,subject_id,class_level,placement.department,placement.scope_key,session_id]
    );
    s.status(201).json({success:true,message:'Teacher assignment saved.'});
  } catch(e) {
    s.status(400).json({success:false,message:e.code==='ER_DUP_ENTRY'?'This teacher already has this exact assignment.':e.message});
  }
};

exports.updateAssignment = async (q,s) => {
  try {
    const placement=await validateAssignment(q.body||{});
    const {staff_id,subject_id,class_level,session_id}=q.body;
    const [[existing]]=await db.query('SELECT id FROM teaching_assignments WHERE id=?',[q.params.id]);
    if(!existing)return s.status(404).json({success:false,message:'Assignment not found.'});
    await db.query(
      'UPDATE teaching_assignments SET staff_id=?,subject_id=?,class_level=?,department=?,scope_key=?,session_id=? WHERE id=?',
      [staff_id,subject_id,class_level,placement.department,placement.scope_key,session_id,q.params.id]
    );
    s.json({success:true,message:'Teacher assignment updated.'});
  } catch(e) {
    s.status(400).json({success:false,message:e.code==='ER_DUP_ENTRY'?'That assignment already exists.':e.message});
  }
};

exports.deleteAssignment = async (q, s) => {
  try {
    const [r] = await db.query('DELETE FROM teaching_assignments WHERE id=?', [q.params.id]);
    if (!r.affectedRows) return s.status(404).json({ success: false, message: 'Assignment not found.' });
    s.json({ success: true, message: 'Assignment removed. Existing result records were not deleted.' });
  } catch (e) { s.status(400).json({ success: false, message: 'Unable to remove assignment.' }); }
};

exports.subjects = async (q, s) => {
  try {
    const [rows] = await db.query(
      `SELECT s.id,s.subject_name,s.is_active,ds.department,ds.is_compulsory
       FROM subjects s LEFT JOIN department_subjects ds ON ds.subject_id=s.id
       ORDER BY s.subject_name,ds.department`
    );
    const map = new Map();
    for (const row of rows) {
      if (!map.has(row.id)) map.set(row.id, { id: row.id, subject_name: row.subject_name, is_active: !!row.is_active, departments: [] });
      if (row.department) map.get(row.id).departments.push({ department: row.department, is_compulsory: !!row.is_compulsory });
    }
    s.json({ success: true, subjects: [...map.values()] });
  } catch (e) { console.error(e); s.status(500).json({ success: false, message: 'Unable to load subjects' }); }
};

exports.addSubject = async (q, s) => {
  const { subject_name, departments: allocations = [] } = q.body || {};
  if (!subject_name?.trim() || !Array.isArray(allocations) || allocations.some(x => !departments.includes(x.department))) {
    return s.status(400).json({ success: false, message: 'Enter a subject name and provide valid senior department allocations if applicable.' });
  }
  const c = await db.getConnection();
  try {
    await c.beginTransaction();
    const [r] = await c.query('INSERT INTO subjects(subject_name,is_active) VALUES(?,1)', [subject_name.trim()]);
    for (const x of allocations) await c.query(
      'INSERT INTO department_subjects(department,subject_id,is_compulsory) VALUES(?,?,?)',
      [x.department,r.insertId,x.is_compulsory ? 1 : 0]
    );
    await c.commit();
    s.status(201).json({ success: true, message: 'Subject created.' });
  } catch (e) {
    await c.rollback();
    s.status(400).json({ success: false, message: e.code === 'ER_DUP_ENTRY' ? 'That subject already exists.' : 'Unable to create subject.' });
  } finally { c.release(); }
};

exports.updateSubject = async (q, s) => {
  const { subject_name, is_active, departments: allocations = [] } = q.body || {};
  if (!subject_name?.trim() || !Array.isArray(allocations) || allocations.some(x => !departments.includes(x.department)))
    return s.status(400).json({ success: false, message: 'Invalid subject details.' });
  const c = await db.getConnection();
  try {
    await c.beginTransaction();
    const [[subject]] = await c.query('SELECT id FROM subjects WHERE id=? FOR UPDATE', [q.params.id]);
    if (!subject) throw new Error('Subject not found.');
    const [used] = await c.query(
      `SELECT ds.department FROM department_subjects ds
       WHERE ds.subject_id=? AND ds.department NOT IN (?)
       AND (EXISTS(SELECT 1 FROM student_subjects ss WHERE ss.subject_id=ds.subject_id)
         OR EXISTS(SELECT 1 FROM teaching_assignments ta WHERE ta.subject_id=ds.subject_id))`,
      [q.params.id, allocations.length ? allocations.map(x=>x.department) : ['__none__']]
    );
    if (used.length) throw new Error('This subject is already used by students or teacher assignments. Existing department allocations cannot be removed.');
    await c.query('UPDATE subjects SET subject_name=?,is_active=? WHERE id=?',
      [subject_name.trim(), is_active ? 1 : 0, q.params.id]);
    await c.query('DELETE FROM department_subjects WHERE subject_id=?', [q.params.id]);
    for (const x of allocations) await c.query(
      'INSERT INTO department_subjects(department,subject_id,is_compulsory) VALUES(?,?,?)',
      [x.department,q.params.id,x.is_compulsory ? 1 : 0]
    );
    await c.commit();
    s.json({ success: true, message: 'Subject updated.' });
  } catch (e) {
    await c.rollback();
    s.status(400).json({ success: false, message: e.code === 'ER_DUP_ENTRY' ? 'Another subject already has that name.' : e.message });
  } finally { c.release(); }
};

exports.classTeachers=async(q,s)=>{
 const [rows]=await db.query(`SELECT a.id,a.staff_id,a.session_id,a.class_level,a.department,
 st.staff_no,st.surname,st.first_name,ac.session_name FROM class_teacher_assignments a
 JOIN staff st ON st.id=a.staff_id JOIN academic_sessions ac ON ac.id=a.session_id
 ORDER BY ac.start_date DESC,a.class_level,a.scope_key`);
 s.json({success:true,assignments:rows});
};
exports.saveClassTeacher=async(q,s)=>{
 const {staff_id,session_id,class_level,department=''}=q.body||{};
 if(!validId(staff_id)||!validId(session_id)||!validPlacement(class_level,department))
  return s.status(400).json({success:false,message:'Select a valid teacher, session and class. Only SS classes require a department.'});
 const normalizedDepartment=classLevelIsJunior(class_level)?null:department;
 const key=scopeKey(class_level,normalizedDepartment);
 const [[staff]]=await db.query("SELECT id FROM staff WHERE id=? AND status='Active'",[staff_id]);
 const [[session]]=await db.query('SELECT id FROM academic_sessions WHERE id=?',[session_id]);
 if(!staff||!session)return s.status(400).json({success:false,message:'Teacher or session is not active/valid.'});
 try{
  await db.query(`INSERT INTO class_teacher_assignments(staff_id,session_id,class_level,department,scope_key) VALUES(?,?,?,?,?)
   ON DUPLICATE KEY UPDATE staff_id=VALUES(staff_id),department=VALUES(department)`,
   [staff_id,session_id,class_level,normalizedDepartment,key]);
  s.json({success:true,message:'Class teacher assignment saved.'});
 }catch(e){s.status(400).json({success:false,message:'Unable to save class teacher assignment.'});}
};

exports.deleteClassTeacher=async(q,s)=>{
 const [r]=await db.query('DELETE FROM class_teacher_assignments WHERE id=?',[q.params.id]);
 s.json({success:true,message:r.affectedRows?'Class teacher assignment removed.':'Assignment not found.'});
};


// Class-specific subject configuration. Existing result rows are never updated or deleted here.
exports.classSubjects = async (q,s) => {
  const {session_id,class_level,department=''}=q.query||{};
  if(!validId(session_id)||!validPlacement(class_level,department))
    return s.status(400).json({success:false,message:'Select a valid session and class. Only SS classes require a department.'});
  const normalizedDepartment=classLevelIsJunior(class_level)?null:department;
  const key=scopeKey(class_level,normalizedDepartment);
  try{
    const [available]=classLevelIsJunior(class_level)
      ? await db.query('SELECT id,subject_name,is_active,0 AS is_compulsory FROM subjects WHERE is_active=1 ORDER BY subject_name')
      : await db.query(`SELECT sub.id,sub.subject_name,sub.is_active,ds.is_compulsory
          FROM subjects sub JOIN department_subjects ds ON ds.subject_id=sub.id
          WHERE ds.department=? AND sub.is_active=1 ORDER BY sub.subject_name`,[normalizedDepartment]);
    const [configured]=await db.query('SELECT subject_id,is_compulsory FROM class_subjects WHERE session_id=? AND class_level=? AND scope_key=?',[session_id,class_level,key]);
    const [[enrollments]]=await db.query('SELECT COUNT(*) AS total FROM student_enrollments WHERE session_id=? AND class_level=? AND department <=> ? AND is_current=1',[session_id,class_level,normalizedDepartment]);
    s.json({success:true,available,selected:configured.map(x=>Number(x.subject_id)),compulsory_subject_ids:configured.filter(x=>Number(x.is_compulsory)).map(x=>Number(x.subject_id)),enrollment_count:Number(enrollments.total)});
  }catch(e){console.error(e);s.status(500).json({success:false,message:'Unable to load class subjects. Check the Edgemont class-subject migration.'});}
};

exports.saveClassSubjects = async (q,s) => {
  const {session_id,class_level,department='',subject_ids=[],compulsory_subject_ids=[]}=q.body||{};
  if(!validId(session_id)||!validPlacement(class_level,department)||!Array.isArray(subject_ids)||!subject_ids.every(validId)||!Array.isArray(compulsory_subject_ids)||!compulsory_subject_ids.every(validId))
    return s.status(400).json({success:false,message:'Select a valid session, class and subject list.'});
  const normalizedDepartment=classLevelIsJunior(class_level)?null:department;
  const key=scopeKey(class_level,normalizedDepartment);
  const ids=[...new Set(subject_ids.map(Number))], compulsory=new Set(compulsory_subject_ids.map(Number));
  if([...compulsory].some(id=>!ids.includes(id)))return s.status(400).json({success:false,message:'Compulsory subjects must also be selected for this class.'});
  const c=await db.getConnection();
  try{
    await c.beginTransaction();
    const [[session]]=await c.query('SELECT id FROM academic_sessions WHERE id=?',[session_id]);
    if(!session)throw new Error('Academic session not found.');
    const [allowed]=classLevelIsJunior(class_level)
      ? (ids.length?await c.query('SELECT id FROM subjects WHERE is_active=1 AND id IN (?)',[ids]):[[]])
      : (ids.length?await c.query('SELECT sub.id FROM subjects sub JOIN department_subjects ds ON ds.subject_id=sub.id WHERE ds.department=? AND sub.is_active=1 AND sub.id IN (?)',[normalizedDepartment,ids]):[[]]);
    if(allowed.length!==ids.length)throw new Error('One or more selected subjects are inactive or not allocated to this class/department.');
    const [oldRows]=await c.query('SELECT subject_id FROM class_subjects WHERE session_id=? AND class_level=? AND scope_key=? FOR UPDATE',[session_id,class_level,key]);
    const oldIds=oldRows.map(x=>Number(x.subject_id));
    const added=ids.filter(id=>!oldIds.includes(id)),removed=oldIds.filter(id=>!ids.includes(id));
    await c.query('DELETE FROM class_subjects WHERE session_id=? AND class_level=? AND scope_key=?',[session_id,class_level,key]);
    for(const id of ids){
      let isCompulsory=compulsory.has(id)?1:0;
      if(!classLevelIsJunior(class_level)){
        const [[ds]]=await c.query('SELECT is_compulsory FROM department_subjects WHERE department=? AND subject_id=?',[normalizedDepartment,id]);
        isCompulsory=Number(ds?.is_compulsory||0);
      }
      await c.query('INSERT INTO class_subjects(session_id,class_level,department,scope_key,subject_id,is_compulsory) VALUES(?,?,?,?,?,?)',[session_id,class_level,normalizedDepartment,key,id,isCompulsory]);
    }
    if(ids.length)await c.query(`INSERT IGNORE INTO student_subjects(enrollment_id,subject_id)
      SELECT e.id,cs.subject_id FROM student_enrollments e JOIN class_subjects cs
      ON cs.session_id=e.session_id AND cs.class_level=e.class_level AND cs.scope_key=?
      WHERE e.session_id=? AND e.class_level=? AND e.department <=> ? AND e.is_current=1 AND cs.subject_id IN (?)`,
      [key,session_id,class_level,normalizedDepartment,ids]);
    for(const id of removed)await c.query(`DELETE ss FROM student_subjects ss JOIN student_enrollments e ON e.id=ss.enrollment_id
      WHERE e.session_id=? AND e.class_level=? AND e.department <=> ? AND e.is_current=1 AND ss.subject_id=?
      AND NOT EXISTS(SELECT 1 FROM results r WHERE r.enrollment_id=ss.enrollment_id AND r.subject_id=ss.subject_id)`,
      [session_id,class_level,normalizedDepartment,id]);
    await c.commit();
    s.json({success:true,message:`Class subjects saved. ${added.length} added; ${removed.length} removed from active allocation. Existing results and registrations supporting result history were preserved.`,added:added.length,removed:removed.length});
  }catch(e){await c.rollback();console.error(e);s.status(400).json({success:false,message:e.message||'Unable to save class subjects.'});}
  finally{c.release();}
};

exports.addFinanceOfficer = async (q, s) => {
  const username = String(q.body?.username || '').trim();
  const password = String(q.body?.password || '');
  if (!/^[A-Za-z0-9._-]{4,80}$/.test(username) || password.length < 12) {
    return s.status(400).json({ success: false, message: 'Use a 4–80 character username and a password of at least 12 characters.' });
  }
  try {
    const hash = await bcrypt.hash(password, 12);
    await db.query("INSERT INTO users(username,password_hash,role,status) VALUES(?,?,'FinanceOfficer','Active')", [username, hash]);
    s.status(201).json({ success: true, message: 'Finance Officer account created. Share the login credentials securely.' });
  } catch (e) {
    if (e.code === 'ER_DUP_ENTRY') return s.status(409).json({ success: false, message: 'That username is already in use.' });
    console.error(e);
    s.status(500).json({ success: false, message: 'Unable to create Finance Officer account.' });
  }
};
