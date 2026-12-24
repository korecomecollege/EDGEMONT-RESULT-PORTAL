const db = require('../config/db');
const { calculate } = require('../utils/results');
const bcrypt = require('bcryptjs');
const { fromAverage } = require('../utils/principal-comment');

exports.pending = async (q, s) => {
  try {
    const [results] = await db.query(
      `SELECT r.id,r.ca_score,r.exam_score,r.total_score,r.grade,r.status,
              st.surname,st.first_name,st.admission_no,sub.subject_name,t.term_name,
              e.class_level,e.department,ac.session_name
       FROM results r
       JOIN student_enrollments e ON e.id=r.enrollment_id
       JOIN students st ON st.id=e.student_id
       JOIN subjects sub ON sub.id=r.subject_id
       JOIN terms t ON t.id=r.term_id
       JOIN academic_sessions ac ON ac.id=e.session_id
       WHERE r.status IN ('Submitted','Approved')
       ORDER BY FIELD(r.status,'Submitted','Approved'),st.surname,st.first_name`
    );
    s.json({ success: true, results });
  } catch (e) { console.error(e); s.status(500).json({ success: false, message: 'Unable to load results for review' }); }
};

exports.list = async (q, s) => {
  try {
    const status = ['Draft','Submitted','Approved','Published'].includes(q.query.status) ? q.query.status : null;
    const [results] = await db.query(
      `SELECT r.id,r.ca_score,r.exam_score,r.total_score,r.grade,r.status,
              st.surname,st.first_name,st.admission_no,sub.subject_name,t.term_name,
              e.class_level,e.department,ac.session_name
       FROM results r JOIN student_enrollments e ON e.id=r.enrollment_id
       JOIN students st ON st.id=e.student_id JOIN subjects sub ON sub.id=r.subject_id
       JOIN terms t ON t.id=r.term_id JOIN academic_sessions ac ON ac.id=e.session_id
       WHERE (? IS NULL OR r.status=?)
       ORDER BY ac.start_date DESC,e.class_level,e.department,st.surname,sub.subject_name`,
      [status,status]
    );
    s.json({ success: true, results });
  } catch (e) { console.error(e); s.status(500).json({ success: false, message: 'Unable to load results' }); }
};

exports.edit = async (q, s) => {
  const [[row]] = await db.query(
    'SELECT t.term_number,r.status FROM results r JOIN terms t ON t.id=r.term_id WHERE r.id=?',
    [q.params.id]
  );
  if (!row) return s.status(404).json({ success: false, message: 'Result not found.' });
  try {
    const v = calculate(row.term_number, q.body.ca_score, q.body.exam_score);
    const nextStatus = row.status === 'Published' ? 'Approved' : row.status;
    await db.query(
      `UPDATE results SET ca_score=?,exam_score=?,total_score=?,grade=?,status=?,
       published_at=IF(?='Approved',NULL,published_at),admin_edited_at=NOW() WHERE id=?`,
      [v.ca,v.exam,v.total,v.grade,nextStatus,nextStatus,q.params.id]
    );
    s.json({ success: true, message: nextStatus === 'Approved' ? 'Result corrected. It must be published again.' : 'Result corrected.' });
  } catch (e) { s.status(400).json({ success: false, message: e.message }); }
};

exports.approve = async (q, s) => {
  const [r] = await db.query(
    'UPDATE results SET status="Approved",approved_by=?,approved_at=NOW() WHERE id=? AND status="Submitted"',
    [q.user.id,q.params.id]
  );
  if (!r.affectedRows) return s.status(400).json({ success: false, message: 'Only submitted results can be approved.' });
  s.json({ success: true, message: 'Result approved. Publish it to make it visible to students.' });
};

exports.publish = async (q, s) => {
  const [r] = await db.query(
    'UPDATE results SET status="Published",published_at=NOW() WHERE id=? AND status="Approved"',
    [q.params.id]
  );
  if (!r.affectedRows) return s.status(400).json({ success: false, message: 'Only approved results can be published.' });
  s.json({ success: true, message: 'Result published and now visible in the student portal.' });
};

