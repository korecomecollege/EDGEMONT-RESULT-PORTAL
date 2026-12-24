const db=require('../config/db');
const {calculate}=require('../utils/results');

exports.assignments=async(q,s)=>{
  try{
    const [assignments]=await db.query(`SELECT ta.id,ta.class_level,ta.department,ta.session_id,sub.subject_name,ac.session_name
      FROM teaching_assignments ta JOIN subjects sub ON sub.id=ta.subject_id
      JOIN academic_sessions ac ON ac.id=ta.session_id WHERE ta.staff_id=?
      ORDER BY ac.start_date DESC,ta.class_level,ta.scope_key,sub.subject_name`,[q.user.staff_id]);
    s.json({success:true,assignments});
  }catch(e){console.error(e);s.status(500).json({success:false,message:'Unable to load teacher assignments.'});}
};

exports.sheet=async(q,s)=>{
  const {assignment_id,term_id}=q.query||{};
  try{
    const [[a]]=await db.query('SELECT ta.*,sub.subject_name FROM teaching_assignments ta JOIN subjects sub ON sub.id=ta.subject_id WHERE ta.id=? AND ta.staff_id=?',[assignment_id,q.user.staff_id]);
    if(!a)return s.status(403).json({success:false,message:'Assignment not found.'});
    const [students]=await db.query(`SELECT st.id student_id,st.admission_no,st.surname,st.first_name,st.other_names,
      r.ca_score,r.exam_score,r.total_score,r.grade,r.status
      FROM student_enrollments e JOIN students st ON st.id=e.student_id
      JOIN student_subjects ss ON ss.enrollment_id=e.id AND ss.subject_id=?
      LEFT JOIN results r ON r.enrollment_id=e.id AND r.subject_id=? AND r.term_id=?
      WHERE e.session_id=? AND e.class_level=? AND e.department <=> ? AND e.is_current=1
      ORDER BY st.surname,st.first_name`,
      [a.subject_id,a.subject_id,term_id,a.session_id,a.class_level,a.department]);
    s.json({success:true,subject:a.subject_name,students});
  }catch(e){console.error(e);s.status(500).json({success:false,message:'Unable to load score sheet.'});}
};

exports.save=async(q,s)=>{
  const {assignment_id,term_id,scores}=q.body||{};
  const [[a]]=await db.query('SELECT * FROM teaching_assignments WHERE id=? AND staff_id=?',[assignment_id,q.user.staff_id]);
  const [[t]]=await db.query('SELECT term_number FROM terms WHERE id=?',[term_id]);
  if(!a||!t||!Array.isArray(scores))return s.status(400).json({success:false,message:'Invalid assignment, term or score list.'});
  const c=await db.getConnection();
  try{
    await c.beginTransaction();
    for(const x of scores){
      const v=calculate(t.term_number,x.ca_score,x.exam_score);
      const [[e]]=await c.query(`SELECT e.id FROM student_enrollments e JOIN student_subjects ss ON ss.enrollment_id=e.id
        WHERE e.student_id=? AND e.session_id=? AND e.class_level=? AND e.department <=> ? AND ss.subject_id=? AND e.is_current=1`,
        [x.student_id,a.session_id,a.class_level,a.department,a.subject_id]);
      if(!e)throw Error('Student is not registered for this subject.');
      const [[old]]=await c.query('SELECT id,status,entered_by FROM results WHERE enrollment_id=? AND subject_id=? AND term_id=?',[e.id,a.subject_id,term_id]);
      if(old&&old.status!=='Draft')continue;
      if(old&&old.entered_by&&Number(old.entered_by)!==Number(q.user.id))throw Error('This draft belongs to another teacher account.');
      if(old)await c.query('UPDATE results SET ca_score=?,exam_score=?,total_score=?,grade=?,entered_by=COALESCE(entered_by,?) WHERE id=?',[v.ca,v.exam,v.total,v.grade,q.user.id,old.id]);
      else await c.query('INSERT INTO results(enrollment_id,subject_id,term_id,ca_score,exam_score,total_score,grade,status,entered_by) VALUES(?,?,?,?,?,?,?,"Draft",?)',[e.id,a.subject_id,term_id,v.ca,v.exam,v.total,v.grade,q.user.id]);
    }
    await c.commit();s.json({success:true,message:'Draft saved.'});
  }catch(e){await c.rollback();s.status(400).json({success:false,message:e.message});}
  finally{c.release();}
};

