API.guard('Admin');
const $ = id => document.getElementById(id);
let look = { sessions: [], subjects: [] };
let teachers = [];
let editingStudentSnapshot = null;
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const options = (items, valueKey, labelKey, placeholder='Select') =>
  `<option value="">${placeholder}</option>` + items.map(x=>`<option value="${esc(x[valueKey])}">${esc(x[labelKey])}</option>`).join('');
function table(headers, rows) {
  if (!rows.length) return '<p class="muted">No records found.</p>';
  return `<table><thead><tr>${headers.map(x=>`<th>${esc(x)}</th>`).join('')}</tr></thead><tbody>${rows.map(row=>`<tr>${row.map(x=>`<td>${x ?? ''}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
}
function sessionLabel(x) { return `${x.session_name}${Number(x.is_active) ? ' (Active)' : ''}`; }
function fillSessionSelect(id, activeOnly=false) {
  const el=$(id), current=el.value;
  const list=look.sessions.filter(x=>!activeOnly || Number(x.is_active)===1);
  el.innerHTML=options(list,'id','session_name','Select session');
  [...el.options].forEach(o=>{const x=list.find(y=>String(y.id)===o.value);if(x)o.textContent=sessionLabel(x);});
  if(list.some(x=>String(x.id)===current))el.value=current;
  else {
    const active=list.find(x=>Number(x.is_active)===1);
    if(active)el.value=String(active.id);
    else if(list.length===1)el.value=String(list[0].id);
  }
}
async function renderSubjectChecks(targetId,classLevel,department,sessionId,selected=[]) {
  const target=$(targetId);
  if(!classLevel||!sessionId){target.innerHTML='<p class="muted">Select a class and academic session to load its subjects.</p>';return;}
  const params=new URLSearchParams({session_id:String(sessionId),class_level,department:classLevel.startsWith('JSS')?'':(department||'')});
  const d=await API.req('/api/admin/class-subjects?'+params);
  const configured=new Set((d.selected||[]).map(Number));
  const compulsory=new Set((d.compulsory_subject_ids||[]).map(Number));
  const rows=(d.available||[]).filter(x=>configured.has(Number(x.id)));
  if(!rows.length){target.innerHTML='<p class="muted">No subjects have been allocated to this class and session. Configure class subjects first.</p>';return;}
  target.innerHTML=rows.map(x=>{
    const id=Number(x.id),required=compulsory.has(id),checked=required||selected.map(Number).includes(id);
    return '<label class="subject"><input type="checkbox" value="'+id+'" '+(checked?'checked ':'')+(required?'disabled ':'')+'>'+esc(x.subject_name)+(required?' — compulsory':'')+'</label>';
  }).join('');
}

function checkedIds(targetId) {
  return [...$(targetId).querySelectorAll('input[type=checkbox]')].filter(x=>x.checked).map(x=>Number(x.value));
}
function selectedDepartmentIds(form) {
  return [...form.querySelectorAll('input[name="department"]:checked')].map(x=>x.value);
}
async function loadLookups() {
  look=await API.req('/api/admin/lookups');
  fillSessionSelect('sessions',true);
  fillSessionSelect('studentSession');
  fillSessionSelect('assignmentSession');
  fillSessionSelect('classTeacherSession');
  fillSessionSelect('broadsheetSession');
  fillSessionSelect('publishSession');
  fillSessionSelect('adminResultSession');
  fillSessionSelect('classSubjectSession');
  const sf=$('sf');
  syncDepartmentControl(sf.elements.class_level,sf.elements.department);
  await renderSubjectChecks('subjects',sf.elements.class_level.value,sf.elements.department.value,sf.elements.session_id.value);
}
async function loadTeachers() {
  const d = await API.req('/api/admin/teachers');
  teachers = d.teachers;

  $('assignmentTeacher').innerHTML = options(
    teachers.filter(x => x.status === 'Active'),
    'id',
    'surname',
    'Select teacher'
  );

  [...$('assignmentTeacher').options].forEach(o => {
    const x = teachers.find(t => String(t.id) === o.value);
    if (x) o.textContent = `${x.surname} ${x.first_name} (${x.staff_no})`;
  });

  $('classTeacherStaff').innerHTML = options(teachers.filter(x=>x.status==='Active'),'id','surname','Select teacher');
  [...$('classTeacherStaff').options].forEach(o=>{const x=teachers.find(t=>String(t.id)===o.value);if(x)o.textContent=x.surname+' '+x.first_name+' ('+x.staff_no+')';});
  $('teacherList').innerHTML = table(
    ['Staff No.', 'Teacher', 'Username', 'Status', 'Action'],
    teachers.map(x => [
      esc(x.staff_no),
      esc(`${x.surname} ${x.first_name}`),
      esc(x.username || ''),
      esc(x.status),
      `<button type="button" class="btn edit-teacher" data-id="${x.id}">Edit</button>`
    ])
  );

  document.querySelectorAll('.edit-teacher').forEach(button => {
    button.onclick = () => {
      const x = teachers.find(t => String(t.id) === button.dataset.id);
      if (!x) return;

      const form = $('teacherEditForm');
      form.elements.id.value = x.id;
      form.elements.staff_no.value = x.staff_no;
      form.elements.surname.value = x.surname;
      form.elements.first_name.value = x.first_name;
      form.elements.username.value = x.username || '';
      form.elements.status.value = x.status || 'Active';

      form.hidden = false;
      $('teacherEditMessage').textContent = '';
      form.scrollIntoView({ behavior: 'smooth' });
    };
  });
}

async function loadDashboard() {
  const d = await API.req('/api/admin/dashboard');
  $('st').textContent = d.stats.students;
  $('te').textContent = d.stats.teachers;
  $('su').textContent = d.stats.subjects;
  $('pe').textContent = d.stats.pending;
}

async function loadStudents() {
  const params=new URLSearchParams({
    session_id:$('studentSession').value,
    class_level:$('studentClass').value,
    department:$('studentDepartment').value,
    search:$('studentSearch').value.trim()
  });
  const d=await API.req('/api/admin/students?'+params);
  $('studentList').innerHTML=table(
    ['Admission No.','Student','Gender','Class','Department','Session','PIN','Actions'],
    d.students.map(x=>[
      esc(x.admission_no),esc([x.surname,x.first_name,x.other_names].filter(Boolean).join(' ')),
      esc(x.gender),esc(x.class_level||'—'),esc(x.department||'—'),esc(x.session_name||'—'),
      Number(x.has_pin)?'Issued':'Not issued',
      `<button class="btn light small" onclick="editStudent(${Number(x.id)},${Number(x.enrollment_id||0)})">Edit</button>
       <button class="btn light small" onclick="resetStudentPin(${Number(x.id)})">Issue/reset PIN</button>
       <button class="btn light small" onclick="deleteStudent(${Number(x.id)})">Delete</button>`
    ])
  );
}
window.editStudent=async id=>{
  try{
    const d=await API.req('/api/admin/students/'+id),x=d.student,f=$('studentEditForm');
    f.elements.id.value=x.id;f.elements.enrollment_id.value=x.enrollment_id||'';f.elements.surname.value=x.surname;f.elements.first_name.value=x.first_name;
    f.elements.other_names.value=x.other_names||'';f.elements.gender.value=x.gender;
    f.elements.class_level.value=x.class_level;f.elements.department.value=x.department||'';
    syncDepartmentControl(f.elements.class_level,f.elements.department);
    await renderSubjectChecks('editSubjects',x.class_level,x.department||'',x.session_id,x.subject_ids||[]);
    editingStudentSnapshot = {
      class_level:x.class_level,
      department:x.department||'',
      session_id:x.session_id,
      subject_ids:(x.subject_ids||[]).map(Number).sort((a,b)=>a-b),
      result_count:Number(x.result_count||0)
    };
    $('studentEditor').hidden=false;$('studentEditMessage').textContent=`${x.admission_no} — ${x.session_name||''}`;
    $('studentEditor').scrollIntoView({behavior:'smooth',block:'start'});
  }catch(e){alert(e.message);}
};

window.deleteStudent=async(id)=>{
  try{
    const lookup=await API.req('/api/admin/students/'+id);
    const student=lookup.student;
    const admissionNo=student.admission_no;
    const studentName=[student.surname,student.first_name,student.other_names].filter(Boolean).join(' ');
    const confirmed=confirm(`PERMANENT DELETE\n\nDelete ${studentName} (${admissionNo}) permanently? This removes the student's profile, all enrollments, all recorded results, PIN and login account. This action cannot be undone.`);
    if(!confirmed)return;
    const typed=prompt(`To confirm permanent deletion, type the admission number exactly:\n${admissionNo}`);
    if(typed!==admissionNo){if(typed!==null)alert('Admission number did not match. Student was not deleted.');return;}
    const d=await API.req('/api/admin/students/'+id,{method:'DELETE'});
    if(String($('studentEditForm').elements.id.value)===String(id))$('studentEditor').hidden=true;
    editingStudentSnapshot=null;
    alert(d.message);
    await Promise.all([loadStudents(),loadDashboard()]);
  }catch(e){alert(e.message);}
};
window.resetStudentPin=async id=>{
  if(!confirm('Generate a new PIN? The student’s previous PIN will stop working.'))return;
  try{
    const d=await API.req(`/api/admin/students/${id}/pin`,{method:'POST',body:'{}'});
    alert(`Student username: ${d.admission_no}\nNew PIN: ${d.pin}\n\nGive these credentials to the student privately. This PIN will not be shown again.`);
    await loadStudents();
  }catch(e){alert(e.message);}
};
$('studentEditForm').onsubmit=async e=>{
  e.preventDefault();const f=e.target,id=f.elements.id.value;
  const body=Object.fromEntries(new FormData(f));delete body.id;
  body.subject_ids=checkedIds('editSubjects');
  const old=editingStudentSnapshot||{class_level:body.class_level,department:body.department,subject_ids:body.subject_ids,result_count:0};
  const nextIds=[...body.subject_ids].map(Number).sort((a,b)=>a-b);
  const placementOrSubjectsChanged=old.class_level!==body.class_level||old.department!==body.department||old.subject_ids.join(',')!==nextIds.join(',');
  if(Number(old.result_count)>0&&placementOrSubjectsChanged){
    const approved=confirm(`WARNING: ${old.result_count} recorded result(s) for this enrollment will be permanently deleted. The student's class/department/subjects will then be updated and new results can be entered. This cannot be undone. Continue?`);
    if(!approved)return;
    body.clear_results=true;
  }
  try{
    const d=await API.req('/api/admin/students/'+id,{method:'PUT',body:JSON.stringify(body)});
    $('studentEditMessage').textContent=d.message;$('studentEditor').hidden=true;editingStudentSnapshot=null;await loadStudents();
  }catch(x){$('studentEditMessage').textContent=x.message;}
};
$('cancelStudentEdit').onclick=()=>{$('studentEditor').hidden=true;editingStudentSnapshot=null;};
function syncDepartmentControl(classSelect,departmentSelect){
  if(!classSelect||!departmentSelect)return;
  const junior=String(classSelect.value||'').startsWith('JSS');
  const label=departmentSelect.closest('label');
  if(label)label.hidden=junior;
  departmentSelect.disabled=junior;
  if(junior)departmentSelect.value='';
}
async function refreshStudentSubjectChecks(){
  const f=$('sf');syncDepartmentControl(f.elements.class_level,f.elements.department);
  await renderSubjectChecks('subjects',f.elements.class_level.value,f.elements.department.value,f.elements.session_id.value);
}
async function refreshEditSubjectChecks(){
  const f=$('studentEditForm');syncDepartmentControl(f.elements.class_level,f.elements.department);
  await renderSubjectChecks('editSubjects',f.elements.class_level.value,f.elements.department.value,editingStudentSnapshot?.session_id||look.sessions.find(x=>Number(x.is_active))?.id,checkedIds('editSubjects'));
}
$('studentEditForm').elements.class_level.onchange=()=>refreshEditSubjectChecks().catch(e=>$('studentEditMessage').textContent=e.message);
$('studentEditForm').elements.department.onchange=()=>refreshEditSubjectChecks().catch(e=>$('studentEditMessage').textContent=e.message);
$('sf').elements.class_level.onchange=()=>refreshStudentSubjectChecks().catch(e=>$('sm').textContent=e.message);
$('sf').elements.department.onchange=()=>refreshStudentSubjectChecks().catch(e=>$('sm').textContent=e.message);
$('sf').elements.session_id.onchange=()=>refreshStudentSubjectChecks().catch(e=>$('sm').textContent=e.message);
$('studentFilters').onsubmit=async e=>{e.preventDefault();try{await loadStudents();}catch(x){$('studentList').textContent=x.message;}};
$('clearStudentFilters').onclick=()=>setTimeout(()=>loadStudents().catch(e=>$('studentList').textContent=e.message),0);


$('sf').onsubmit=async e=>{
  e.preventDefault();const body=Object.fromEntries(new FormData(e.target));body.subject_ids=checkedIds('subjects');
  try{
    const d=await API.req('/api/admin/students',{method:'POST',body:JSON.stringify(body)});
    $('sm').textContent=`Registered ${d.admission_no}. Student username: ${d.admission_no}. Temporary PIN: ${d.pin}. Give these credentials to the student privately; the PIN is displayed only now.`;
    e.target.reset();fillSessionSelect('sessions',true);await refreshStudentSubjectChecks();
    await Promise.all([loadStudents(),loadDashboard()]);
  }catch(x){$('sm').textContent=x.message;}
};

$('tf').onsubmit=async e=>{
  e.preventDefault();
  try{const d=await API.req('/api/admin/teachers',{method:'POST',body:JSON.stringify(Object.fromEntries(new FormData(e.target)))});
    $('tm').textContent=d.message;e.target.reset();await loadTeachers();await loadDashboard();
  }catch(x){$('tm').textContent=x.message;}
};
$('teacherEditForm').onsubmit = async e => {
  e.preventDefault();

  const form = e.target;
  const id = form.elements.id.value;
  const data = Object.fromEntries(new FormData(form));
  delete data.id;

  try {
    const d = await API.req(`/api/admin/teachers/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data)
    });

    $('teacherEditMessage').textContent = d.message;
    form.hidden = true;
    form.reset();
    await loadTeachers();
    await loadDashboard();
  } catch (x) {
    $('teacherEditMessage').textContent = x.message;
  }
};

$('cancelTeacherEdit').onclick = () => {
  $('teacherEditForm').hidden = true;
  $('teacherEditForm').reset();
  $('teacherEditMessage').textContent = '';
};
$('resetTeacherPassword').onclick = async () => {
  const form = $('teacherEditForm');
  const id = form.elements.id.value;
  const password = $('teacherResetPassword').value;
  const confirmPassword = $('teacherConfirmPassword').value;
  const message = $('teacherPasswordMessage');

  message.textContent = '';

  if (!id) {
    message.textContent = 'Select a teacher first.';
    return;
  }

  if (password.length < 10) {
    message.textContent = 'Password must be at least 10 characters.';
    return;
  }

  if (password !== confirmPassword) {
    message.textContent = 'The passwords do not match.';
    return;
  }

  if (!confirm('Are you sure you want to reset this teacher’s password?')) {
    return;
  }

  try {
    const d = await API.req(
      `/api/admin/teachers/${id}/reset-password`,
      {
        method: 'POST',
        body: JSON.stringify({ password })
      }
    );

    message.textContent = d.message;
    $('teacherResetPassword').value = '';
    $('teacherConfirmPassword').value = '';

  } catch (e) {
    message.textContent = e.message || 'Password reset failed.';
  }
};
async function refreshAssignmentSubjects(selected='') {
  const f=$('assignmentForm'),classLevel=f.elements.class_level.value,department=f.elements.department.value,sessionId=f.elements.session_id.value;
  syncDepartmentControl(f.elements.class_level,f.elements.department);
  if(!classLevel||!sessionId){$('assignmentSubject').innerHTML='<option value="">Select class and session first</option>';return;}
  const params=new URLSearchParams({session_id:sessionId,class_level:classLevel,department:classLevel.startsWith('JSS')?'':department});
  const d=await API.req('/api/admin/class-subjects?'+params);
  const selectedIds=new Set((d.selected||[]).map(Number));
  const rows=(d.available||[]).filter(x=>selectedIds.has(Number(x.id)));
  $('assignmentSubject').innerHTML=options(rows,'id','subject_name','Select subject');
  [...$('assignmentSubject').options].forEach(o=>{const x=rows.find(y=>String(y.id)===o.value);if(x)o.textContent=x.subject_name;});
  if(selected&&rows.some(x=>String(x.id)===String(selected)))$('assignmentSubject').value=selected;
}

$('assignmentDepartment').onchange=()=>refreshAssignmentSubjects().catch(e=>$('assignmentMessage').textContent=e.message);
$('assignmentForm').elements.class_level.onchange=()=>refreshAssignmentSubjects().catch(e=>$('assignmentMessage').textContent=e.message);
$('assignmentForm').elements.session_id.onchange=()=>refreshAssignmentSubjects().catch(e=>$('assignmentMessage').textContent=e.message);
async function loadAssignments(){
  const d=await API.req('/api/admin/assignments');
  $('assignmentList').innerHTML=table(
    ['Teacher','Subject','Class','Department','Session','Actions'],
    d.assignments.map(x=>[
      esc(`${x.surname} ${x.first_name} (${x.staff_no})`),esc(x.subject_name),esc(x.class_level),esc(x.department||'—'),esc(x.session_name),
      `<button class="btn light small" onclick="editAssignment(${Number(x.id)})">Edit</button>
       <button class="btn light small" onclick="removeAssignment(${Number(x.id)})">Remove</button>`
    ])
  );
}
window.editAssignment=async id=>{
  try{
    const d=await API.req('/api/admin/assignments');
    const x=d.assignments.find(a=>Number(a.id)===Number(id));if(!x)throw Error('Assignment not found.');
    const f=$('assignmentForm');f.elements.id.value=x.id;f.elements.staff_id.value=x.staff_id;
    f.elements.class_level.value=x.class_level;f.elements.department.value=x.department||'';f.elements.session_id.value=x.session_id;await refreshAssignmentSubjects(x.subject_id);
    $('assignmentSave').textContent='Update assignment';$('cancelAssignment').hidden=false;
    $('assignmentMessage').textContent='Editing assignment.';f.scrollIntoView({behavior:'smooth'});
  }catch(e){$('assignmentMessage').textContent=e.message;}
};
window.removeAssignment=async id=>{
  if(!confirm('Remove this teacher assignment? Existing student result records will remain.'))return;
  try{const d=await API.req('/api/admin/assignments/'+id,{method:'DELETE'});$('assignmentMessage').textContent=d.message;await loadAssignments();}
  catch(e){$('assignmentMessage').textContent=e.message;}
};
$('assignmentForm').onsubmit=async e=>{
  e.preventDefault();const f=e.target,body=Object.fromEntries(new FormData(f)),id=body.id;delete body.id;
  try{
    const d=await API.req(id?'/api/admin/assignments/'+id:'/api/admin/assignments',
      {method:id?'PUT':'POST',body:JSON.stringify(body)});
    $('assignmentMessage').textContent=d.message;resetAssignmentForm();await loadAssignments();
  }catch(x){$('assignmentMessage').textContent=x.message;}
};
function resetAssignmentForm(){
  $('assignmentForm').reset();$('assignmentForm').elements.id.value='';fillSessionSelect('assignmentSession');
  refreshAssignmentSubjects().catch(e=>$('assignmentMessage').textContent=e.message);$('assignmentSave').textContent='Save assignment';$('cancelAssignment').hidden=true;
}
$('cancelAssignment').onclick=resetAssignmentForm;

function renderSubjects(subjects){
  $('subjectList').innerHTML=table(['Subject','Departments','Compulsory','Status','Actions'],subjects.map(x=>{
    const deps=x.departments.map(d=>d.department).join(', ');
    const compulsory=x.departments.filter(d=>d.is_compulsory).map(d=>d.department).join(', ')||'—';
    return [esc(x.subject_name),esc(deps||'Not allocated'),esc(compulsory),x.is_active?'Active':'Inactive',
      `<button class="btn light small" onclick="editSubject(${Number(x.id)})">Edit</button>`];
  }));
}
async function loadSubjects(){
  const d=await API.req('/api/admin/subjects');renderSubjects(d.subjects);window.subjectData=d.subjects;
}
window.editSubject=id=>{
  const x=(window.subjectData||[]).find(s=>Number(s.id)===Number(id));if(!x)return;
  const f=$('subjectForm');f.elements.id.value=x.id;f.elements.subject_name.value=x.subject_name;
  $('subjectActive').checked=x.is_active;
  f.querySelectorAll('input[name="department"]').forEach(el=>el.checked=x.departments.some(d=>d.department===el.value));
  $('subjectCompulsory').checked=x.departments.length>0&&x.departments.every(d=>d.is_compulsory);
  $('subjectSave').textContent='Update subject';$('cancelSubject').hidden=false;
  $('subjectMessage').textContent='Editing subject.';
  f.scrollIntoView({behavior:'smooth'});
};
$('subjectForm').onsubmit=async e=>{
  e.preventDefault();const f=e.target,id=f.elements.id.value,allocations=selectedDepartmentIds(f).map(department=>({department,is_compulsory:$('subjectCompulsory').checked}));
  const body={subject_name:f.elements.subject_name.value.trim(),is_active:$('subjectActive').checked,departments:allocations};
  try{
    const d=await API.req(id?'/api/admin/subjects/'+id:'/api/admin/subjects',{method:id?'PUT':'POST',body:JSON.stringify(body)});
    $('subjectMessage').textContent=d.message;resetSubjectForm();await Promise.all([loadSubjects(),loadLookups()]);refreshAssignmentSubjects().catch(e=>$('assignmentMessage').textContent=e.message);
  }catch(x){$('subjectMessage').textContent=x.message;}
};
function resetSubjectForm(){
  $('subjectForm').reset();$('subjectForm').elements.id.value='';$('subjectActive').checked=true;
  $('subjectSave').textContent='Add subject';$('cancelSubject').hidden=true;
}
$('cancelSubject').onclick=resetSubjectForm;

$('af').onsubmit=async e=>{
  e.preventDefault();
  try{const d=await API.req('/api/admin/sessions',{method:'POST',body:JSON.stringify(Object.fromEntries(new FormData(e.target)))});
    $('am').textContent=d.message;e.target.reset();await loadLookups();await loadSessions();
  }catch(x){$('am').textContent=x.message;}
};
async function loadSessions(){
  $('sessionList').innerHTML=table(['Session','Start','End','Status','Action'],look.sessions.map(x=>[
    esc(x.session_name),esc(x.start_date),esc(x.end_date),Number(x.is_active)?'Active':'Inactive',
    Number(x.is_active)?'Current session':`<button class="btn light small" onclick="activateSession(${Number(x.id)})">Make active</button>`
  ]));
}
window.activateSession=async id=>{
  if(!confirm('Make this the active academic session? New student registrations will use this session.'))return;
  try{const d=await API.req('/api/admin/sessions/'+id+'/activate',{method:'PUT',body:'{}'});$('am').textContent=d.message;
    await loadLookups();await loadSessions();await loadStudents();
  }catch(e){$('am').textContent=e.message;}
};

async function loadResults(){
  const d=await API.req('/api/admin/results?'+new URLSearchParams({status:$('resultStatus').value}));
  $('resultList').innerHTML=table(
    ['Student','Admission No.','Class','Subject','Term','Session','CA','Exam','Total','Grade','Status','Actions'],
    d.results.map(x=>{
      const actions=[];
      if(['Submitted','Approved','Published'].includes(x.status))actions.push(`<button class="btn light small" onclick="editResult(${Number(x.id)},${Number(x.ca_score)},${Number(x.exam_score)})">Edit scores</button>`);
      return [esc(`${x.surname} ${x.first_name}`),esc(x.admission_no),esc(`${x.class_level} ${x.department}`),esc(x.subject_name),
        esc(x.term_name),esc(x.session_name),esc(x.ca_score),esc(x.exam_score),esc(x.total_score),esc(x.grade),esc(x.status),actions.join(' ')||'—'];
    })
  );
}
window.editResult=async(id,ca,exam)=>{
  const newCa=prompt('Enter corrected CA score:',String(ca));if(newCa===null)return;
  const newExam=prompt('Enter corrected examination score:',String(exam));if(newExam===null)return;
  if(newCa.trim()===''||newExam.trim()===''||!Number.isFinite(Number(newCa))||!Number.isFinite(Number(newExam))){alert('Enter valid numeric scores for both fields.');return;}
  try{
    const d=await API.req('/api/admin/results/'+id,{method:'PUT',body:JSON.stringify({ca_score:Number(newCa),exam_score:Number(newExam)})});
    alert(d.message);await loadResults();
  }catch(e){alert(e.message);}
};
$('refreshResults').onclick=()=>loadResults().catch(e=>$('resultList').textContent=e.message);
$('resultStatus').onchange=()=>loadResults().catch(e=>$('resultList').textContent=e.message);
async function checkPublicationReadiness(){
  const session_id=$('publishSession').value, term_id=$('publishTerm').value;
  $('publishAllResults').disabled=true;
  if(!session_id){$('publicationReadiness').textContent='Select an academic session first.';return;}
  try{
    const d=await API.req('/api/admin/results/readiness?'+new URLSearchParams({session_id,term_id}));
    $('publicationReadiness').textContent=d.ready
      ? `Ready to publish ${d.eligible} submitted/approved result(s). Submitted: ${d.submitted}; approved: ${d.approved}; already published: ${d.alreadyPublished}. Results not yet submitted by other teachers will not block publication.`
      : `No submitted or approved results are available yet for this session and term. Already published: ${d.alreadyPublished}.`;
    $('publishAllResults').disabled=!d.ready;
  }catch(e){$('publicationReadiness').textContent=e.message;}
}
$('checkPublication').onclick=checkPublicationReadiness;
$('publishSession').onchange=checkPublicationReadiness;
$('publishTerm').onchange=checkPublicationReadiness;
$('publishAllResults').onclick=async()=>{
  if(!confirm('Publish all results currently submitted or approved for this session and term? Other teachers can submit and publish their results later.'))return;
  $('publishAllResults').disabled=true;
  try{
    const d=await API.req('/api/admin/results/publish-all',{method:'POST',body:JSON.stringify({session_id:$('publishSession').value,term_id:$('publishTerm').value})});
    $('publicationReadiness').textContent=d.message;
    await Promise.all([loadResults(),loadDashboard(),checkPublicationReadiness()]);
  }catch(e){$('publicationReadiness').textContent=e.message;await checkPublicationReadiness();}
};

$('bf').onsubmit=async e=>{
  e.preventDefault();
  try{
    const d=await API.req('/api/admin/broadsheet?'+new URLSearchParams(Object.fromEntries(new FormData(e.target))));
    const broadsheetForm=$('bf');
    const selectedSession=broadsheetForm.elements.session_id.selectedOptions[0]?.textContent||'';
    const selectedTerm=broadsheetForm.elements.term_id.selectedOptions[0]?.textContent||'';
    const selectedClass=broadsheetForm.elements.class_level.value||'';
    const selectedDepartment=broadsheetForm.elements.department.selectedOptions[0]?.textContent||'';
    $('broadsheet').innerHTML=`<section id="broadsheetPrintable" style="background:#fff;color:#17251d;padding:24px;border:1px solid #dce5df">
      <header style="display:flex;align-items:center;justify-content:center;gap:18px;border-bottom:2px solid #176b45;padding-bottom:14px;margin-bottom:16px;text-align:left">
        
        <div><h2 style="margin:0;color:#176b45">EDGEMONT INTERNATIONAL SCHOOL</h2><p style="margin:4px 0;font-size:12px"></p><p style="margin:3px 0;font-size:12px"></p><p style="margin:5px 0">STUDENT ACADEMIC BROADSHEET</p>
        <p style="margin:0;font-size:12px;color:#52635a">${esc(selectedSession)} · ${esc(selectedTerm)} · ${esc(selectedClass)} · ${esc(selectedDepartment)}</p></div>
      </header>
      ${table(['Student','Department',...d.subjects,'Total','Average','Position'],
      d.students.map(x=>[esc(x.name),esc(x.department),...d.subjects.map(n=>esc(x.subjects[n])),esc(x.total),esc(x.average),esc(x.position)]))}
    </section>`;
  }catch(x){$('broadsheet').textContent=x.message;}
};


async function searchAdminStudents(){
 $('adminResultSearchMessage').textContent='Searching…';$('adminResultMatches').innerHTML='';$('adminStudentResultPanel').hidden=true;
 const search=$('adminResultSearch').value.trim();if(search.length<2){$('adminResultSearchMessage').textContent='Enter at least two characters.';return;}
 try{const p=new URLSearchParams({search,session_id:$('adminResultSession').value,term_id:$('adminResultTerm').value}),d=await API.req('/api/admin/student-result-lookup?'+p);
 $('adminResultSearchMessage').textContent=d.students.length?`Found ${d.students.length} matching student(s). Select one to view the result.`:'No matching student found in this session.';
 $('adminResultMatches').innerHTML=table(['Admission No.','Student','Class','Department','Action'],d.students.map(x=>[esc(x.admission_no),esc([x.surname,x.first_name,x.other_names].filter(Boolean).join(' ')),esc(x.class_level),esc(x.department),`<button type="button" class="btn light small" onclick="viewAdminStudentResult(${Number(x.id)})">View result</button>`]));
 }catch(e){$('adminResultSearchMessage').textContent=e.message;}
}
window.viewAdminStudentResult=async id=>{
 $('adminStudentResultPanel').hidden=false;$('adminStudentResultDocument').textContent='Loading result…';
 try{const p=new URLSearchParams({student_id:String(id),session_id:$('adminResultSession').value,term_id:$('adminResultTerm').value}),d=await API.req('/api/admin/student-result-lookup?'+p),st=d.student,name=[st.surname,st.first_name,st.other_names].filter(Boolean).join(' ');
 $('adminResultMeta').textContent=`${name} | ${st.admission_no} | ${st.class_level} ${st.department} | ${st.session_name} | ${d.term}`;
 const rows=d.results.map(r=>`<tr><td>${esc(r.subject_name)}</td><td>${esc(r.ca_score)}</td><td>${esc(r.exam_score)}</td><td>${esc(r.total_score)}</td><td>${esc(r.grade)}</td></tr>`).join('');
 $('adminStudentResultDocument').innerHTML=`<div id="adminResultPrintable" style="background:#fff;color:#17251d;padding:24px;border:1px solid #dce5df;border-radius:10px;font-family:Arial,sans-serif;line-height:1.55">
 <header style="display:flex;align-items:center;justify-content:center;gap:18px;text-align:left;border-bottom:2px solid #176b45;padding-bottom:14px;margin-bottom:18px">
  
  <div><h2 style="margin:0;color:#176b45">EDGEMONT INTERNATIONAL SCHOOL</h2><p style="margin:4px 0;font-size:12px"></p><p style="margin:3px 0;font-size:12px"></p><p style="margin:6px 0 0;font-weight:700">STUDENT ACADEMIC RESULT</p></div>
 </header>
 <section style="display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:8px 18px;margin-bottom:18px">
  <p style="margin:3px 0"><b>Student:</b> ${esc(name)}</p><p style="margin:3px 0"><b>Admission No.:</b> ${esc(st.admission_no)}</p>
  <p style="margin:3px 0"><b>Class:</b> ${esc(st.class_level)} ${esc(st.department)}</p><p style="margin:3px 0"><b>Session:</b> ${esc(st.session_name)}</p><p style="margin:3px 0"><b>Term:</b> ${esc(d.term)}</p>
 </section>
 ${d.results.length?`<div class="table-wrap"><table style="min-width:0;width:100%;border-collapse:collapse"><thead><tr><th>Subject</th><th>CA</th><th>Exam</th><th>Total</th><th>Grade</th></tr></thead><tbody>${rows}</tbody></table></div>`:'<p>No published subject results are available for this term.</p>'}
 <section style="margin-top:20px;padding:16px;border:1px solid #d8e3dc;border-radius:9px;background:#f5f9f6">
  <h3 style="margin:0 0 12px;color:#176b45;font-size:15px">OVERALL PERFORMANCE</h3>
  <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(125px,1fr));gap:10px">
   <div style="padding:11px;background:#fff;border:1px solid #e1e9e3;border-radius:7px"><small style="color:#64748b;font-weight:700">TOTAL SCORE</small><div style="font-size:17px;font-weight:700">${d.overall_total===null?'Pending':esc(d.overall_total)}</div></div>
   <div style="padding:11px;background:#fff;border:1px solid #e1e9e3;border-radius:7px"><small style="color:#64748b;font-weight:700">AVERAGE</small><div style="font-size:17px;font-weight:700">${d.overall_average===null?'Pending':esc(d.overall_average)+'%'}</div></div>
   <div style="padding:11px;background:#fff;border:1px solid #e1e9e3;border-radius:7px"><small style="color:#64748b;font-weight:700">OVERALL GRADE</small><div style="font-size:17px;font-weight:700">${d.overall_grade?esc(d.overall_grade):'Pending'}</div></div>
  </div>
 </section>
 <section style="display:grid;grid-template-columns:1fr;gap:12px;margin-top:16px">
  <div style="padding:14px 16px;border:1px solid #d8e3dc;border-left:4px solid #176b45;border-radius:7px;background:#fff">
   <h3 style="margin:0 0 7px;color:#176b45;font-size:12px;letter-spacing:.04em">CLASS TEACHER'S COMMENT</h3>
   <p style="margin:0;color:#263548;font-size:13px;white-space:pre-wrap;overflow-wrap:anywhere">${d.class_teacher_comment?esc(d.class_teacher_comment):'No class teacher comment has been added.'}</p>
  </div>
  <div style="padding:14px 16px;border:1px solid #d8e3dc;border-left:4px solid #176b45;border-radius:7px;background:#fff">
   <h3 style="margin:0 0 7px;color:#176b45;font-size:12px;letter-spacing:.04em">PRINCIPAL'S COMMENT</h3>
   <p style="margin:0;color:#263548;font-size:13px;white-space:pre-wrap;overflow-wrap:anywhere">${d.principal_comment?esc(d.principal_comment):'Pending completion of all registered subject results.'}</p>
  </div>
 </section>
 <p style="font-size:11px;color:#64736a;margin-top:18px;text-align:center">Official administrator copy · Published results only.</p>
</div>`;
 $('adminResultCompleteness').textContent=d.results_complete?`All ${d.registered_subject_count} registered subjects have published results.`:`${d.results.length} of ${d.registered_subject_count} registered subjects have published results. Overall summary is withheld until all are published.`;
 $('adminStudentResultPanel').scrollIntoView({behavior:'smooth',block:'start'});
 }catch(e){$('adminStudentResultDocument').textContent=e.message;}
};
$('adminResultSearchForm').onsubmit=e=>{e.preventDefault();searchAdminStudents();};
$('adminResultSession').onchange=()=>{if($('adminResultSearch').value.trim().length>=2)searchAdminStudents();};
$('adminResultTerm').onchange=()=>{if($('adminResultSearch').value.trim().length>=2)searchAdminStudents();};
$('adminResultPrint').onclick=()=>{const node=$('adminResultPrintable');if(!node)return;const w=window.open('','_blank','width=900,height=700');if(!w)return alert('Allow pop-ups to print or save as PDF.');w.document.write('<!doctype html><html><head><title>EDGEMONT INTERNATIONAL SCHOOL Student Result</title><style>body{font-family:Arial;padding:28px;color:#17251d}table{width:100%;border-collapse:collapse}th,td{border:1px solid #dce5df;padding:9px;text-align:left}th{background:#eaf1ed}img{display:block;object-fit:contain}@page{size:A4;margin:15mm}</style></head><body>'+node.outerHTML+'</body></html>');w.document.close();w.onload=()=>{w.focus();w.print();};};
$('adminResultPng').onclick=()=>{
 const node=$('adminResultPrintable');if(!node)return;
 const canvas=document.createElement('canvas'),width=1100,pad=44;
 const lines=node.innerText.split('\\n').filter(Boolean);
 canvas.width=width;canvas.height=Math.max(900,lines.length*42+300);
 const ctx=canvas.getContext('2d');
 ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);
 ctx.fillStyle='#176b45';ctx.textAlign='center';ctx.font='bold 30px Arial';
 ctx.fillText('EDGEMONT INTERNATIONAL SCHOOL',width/2,72);
 ctx.fillStyle='#17251d';ctx.font='bold 22px Arial';ctx.fillText('STUDENT ACADEMIC RESULT',width/2,112);
 ctx.textAlign='left';ctx.font='18px Arial';let y=165;
 for(const line of lines){let value=line.trim();while(value.length>105){ctx.fillText(value.slice(0,105),pad,y);value=value.slice(105);y+=30;}ctx.fillText(value,pad,y);y+=34;}
 canvas.toBlob(blob=>{if(!blob)return alert('Unable to create PNG.');const url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download='edgemont-student-result.png';link.click();URL.revokeObjectURL(url);},'image/png');
};

async function init(){
  try{
    await Promise.all([loadLookups(),loadTeachers()]);
    await refreshAssignmentSubjects();
    await Promise.all([loadDashboard(),loadStudents(),loadAssignments(),loadSubjects(),loadSessions(),loadResults(),loadClassTeacherAssignments()]);
  }catch(e){$('sm').textContent='Dashboard loading error: '+e.message;console.error(e);}
}
init();

async function loadClassTeacherAssignments(){
 const d=await API.req('/api/admin/class-teachers');
 $('classTeacherAssignments').innerHTML=table(['Teacher','Class','Department','Session','Action'],d.assignments.map(x=>[
 esc(x.surname+' '+x.first_name),esc(x.class_level),esc(x.department||'—'),esc(x.session_name),
 `<button type="button" class="btn light small" onclick="removeClassTeacher(${Number(x.id)})">Remove</button>`
 ]));
}
window.removeClassTeacher=async id=>{
 if(!confirm('Remove this class teacher assignment?'))return;
 try{await API.req('/api/admin/class-teachers/'+id,{method:'DELETE'});await loadClassTeacherAssignments();}
 catch(e){$('classTeacherAdminMessage').textContent=e.message;}
};
$('classTeacherForm').onsubmit=async e=>{
 e.preventDefault();
 try{
 const d=await API.req('/api/admin/class-teachers',{method:'POST',body:JSON.stringify(Object.fromEntries(new FormData(e.target)))});
 $('classTeacherAdminMessage').textContent=d.message;
 await loadClassTeacherAssignments();
 }catch(x){$('classTeacherAdminMessage').textContent=x.message;}
};


// Class-specific subject allocation controls.
async function loadClassSubjectSessions(){
  const d=await API.req('/api/admin/lookups');
  $('classSubjectSession').innerHTML=(d.sessions||[]).map(x=>`<option value="${Number(x.id)}">${esc(x.session_name)}${Number(x.is_active)?' (Active)':''}</option>`).join('');
  const active=(d.sessions||[]).find(x=>Number(x.is_active));
  if(active) $('classSubjectSession').value=String(active.id);
}
async function loadClassSubjectChoices(){
  const classLevel=$('classSubjectLevel').value;syncDepartmentControl($('classSubjectLevel'),$('classSubjectDepartment'));const params=new URLSearchParams({session_id:$('classSubjectSession').value,class_level:classLevel,department:classLevel.startsWith('JSS')?'':$('classSubjectDepartment').value});
  const d=await API.req('/api/admin/class-subjects?'+params);
  $('classSubjectMeta').textContent=`Current students in this group: ${d.enrollment_count}. Select the subjects this group should take.`;
  $('classSubjectChoices').innerHTML=(d.available||[]).map(x=>`<label class="checkline"><input type="checkbox" class="class-subject-choice" value="${Number(x.id)}" ${d.selected.includes(Number(x.id))?'checked':''}> ${esc(x.subject_name)} ${Number(x.is_compulsory)?'(Department compulsory)':''}</label>`).join('')||'No active subjects are available for this class.';
  $('classSubjectMessage').textContent='';
}
$('loadClassSubjects').onclick=()=>loadClassSubjectChoices().catch(e=>$('classSubjectMessage').textContent=e.message);
$('saveClassSubjects').onclick=async()=>{
  const subject_ids=[...document.querySelectorAll('.class-subject-choice:checked')].map(x=>Number(x.value));
  const body={session_id:Number($('classSubjectSession').value),class_level:$('classSubjectLevel').value,department:$('classSubjectLevel').value.startsWith('JSS')?'':$('classSubjectDepartment').value,subject_ids};
  if(!confirm('Save this class subject list? Existing scores, grades, comments and publication records will not be changed.'))return;
  try{
    const d=await API.req('/api/admin/class-subjects',{method:'PUT',body:JSON.stringify(body)});
    $('classSubjectMessage').textContent=d.message;
    await loadClassSubjectChoices();
  }catch(e){$('classSubjectMessage').textContent=e.message;}
};
$('classSubjectLevel').onchange=()=>loadClassSubjectChoices().catch(e=>$('classSubjectMessage').textContent=e.message);
$('classSubjectDepartment').onchange=()=>loadClassSubjectChoices().catch(e=>$('classSubjectMessage').textContent=e.message);
$('classSubjectSession').onchange=()=>loadClassSubjectChoices().catch(e=>$('classSubjectMessage').textContent=e.message);
$('classTeacherForm').elements.class_level.onchange=()=>syncDepartmentControl($('classTeacherForm').elements.class_level,$('classTeacherDepartment'));
$('bf').elements.class_level.onchange=()=>syncDepartmentControl($('bf').elements.class_level,$('bf').elements.department);
syncDepartmentControl($('classTeacherForm').elements.class_level,$('classTeacherDepartment'));
syncDepartmentControl($('bf').elements.class_level,$('bf').elements.department);

$('financeOfficerForm').onsubmit=async e=>{
  e.preventDefault();
  const form=e.target, message=$('financeOfficerMessage');
  try{
    const data=Object.fromEntries(new FormData(form));
    const result=await API.req('/api/admin/finance-officers',{method:'POST',body:JSON.stringify(data)});
    message.textContent=result.message;
    form.reset();
  }catch(error){message.textContent=error.message;}
};