exports.broadsheet = async (q, s) => {
  const { session_id,term_id,class_level,department } = q.query;
  if (!session_id || !term_id || !class_level || !department)
    return s.status(400).json({ success: false, message: 'Select all broadsheet filters.' });

  // Arm A is Science. Arm B combines Arts and Commercial into one broadsheet.
  let departmentFilter;
  if (department === 'Science') departmentFilter = "e.department='Science'";
  else if (department === 'Arm B') departmentFilter = "e.department IN ('Arts','Commercial')";
  else return s.status(400).json({ success:false,message:'Select Science (Arm A) or Arts + Commercial (Arm B).' });

  try {
    const [rows] = await db.query(
      `SELECT st.id,st.surname,st.first_name,st.other_names,e.department,
              sub.subject_name,r.total_score
       FROM student_enrollments e
       JOIN students st ON st.id=e.student_id
       JOIN student_subjects ss ON ss.enrollment_id=e.id
       JOIN subjects sub ON sub.id=ss.subject_id
       LEFT JOIN results r ON r.enrollment_id=e.id AND r.subject_id=sub.id AND r.term_id=?
         AND r.status='Published'
       WHERE e.session_id=? AND e.class_level=? AND ${departmentFilter} AND e.is_current=1
       ORDER BY st.surname,st.first_name,st.other_names`,
      [term_id,session_id,class_level]
    );

    const map = new Map();
    for (const x of rows) {
      if (!map.has(x.id)) map.set(x.id, {
        surname:x.surname,
        first_name:x.first_name,
        other_names:x.other_names,
        department:x.department,
        name:[x.surname,x.first_name,x.other_names].filter(Boolean).join(' '),
        subjects:{}
      });
      map.get(x.id).subjects[x.subject_name] = x.total_score === null ? '' : Number(x.total_score);
    }

    const subjects = [...new Set(rows.map(x=>x.subject_name))].sort((a,b)=>a.localeCompare(b));
    const students = [...map.values()].map(x => {
      const scores = Object.values(x.subjects).filter(n=>n!=='');
      const total = scores.reduce((a,b)=>a+b,0);
      return { ...x,total:+total.toFixed(2),average:scores.length?+(total/scores.length).toFixed(2):0 };
    });

    // Keep the academic position value, but never use it to order the broadsheet.
    const ranked = [...students].sort((a,b)=>
      b.average-a.average ||
      a.surname.localeCompare(b.surname) ||
      a.first_name.localeCompare(b.first_name)
    );
    let previous=null,rank=0;
    ranked.forEach((x,i)=>{
      if(previous===null||x.average!==previous) rank=i+1;
      x.position=rank;
      previous=x.average;
    });

    students.sort((a,b)=>
      a.surname.localeCompare(b.surname) ||
      a.first_name.localeCompare(b.first_name) ||
      (a.other_names||'').localeCompare(b.other_names||'')
    );
    return s.json({ success:true,subjects,students });
  } catch (e) {
    console.error('Broadsheet generation failed:',e);
    return s.status(500).json({success:false,message:'Unable to generate the class broadsheet.'});
  }
};

exports.pin = async (q, s) => {
  const { student_id,pin } = q.body || {};
  if (!student_id || !pin || String(pin).length < 6)
    return s.status(400).json({ success:false,message:'Student ID and a PIN of at least 6 characters are required.' });
  const hash = await bcrypt.hash(String(pin),12);
  await db.query(
    'INSERT INTO result_pins(student_id,pin_hash) VALUES(?,?) ON DUPLICATE KEY UPDATE pin_hash=VALUES(pin_hash),is_active=1',
    [student_id,hash]
  );
  s.json({ success:true });
};