exports.submit=async(q,s)=>{
  const {assignment_id,term_id}=q.body||{};
  const [[a]]=await db.query('SELECT * FROM teaching_assignments WHERE id=? AND staff_id=?',[assignment_id,q.user.staff_id]);
  if(!a)return s.status(403).json({success:false,message:'Assignment not found.'});
  const [r]=await db.query(`UPDATE results r JOIN student_enrollments e ON e.id=r.enrollment_id
    SET r.status="Submitted",r.submitted_at=NOW()
    WHERE r.subject_id=? AND r.term_id=? AND e.session_id=? AND e.class_level=?
      AND e.department <=> ? AND r.status="Draft" AND r.entered_by=?`,
    [a.subject_id,term_id,a.session_id,a.class_level,a.department,q.user.id]);
  s.json({success:true,message:`${r.affectedRows} rows submitted.`});
};

exports.classTeacherClasses=async(q,s)=>{
  const [rows]=await db.query(`SELECT cta.id,cta.session_id,cta.class_level,cta.department,ac.session_name
    FROM class_teacher_assignments cta JOIN academic_sessions ac ON ac.id=cta.session_id
    WHERE cta.staff_id=? ORDER BY ac.start_date DESC,cta.class_level,cta.scope_key`,[q.user.staff_id]);
  s.json({success:true,classes:rows});
};

exports.classTeacherStudents=async(q,s)=>{
  const {assignment_id,term_id}=q.query||{};
  const [[a]]=await db.query('SELECT * FROM class_teacher_assignments WHERE id=? AND staff_id=?',[assignment_id,q.user.staff_id]);
  if(!a)return s.status(403).json({success:false,message:'You are not assigned as class teacher for this class.'});
  const [rows]=await db.query(`SELECT e.id enrollment_id,st.admission_no,st.surname,st.first_name,st.other_names,c.comment_text
    FROM student_enrollments e JOIN students st ON st.id=e.student_id
    LEFT JOIN class_teacher_comments c ON c.enrollment_id=e.id AND c.term_id=?
    WHERE e.session_id=? AND e.class_level=? AND e.department <=> ? AND e.is_current=1
    ORDER BY st.surname,st.first_name`,[term_id,a.session_id,a.class_level,a.department]);
  s.json({success:true,students:rows,class_info:a});
};

exports.saveClassTeacherComment=async(q,s)=>{
  const {term_id,comment_text}=q.body||{};
  if(![1,2,3].includes(Number(term_id))||typeof comment_text!=='string'||comment_text.trim().length>2000)
    return s.status(400).json({success:false,message:'Enter a valid term and comment (maximum 2,000 characters).'});
  const [[row]]=await db.query(`SELECT e.id FROM student_enrollments e JOIN class_teacher_assignments a
    ON a.session_id=e.session_id AND a.class_level=e.class_level AND a.department <=> e.department
    WHERE e.id=? AND a.staff_id=?`,[q.params.enrollmentId,q.user.staff_id]);
  if(!row)return s.status(403).json({success:false,message:'You are not authorized to comment on this student.'});
  if(!comment_text.trim()){
    await db.query('DELETE FROM class_teacher_comments WHERE enrollment_id=? AND term_id=?',[row.id,term_id]);
    return s.json({success:true,message:'Comment cleared.'});
  }
  await db.query(`INSERT INTO class_teacher_comments(enrollment_id,term_id,staff_id,comment_text)
    VALUES(?,?,?,?) ON DUPLICATE KEY UPDATE staff_id=VALUES(staff_id),comment_text=VALUES(comment_text),updated_at=NOW()`,
    [row.id,term_id,q.user.staff_id,comment_text.trim()]);
  s.json({success:true,message:'Class teacher comment saved.'});
};
