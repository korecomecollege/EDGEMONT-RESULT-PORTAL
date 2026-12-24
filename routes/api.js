const r = require('express').Router();
const { auth, roles } = require('../middleware/auth');
const a = require('../controllers/auth');
const ad = require('../controllers/admin');
const t = require('../controllers/teacher');
const rs = require('../controllers/results');
const monitoring = require('../controllers/submission-monitoring');
const finance = require('../controllers/finance');
const financeManagement = require('../controllers/finance-management');
const financeReports = require('../controllers/finance-reports');

r.post('/auth/login', a.login);
r.get('/finance/dashboard', auth, roles('Admin'), finance.dashboard);
r.get('/finance/reports/sessions', auth, roles('Admin'), financeReports.sessions);
r.get('/finance/reports/summary', auth, roles('Admin'), financeReports.summary);
r.get('/finance/categories', auth, roles('Admin'), financeManagement.categories);
r.post('/finance/categories', auth, roles('Admin'), financeManagement.createCategory);
r.get('/finance/fee-structures', auth, roles('Admin'), financeManagement.feeStructures);
r.post('/finance/fee-structures', auth, roles('Admin'), financeManagement.saveFeeStructure);
r.post('/finance/accounts/:enrollmentId/bills', auth, roles('Admin'), financeManagement.generateBill);
r.post('/finance/bill-items/:billItemId/adjustments', auth, roles('Admin'), financeManagement.adjustBillItem);
r.get('/finance/students', auth, roles('Admin'), finance.students);
r.get('/finance/accounts/:enrollmentId', auth, roles('Admin'), finance.account);
r.post('/finance/payments', auth, roles('Admin'), finance.recordPayment);
r.post('/finance/payments/:paymentId/reverse', auth, roles('Admin'), finance.reversePayment);
r.get('/finance/receipts/:paymentId', auth, roles('Admin'), finance.receipt);
r.get('/auth/me', auth, a.me);

r.get('/admin/dashboard', auth, roles('Admin'), ad.dashboard);
r.get('/admin/submission-monitoring', auth, roles('Admin'), monitoring.overview);
r.get('/admin/lookups', auth, roles('Admin'), ad.lookups);
r.get('/admin/students', auth, roles('Admin'), ad.students);
r.get('/admin/students/:id', auth, roles('Admin'), ad.student);
r.post('/admin/students', auth, roles('Admin'), ad.addStudent);
r.put('/admin/students/:id', auth, roles('Admin'), ad.updateStudent);
r.delete('/admin/students/:id', auth, roles('Admin'), ad.deleteStudent);
r.post('/admin/students/:id/pin', auth, roles('Admin'), ad.issueStudentPin);

r.get('/admin/teachers', auth, roles('Admin'), ad.teachers);
r.post('/admin/teachers', auth, roles('Admin'), ad.addTeacher);
r.put('/admin/teachers/:id', auth, roles('Admin'), ad.updateTeacher);
r.post('/admin/teachers/:id/reset-password', auth, roles('Admin'), ad.resetTeacherPassword);
r.post('/admin/sessions', auth, roles('Admin'), ad.addSession);
r.put('/admin/sessions/:id/activate', auth, roles('Admin'), ad.activate);

r.get('/admin/subjects', auth, roles('Admin'), ad.subjects);
r.get('/admin/class-subjects', auth, roles('Admin'), ad.classSubjects);
r.put('/admin/class-subjects', auth, roles('Admin'), ad.saveClassSubjects);
r.post('/admin/subjects', auth, roles('Admin'), ad.addSubject);
r.put('/admin/subjects/:id', auth, roles('Admin'), ad.updateSubject);

r.get('/admin/assignments', auth, roles('Admin'), ad.assignments);
r.post('/admin/assignments', auth, roles('Admin'), ad.assignment);
r.put('/admin/assignments/:id', auth, roles('Admin'), ad.updateAssignment);
r.delete('/admin/assignments/:id', auth, roles('Admin'), ad.deleteAssignment);
r.get('/admin/class-teachers', auth, roles('Admin'), ad.classTeachers);
r.post('/admin/class-teachers', auth, roles('Admin'), ad.saveClassTeacher);
r.delete('/admin/class-teachers/:id', auth, roles('Admin'), ad.deleteClassTeacher);

r.get('/teacher/assignments', auth, roles('Teacher'), t.assignments);
r.get('/teacher/scoresheet', auth, roles('Teacher'), t.sheet);
r.post('/teacher/scores/draft', auth, roles('Teacher'), t.save);
r.post('/teacher/scores/submit', auth, roles('Teacher'), t.submit);
r.get('/teacher/class-teacher/classes', auth, roles('Teacher'), t.classTeacherClasses);
r.get('/teacher/class-teacher/students', auth, roles('Teacher'), t.classTeacherStudents);
r.put('/teacher/class-teacher/comments/:enrollmentId', auth, roles('Teacher'), t.saveClassTeacherComment);

r.get('/admin/student-result', auth, roles('Admin'), rs.adminStudentResult);
r.post('/admin/student-result/download-audit', auth, roles('Admin'), rs.auditAdminResultDownload);
r.get('/admin/student-result-lookup', auth, roles('Admin'), rs.adminStudentResultLookup);
r.get('/admin/results', auth, roles('Admin'), rs.list);
r.get('/admin/results/readiness', auth, roles('Admin'), rs.readiness);
r.post('/admin/results/publish-all', auth, roles('Admin'), rs.publishAll);
r.get('/admin/results/pending', auth, roles('Admin'), rs.pending);
r.put('/admin/results/:id', auth, roles('Admin'), rs.edit);
r.post('/admin/results/:id/approve', auth, roles('Admin'), rs.approve);
r.post('/admin/results/:id/publish', auth, roles('Admin'), rs.publish);
r.get('/admin/broadsheet', auth, roles('Admin'), rs.broadsheet);

r.get('/student/results', auth, roles('Student'), rs.studentResults);
r.post('/public/result-check', rs.check);

module.exports = r;