exports.check = async (q, s) => {
  try {
    const { admission_no, pin, session_id, term_id } = q.body || {};

    const [[student]] = await db.query(
      `SELECT st.id, st.surname, st.first_name, st.other_names,
              st.admission_no, st.gender,
              e.id AS enrollment_id,
              e.class_level, e.department, e.arm,
              ac.session_name, t.term_name
       FROM students st
       JOIN student_enrollments e ON e.student_id = st.id
       JOIN academic_sessions ac ON ac.id = e.session_id
       JOIN terms t ON t.id = ?
       WHERE st.admission_no = ?
         AND st.status = 'Active'
         AND e.session_id = ?
       LIMIT 1`,
      [term_id, admission_no || '', session_id]
    );

    if (!student) {
      return s.status(401).json({
        success: false,
        message: 'Invalid admission number or PIN.'
      });
    }

    const [[p]] = await db.query(
      `SELECT pin_hash FROM result_pins
       WHERE student_id = ? AND is_active = 1`,
      [student.id]
    );

    if (!p || !(await bcrypt.compare(String(pin || ''), p.pin_hash))) {
      return s.status(401).json({
        success: false,
        message: 'Invalid admission number or PIN.'
      });
    }

    const [[classTeacherComment]] = await db.query(
      'SELECT comment_text FROM class_teacher_comments WHERE enrollment_id=? AND term_id=?',
      [student.enrollment_id,term_id]
    );

    // Count the student's registered active subjects.
    const [[subjectCount]] = await db.query(
      `SELECT COUNT(DISTINCT ss.subject_id) AS registered_subject_count
       FROM student_subjects ss
       JOIN subjects sub ON sub.id = ss.subject_id
       WHERE ss.enrollment_id = ?
         AND sub.is_active = 1`,
      [student.enrollment_id]
    );

    // Retrieve only published results for those registered subjects.
    const [results] = await db.query(
      `SELECT sub.subject_name, r.ca_score, r.exam_score,
              r.total_score, r.grade
       FROM results r
       JOIN student_subjects ss
         ON ss.enrollment_id = r.enrollment_id
        AND ss.subject_id = r.subject_id
       JOIN subjects sub ON sub.id = r.subject_id
       WHERE r.enrollment_id = ?
         AND r.term_id = ?
         AND r.status = 'Published'
         AND sub.is_active = 1
       ORDER BY sub.subject_name`,
      [student.enrollment_id, term_id]
    );

    const registeredCount = Number(subjectCount.registered_subject_count);
    const total = results.reduce((sum, row) => sum + Number(row.total_score), 0);
    const average = registeredCount > 0 && results.length === registeredCount ? +(total / registeredCount).toFixed(2) : null;
    const overall = average === null ? { grade:null, comment:null } : fromAverage(average);
    return s.json({ success:true, student, results, registered_subject_count:registeredCount,
      overall_total:average === null ? null : +total.toFixed(2), overall_average:average,
      overall_grade:overall.grade, principal_comment:overall.comment, class_teacher_comment:classTeacherComment?.comment_text || null });

  } catch (e) {
    console.error(e);
    return s.status(500).json({
      success: false,
      message: 'Unable to check result.'
    });
  }
};

exports.studentResults = async (q, s) => {
  if (!q.user.student_id) return s.status(403).json({ success:false,message:'Student account is not linked to a student record.' });
  try {
    const [sessions] = await db.query(
      `SELECT DISTINCT ac.id,ac.session_name,ac.start_date
       FROM student_enrollments e JOIN academic_sessions ac ON ac.id=e.session_id
       WHERE e.student_id=? ORDER BY ac.start_date DESC`,
      [q.user.student_id]
    );
    const sessionId = q.query.session_id || (sessions[0] && sessions[0].id);
    const termId = q.query.term_id || 1;
    if (!sessionId) return s.status(404).json({ success:false,message:'No academic enrollment is linked to this student account.' });
    const [[student]] = await db.query(
      `SELECT st.admission_no,st.surname,st.first_name,st.other_names,
              e.class_level,e.department,e.arm,ac.session_name
       FROM students st JOIN student_enrollments e ON e.student_id=st.id
       JOIN academic_sessions ac ON ac.id=e.session_id
       WHERE st.id=? AND e.session_id=? LIMIT 1`,
      [q.user.student_id,sessionId]
    );
    if (!student) return s.status(404).json({ success:false,message:'Student enrollment not found for the selected session.' });
    const [[enrollment]] = await db.query(
      'SELECT id FROM student_enrollments WHERE student_id=? AND session_id=?',
      [q.user.student_id,sessionId]
    );
    const [subjects] = enrollment ? await db.query(
      `SELECT sub.subject_name FROM student_subjects ss JOIN subjects sub ON sub.id=ss.subject_id
       WHERE ss.enrollment_id=? AND sub.is_active=1 ORDER BY sub.subject_name`,
      [enrollment.id]
    ) : [[]];
    const [[classTeacherComment]] = await db.query(
      'SELECT comment_text FROM class_teacher_comments WHERE enrollment_id=? AND term_id=?',
      [enrollment.id,termId]
    );
    const [results] = await db.query(
      `SELECT sub.subject_name,r.ca_score,r.exam_score,r.total_score,r.grade,r.published_at
       FROM results r JOIN student_enrollments e ON e.id=r.enrollment_id
       JOIN subjects sub ON sub.id=r.subject_id
       WHERE e.student_id=? AND e.session_id=? AND r.term_id=? AND r.status='Published'
       ORDER BY sub.subject_name`,
      [q.user.student_id,sessionId,termId]
    );
    const total = results.reduce((sum, row) => sum + Number(row.total_score), 0);
    const average = results.length === subjects.length && subjects.length > 0 ? +(total / subjects.length).toFixed(2) : null;
    const overall = average === null ? { grade:null, comment:null } : fromAverage(average);
    s.json({ success:true,student,sessions,session_id:Number(sessionId),term_id:Number(termId),subjects,results,
      overall_total: average === null ? null : +total.toFixed(2), overall_average:average,
      overall_grade:overall.grade, principal_comment:overall.comment,
      class_teacher_comment:classTeacherComment?.comment_text || null });
  } catch (e) { console.error(e); s.status(500).json({ success:false,message:'Unable to load published results.' }); }
};


