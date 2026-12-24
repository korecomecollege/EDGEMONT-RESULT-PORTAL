const db = require('../config/db');

exports.overview = async (req, res) => {
  const sessionId = Number(req.query.session_id);
  const termId = Number(req.query.term_id);
  if (!Number.isInteger(sessionId) || sessionId < 1 || ![1,2,3].includes(termId)) {
    return res.status(400).json({ success:false, message:'Select a valid academic session and term.' });
  }
  try {
    const [teacherProgress] = await db.query(`
      SELECT ta.id assignment_id, ta.staff_id, st.staff_no,
             CONCAT(st.surname,' ',st.first_name) teacher_name,
             ta.class_level, ta.department, sub.subject_name,
             COUNT(DISTINCT ss.enrollment_id) expected_count,
             COUNT(DISTINCT CASE WHEN r.status IN ('Submitted','Approved','Published') THEN ss.enrollment_id END) submitted_count,
             COUNT(DISTINCT CASE WHEN r.status='Draft' THEN ss.enrollment_id END) draft_count,
             COUNT(DISTINCT CASE WHEN r.id IS NULL THEN ss.enrollment_id END) missing_count,
             COUNT(DISTINCT CASE WHEN r.status='Approved' THEN ss.enrollment_id END) approved_count,
             COUNT(DISTINCT CASE WHEN r.status='Published' THEN ss.enrollment_id END) published_count
      FROM teaching_assignments ta
      JOIN staff st ON st.id=ta.staff_id
      JOIN subjects sub ON sub.id=ta.subject_id
      LEFT JOIN student_enrollments e ON e.session_id=ta.session_id
        AND e.class_level=ta.class_level AND e.department=ta.department AND e.is_current=1
      LEFT JOIN student_subjects ss ON ss.enrollment_id=e.id AND ss.subject_id=ta.subject_id
      LEFT JOIN results r ON r.enrollment_id=ss.enrollment_id AND r.subject_id=ta.subject_id AND r.term_id=?
      WHERE ta.session_id=?
      GROUP BY ta.id,ta.staff_id,st.staff_no,st.surname,st.first_name,ta.class_level,ta.department,sub.subject_name
      ORDER BY ta.class_level,ta.department,sub.subject_name,st.surname`, [termId,sessionId]);

    const [studentCoverage] = await db.query(`
      SELECT e.id enrollment_id, st.admission_no,
             CONCAT(st.surname,' ',st.first_name,' ',COALESCE(st.other_names,'')) student_name,
             e.class_level,e.department,sub.id subject_id,sub.subject_name,
             r.status result_status, r.total_score,
             ta.staff_id assigned_teacher_id,\n             CONCAT(COALESCE(ts.surname,''),' ',COALESCE(ts.first_name,'')) teacher_name,
             CASE WHEN r.id IS NULL THEN 'Not started' ELSE r.status END coverage_status
      FROM student_enrollments e
      JOIN students st ON st.id=e.student_id AND st.status='Active'
      JOIN student_subjects ss ON ss.enrollment_id=e.id
      JOIN subjects sub ON sub.id=ss.subject_id
      LEFT JOIN results r ON r.enrollment_id=e.id AND r.subject_id=ss.subject_id AND r.term_id=?
      LEFT JOIN teaching_assignments ta ON ta.session_id=e.session_id
        AND ta.class_level=e.class_level AND ta.department=e.department AND ta.subject_id=ss.subject_id
      LEFT JOIN staff ts ON ts.id=ta.staff_id
      WHERE e.session_id=? AND e.is_current=1
      ORDER BY e.class_level,e.department,st.surname,st.first_name,sub.subject_name`, [termId,sessionId]);

    let comments = [];
    const [[tableCheck]] = await db.query(`SELECT COUNT(*) n FROM information_schema.tables
      WHERE table_schema=DATABASE() AND table_name='class_teacher_comments'`);
    if (Number(tableCheck.n) > 0) {
      [comments] = await db.query(`
        SELECT e.id enrollment_id,st.admission_no,
          CONCAT(st.surname,' ',st.first_name,' ',COALESCE(st.other_names,'')) student_name,
          e.class_level,e.arm,
          CONCAT(ct.surname,' ',ct.first_name) class_teacher,
          c.comment_text,
          CASE WHEN c.enrollment_id IS NULL OR TRIM(c.comment_text)='' THEN 'Missing' ELSE 'Submitted' END comment_status
        FROM student_enrollments e
        JOIN students st ON st.id=e.student_id AND st.status='Active'
        LEFT JOIN class_teacher_assignments a ON a.session_id=e.session_id
          AND a.class_level=e.class_level AND a.arm=e.arm
        LEFT JOIN staff ct ON ct.id=a.staff_id
        LEFT JOIN class_teacher_comments c ON c.enrollment_id=e.id AND c.term_id=? AND c.staff_id=a.staff_id
        WHERE e.session_id=? AND e.is_current=1
        ORDER BY e.class_level,e.arm,st.surname,st.first_name`, [termId,sessionId]);
    }
    res.json({success:true,teacherProgress,studentCoverage,comments,commentsAvailable:Number(tableCheck.n)>0});
  } catch (error) {
    console.error('Submission monitoring error:',error);
    res.status(500).json({success:false,message:'Unable to load submission monitoring data. Check that the class-teacher comments migration has been applied if that report is required.'});
  }
};
