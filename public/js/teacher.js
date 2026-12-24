API.guard('Teacher');
const $=x=>document.getElementById(x);
let students=[];
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
async function init(){
 try{
  const d=await API.req('/api/teacher/assignments');
  $('assignment').innerHTML=d.assignments.map(x=>`<option value="${x.id}">${esc(x.class_level)} ${esc(x.department||'General')} — ${esc(x.subject_name)} (${esc(x.session_name)})</option>`).join('');
 }catch(e){$('m').textContent=e.message;}
}
$('load').onclick=async()=>{
 try{
  const d=await API.req('/api/teacher/scoresheet?'+new URLSearchParams({assignment_id:$('assignment').value,term_id:$('term').value}));
  students=d.students;
  $('sheet').innerHTML='<h3>'+esc(d.subject)+'</h3>'+ (students.length
   ?'<p class="muted">Previously submitted, approved or published rows are locked. Enter and submit results for the remaining students at any time.</p><table class="score-sheet"><thead><tr><th>Student</th><th>Status</th><th>CA</th><th>Exam</th></tr></thead><tbody>'+
    students.map((x,i)=>{const locked=!!x.status&&x.status!=='Draft';return `<tr><td class="student-row-name">${esc(x.surname)} ${esc(x.first_name)} ${esc(x.other_names||'')}</td><td>${esc(x.status||'Not entered')}</td><td><input class="score-input" type="number" inputmode="decimal" step=".01" min="0" data-i="${i}" data-k="ca_score" value="${x.ca_score??''}" ${locked?'disabled':''} aria-label="CA score for ${esc(x.surname)}"></td><td><input class="score-input" type="number" inputmode="decimal" step=".01" min="0" data-i="${i}" data-k="exam_score" value="${x.exam_score??''}" ${locked?'disabled':''} aria-label="Exam score for ${esc(x.surname)}"></td></tr>`}).join('')+'</tbody></table>'
   :'<p>No students are currently registered for this assignment.</p>');
  $('m').textContent='Score sheet loaded.';
 }catch(e){$('m').textContent=e.message;}
};
function pendingCount(){return students.filter(x=>!x.status||x.status==='Draft').length;}
function payload(){
 return students.map((x,i)=>{
  if(x.status&&x.status!=='Draft')return null;
  const ca=document.querySelector(`[data-i="${i}"][data-k="ca_score"]`)?.value??'';
  const exam=document.querySelector(`[data-i="${i}"][data-k="exam_score"]`)?.value??'';
  return{student_id:x.student_id,ca_score:ca.trim()===''?null:Number(ca),exam_score:exam.trim()===''?null:Number(exam)};
 }).filter(x=>x&&x.ca_score!==null&&x.exam_score!==null&&Number.isFinite(x.ca_score)&&Number.isFinite(x.exam_score));
}
$('save').onclick=async()=>{
 try{
  const scores=payload();
  if(!scores.length)throw Error('Enter both CA and exam scores for at least one student before saving a draft.');
  const d=await API.req('/api/teacher/scores/draft',{method:'POST',body:JSON.stringify({assignment_id:$('assignment').value,term_id:$('term').value,scores})});
  $('m').textContent=`${d.message}. ${scores.length} student(s) saved; you can continue entering the remaining students later.`;
 }catch(e){$('m').textContent=e.message;}
};
$('submit').onclick=async()=>{
 if(pendingCount()===0){$('m').textContent='All students in this score sheet have already been submitted.';return;}
 if(payload().length!==pendingCount()){$('m').textContent='Enter both CA and exam scores for every student who is not yet submitted.';return;}
 if(!confirm('Submit scores? You cannot edit after submission.'))return;
 try{
  await API.req('/api/teacher/scores/draft',{method:'POST',body:JSON.stringify({assignment_id:$('assignment').value,term_id:$('term').value,scores:payload()})});
  const d=await API.req('/api/teacher/scores/submit',{method:'POST',body:JSON.stringify({assignment_id:$('assignment').value,term_id:$('term').value})});
  await $('load').onclick();
  $('m').textContent=d.message;
 }catch(e){$('m').textContent=e.message;}
};
init();
async function loadClassTeacherClasses(){
 const d=await API.req('/api/teacher/class-teacher/classes');
 $('classTeacherClass').innerHTML='<option value="">Select assigned class</option>'+d.classes.map(x=>`<option value="${x.id}">${esc(x.class_level)} ${esc(x.department||'General')} — ${esc(x.session_name)}</option>`).join('');
}
$('loadClassTeacher').onclick=async()=>{
 try{
 const d=await API.req('/api/teacher/class-teacher/students?'+new URLSearchParams({assignment_id:$('classTeacherClass').value,term_id:$('classTeacherTerm').value}));
 $('classTeacherStudents').innerHTML=d.students.length?'<table><thead><tr><th>Student</th><th>Class teacher comment</th><th>Action</th></tr></thead><tbody>'+d.students.map(x=>`<tr><td>${esc(x.surname)} ${esc(x.first_name)} ${esc(x.other_names||'')}</td><td><textarea class="comment-input" id="ctc-${x.enrollment_id}" maxlength="2000">${esc(x.comment_text||'')}</textarea></td><td><button class="btn small" type="button" onclick="saveClassComment(${x.enrollment_id})">Save</button></td></tr>`).join('')+'</tbody></table>':'<p>No students found for this class.</p>';
 $('classTeacherMessage').textContent='Class loaded.';
 }catch(e){$('classTeacherMessage').textContent=e.message;}
};
window.saveClassComment=async enrollmentId=>{
 try{const d=await API.req('/api/teacher/class-teacher/comments/'+enrollmentId,{method:'PUT',body:JSON.stringify({term_id:$('classTeacherTerm').value,comment_text:$('ctc-'+enrollmentId).value})});$('classTeacherMessage').textContent=d.message;}
 catch(e){$('classTeacherMessage').textContent=e.message;}
};
loadClassTeacherClasses().catch(e=>{$('classTeacherMessage').textContent=e.message;});