async function getPublicationReadiness(executor, sessionId, termId) {
  // Publication is intentionally incremental: publish whatever teachers have
  // submitted so far. Missing or Draft results elsewhere in the school must
  // not block already-submitted results.
  const [rows] = await executor.query(
    `SELECT r.id AS result_id, r.status, st.surname, st.first_name,
            st.admission_no, sub.subject_name
     FROM results r
     JOIN student_enrollments e ON e.id=r.enrollment_id
     JOIN students st ON st.id=e.student_id AND st.status='Active'
     JOIN student_subjects ss ON ss.enrollment_id=e.id AND ss.subject_id=r.subject_id
     JOIN subjects sub ON sub.id=r.subject_id AND sub.is_active=1
     WHERE e.session_id=? AND e.is_current=1 AND r.term_id=?
       AND r.status IN ('Submitted','Approved','Published')
     ORDER BY st.surname,st.first_name,sub.subject_name`,
    [sessionId, termId]
  );
  const submitted = rows.filter(x => ['Submitted','Approved'].includes(x.status)).length;
  const alreadyPublished = rows.filter(x => x.status === 'Published').length;
  return {
    ready: submitted > 0,
    eligible: submitted,
    submitted: rows.filter(x => x.status === 'Submitted').length,
    approved: rows.filter(x => x.status === 'Approved').length,
    alreadyPublished,
    totalTracked: rows.length,
    blockers: []
  };
}

exports.readiness = async (q, s) => {
  const sessionId = Number(q.query.session_id), termId = Number(q.query.term_id);
  if (!Number.isInteger(sessionId) || sessionId < 1 || ![1,2,3].includes(termId))
    return s.status(400).json({success:false,message:'Select a valid academic session and term.'});
  try {
    const readiness = await getPublicationReadiness(db, sessionId, termId);
    return s.json({success:true, ...readiness});
  } catch (e) {
    console.error(e);
    return s.status(500).json({success:false,message:'Unable to check publication readiness.'});
  }
};

exports.publishAll = async (q, s) => {
  const sessionId = Number(q.body.session_id), termId = Number(q.body.term_id);
  if (!Number.isInteger(sessionId) || sessionId < 1 || ![1,2,3].includes(termId))
    return s.status(400).json({success:false,message:'Select a valid academic session and term.'});
  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();
    const readiness = await getPublicationReadiness(conn, sessionId, termId);
    if (!readiness.ready) {
      await conn.rollback();
      return s.status(409).json({success:false,message:'There are no submitted or approved results to publish for this session and term.', ...readiness});
    }
    const [updated] = await conn.query(
      `UPDATE results r
       JOIN student_enrollments e ON e.id=r.enrollment_id
       JOIN students st ON st.id=e.student_id AND st.status='Active'
       JOIN student_subjects ss ON ss.enrollment_id=e.id AND ss.subject_id=r.subject_id
       JOIN subjects sub ON sub.id=r.subject_id AND sub.is_active=1
       SET r.status='Published', r.published_at=NOW()
       WHERE e.session_id=? AND e.is_current=1 AND r.term_id=?
         AND r.status IN ('Submitted','Approved')`,
      [sessionId, termId]
    );
    await conn.commit();
    return s.json({success:true,message:`Published ${updated.affectedRows} submitted/approved result(s). Other results can be published later when teachers submit them.`,published:updated.affectedRows});
  } catch (e) {
    await conn.rollback();
    console.error(e);
    return s.status(500).json({success:false,message:'Bulk publication failed. No partial publication was committed.'});
  } finally { conn.release(); }
};


/**
 * Admin-only student result lookup. PIN authentication is intentionally not
 * involved; the route is protected by auth + Admin role in routes/api.js.
 * Only Published scores are returned, matching the public result visibility
 * rule. Every successful view is recorded in audit_logs.
 */
exports.adminStudentResult = async (q, s) => {
  const studentId = Number(q.query.student_id);
  const sessionId = Number(q.query.session_id);
  const termId = Number(q.query.term_id);
  if (!Number.isInteger(studentId) || studentId < 1 ||
      !Number.isInteger(sessionId) || sessionId < 1 ||
      ![1, 2, 3].includes(termId)) {
    return s.status(400).json({ success:false, message:'Select a student, academic session and term.' });
  }
  try {
    const [[student]] = await db.query(
      `SELECT st.id,st.admission_no,st.surname,st.first_name,st.other_names,st.gender,
              e.id enrollment_id,e.class_level,e.department,e.arm,e.session_id,
              ac.session_name,t.term_name
       FROM students st
       JOIN student_enrollments e ON e.student_id=st.id
       JOIN academic_sessions ac ON ac.id=e.session_id
       JOIN terms t ON t.id=?
       WHERE st.id=? AND e.session_id=?
       ORDER BY e.is_current DESC,e.enrolled_at DESC LIMIT 1`,
      [termId,studentId,sessionId]
    );
    if (!student) return s.status(404).json({success:false,message:'No enrollment found for this student in the selected session.'});
    const [[counts]] = await db.query(
      `SELECT COUNT(*) registered_count,
              SUM(CASE WHEN sub.is_active=1 THEN 1 ELSE 0 END) active_registered_count
       FROM student_subjects ss JOIN subjects sub ON sub.id=ss.subject_id
       WHERE ss.enrollment_id=?`,
      [student.enrollment_id]
    );
    const [results] = await db.query(
      `SELECT sub.id subject_id,sub.subject_name,r.ca_score,r.exam_score,r.total_score,r.grade,r.published_at
       FROM student_subjects ss
       JOIN subjects sub ON sub.id=ss.subject_id AND sub.is_active=1
       LEFT JOIN results r ON r.enrollment_id=ss.enrollment_id
          AND r.subject_id=ss.subject_id AND r.term_id=? AND r.status='Published'
       WHERE ss.enrollment_id=?
       ORDER BY sub.subject_name`,
      [termId,student.enrollment_id]
    );
    const published = results.filter(x=>x.total_score!==null);
    const complete = Number(counts.active_registered_count||0)>0 &&
      published.length===Number(counts.active_registered_count||0);
    const total = published.reduce((sum,x)=>sum+Number(x.total_score),0);
    const average = complete ? +(total/published.length).toFixed(2) : null;
    const overall = average===null ? {grade:null,comment:null} : fromAverage(average);
    await db.query(
      `INSERT INTO audit_logs(user_id,action,entity_type,entity_id,details)
       VALUES(?,'ADMIN_VIEW_STUDENT_RESULT','Student',?,?)`,
      [q.user.id,String(student.id),JSON.stringify({session_id:sessionId,term_id:termId,enrollment_id:student.enrollment_id,download:false})]
    );
    return s.json({success:true,student,results,registered_subject_count:Number(counts.active_registered_count||0),
      published_subject_count:published.length,results_complete:complete,overall_total:complete?+total.toFixed(2):null,
      overall_average:average,overall_grade:overall.grade,principal_comment:overall.comment});
  } catch(e) {
    console.error('Admin student result lookup failed:',e);
    return s.status(500).json({success:false,message:'Unable to retrieve this student result.'});
  }
};

exports.auditAdminResultDownload = async (q, s) => {
  const studentId=Number(q.body?.student_id),sessionId=Number(q.body?.session_id),termId=Number(q.body?.term_id);
  if(!Number.isInteger(studentId)||studentId<1||!Number.isInteger(sessionId)||sessionId<1||![1,2,3].includes(termId))
    return s.status(400).json({success:false,message:'Invalid result download details.'});
  try {
    await db.query(
      `INSERT INTO audit_logs(user_id,action,entity_type,entity_id,details)
       VALUES(?,'ADMIN_DOWNLOAD_STUDENT_RESULT','Student',?,?)`,
      [q.user.id,String(studentId),JSON.stringify({session_id:sessionId,term_id:termId,format:q.body.format==='png'?'png':'pdf'})]
    );
    return s.json({success:true});
  } catch(e) {
    console.error('Admin result download audit failed:',e);
    return s.status(500).json({success:false,message:'Unable to record download audit.'});
  }
};


exports.adminStudentResultLookup = async (q, s) => {
  const search=String(q.query.search||'').trim(), sessionId=Number(q.query.session_id), termId=Number(q.query.term_id), studentId=Number(q.query.student_id||0);
  if(!Number.isInteger(sessionId)||sessionId<1||![1,2,3].includes(termId))return s.status(400).json({success:false,message:'Select a valid academic session and term.'});
  if(search.length<2&&!studentId)return s.status(400).json({success:false,message:'Enter at least two characters of the student name or admission number.'});
  try{
    if(!studentId){
      const [students]=await db.query(`SELECT st.id,st.admission_no,st.surname,st.first_name,st.other_names,e.id enrollment_id,e.class_level,e.department,e.arm,ac.session_name
      FROM students st JOIN student_enrollments e ON e.student_id=st.id JOIN academic_sessions ac ON ac.id=e.session_id
      WHERE st.status='Active' AND e.session_id=? AND (
        CONCAT_WS(' ',st.surname,st.first_name,st.other_names) LIKE ?
        OR CONCAT_WS(' ',st.first_name,st.surname,st.other_names) LIKE ?
        OR st.admission_no LIKE ?
        OR st.surname LIKE ? OR st.first_name LIKE ? OR st.other_names LIKE ?
      )
      ORDER BY st.surname,st.first_name LIMIT 30`,[sessionId,...Array(6).fill(`%${search}%`)]);
      await db.query('INSERT INTO audit_logs(user_id,action,entity_type,details) VALUES(?,?,?,?)',[q.user.id,'ADMIN_SEARCH_STUDENT_RESULT','StudentResult',JSON.stringify({search,session_id:sessionId,term_id:termId,matches:students.length})]);
      return s.json({success:true,students});
    }
    const [[student]]=await db.query(`SELECT st.id,st.admission_no,st.surname,st.first_name,st.other_names,st.gender,e.id enrollment_id,e.class_level,e.department,e.arm,ac.session_name
      FROM students st JOIN student_enrollments e ON e.student_id=st.id JOIN academic_sessions ac ON ac.id=e.session_id
      WHERE st.id=? AND st.status='Active' AND e.session_id=? LIMIT 1`,[studentId,sessionId]);
    if(!student)return s.status(404).json({success:false,message:'Student not found in the selected academic session.'});
    const [[term]]=await db.query('SELECT term_name FROM terms WHERE id=?',[termId]);
    const [results]=await db.query(`SELECT sub.subject_name,r.ca_score,r.exam_score,r.total_score,r.grade,r.published_at
      FROM results r JOIN student_subjects ss ON ss.enrollment_id=r.enrollment_id AND ss.subject_id=r.subject_id
      JOIN subjects sub ON sub.id=r.subject_id AND sub.is_active=1
      WHERE r.enrollment_id=? AND r.term_id=? AND r.status='Published' ORDER BY sub.subject_name`,[student.enrollment_id,termId]);
    const [[registered]]=await db.query(`SELECT COUNT(*) AS count FROM student_subjects ss JOIN subjects sub ON sub.id=ss.subject_id AND sub.is_active=1 WHERE ss.enrollment_id=?`,[student.enrollment_id]);
    let classTeacherComment=null;
    try{const [[comment]]=await db.query('SELECT comment_text FROM class_teacher_comments WHERE enrollment_id=? AND term_id=?',[student.enrollment_id,termId]);classTeacherComment=comment?.comment_text||null;}
    catch(e){if(!String(e.code||'').includes('ER_NO_SUCH_TABLE'))throw e;}
    const total=results.reduce((sum,row)=>sum+Number(row.total_score),0),complete=Number(registered.count)>0&&results.length===Number(registered.count),average=complete?+(total/Number(registered.count)).toFixed(2):null;
    const overall=average===null?{grade:null,comment:null}:fromAverage(average);
    await db.query('INSERT INTO audit_logs(user_id,action,entity_type,entity_id,details) VALUES(?,?,?,?,?)',[q.user.id,'ADMIN_VIEW_STUDENT_RESULT','StudentResult',String(student.id),JSON.stringify({session_id:sessionId,term_id:termId,results_returned:results.length})]);
    return s.json({success:true,student,term:term?.term_name||'',results,registered_subject_count:Number(registered.count),results_complete:complete,overall_total:complete?+total.toFixed(2):null,overall_average:average,overall_grade:overall.grade,principal_comment:overall.comment,class_teacher_comment:classTeacherComment});
  }catch(e){console.error('Admin student result lookup failed:',e);return s.status(500).json({success:false,message:'Unable to retrieve this student result.'});}
};
