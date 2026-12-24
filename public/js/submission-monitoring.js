(function(){
 const $=id=>document.getElementById(id);
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const termName=v=>({1:'First Term',2:'Second Term',3:'Third Term'}[v]||v);
 let reportData={teacherProgress:[],studentCoverage:[],comments:[],commentsAvailable:false};
 function renderTable(headers,rows){
  if(!rows.length)return '<p class="muted">No records found for this selection.</p>';
  return '<table><thead><tr>'+headers.map(x=>'<th>'+x+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(x=>'<td>'+x+'</td>').join('')+'</tr>').join('')+'</tbody></table>';
 }
 function renderReports(){
  const selected=$('monitorTeacher').value;
  const teacherRows=(reportData.teacherProgress||[]).filter(x=>!selected||String(x.staff_id)===selected);
  const coverageRows=(reportData.studentCoverage||[]).filter(x=>!selected||String(x.assigned_teacher_id)===selected);
  $('teacherProgress').innerHTML=renderTable(['Teacher','Class / Department','Subject','Expected','Submitted+','Draft','Missing','Progress'],teacherRows.map(x=>{
   const pct=x.expected_count?Math.round(100*Number(x.submitted_count)/Number(x.expected_count)):0;
   return [esc(x.teacher_name)+'<br><small>'+esc(x.staff_no)+'</small>',esc(x.class_level)+' / '+esc(x.department),esc(x.subject_name),x.expected_count,x.submitted_count,x.draft_count,x.missing_count,pct+'%'];
  }));
  $('studentCoverage').innerHTML=renderTable(['Student','Class','Subject','Assigned teacher','Result status'],coverageRows.map(x=>[
   esc(x.student_name)+'<br><small>'+esc(x.admission_no)+'</small>',esc(x.class_level)+' / '+esc(x.department),esc(x.subject_name),esc((x.teacher_name||'').trim()||'Not assigned'),esc(x.coverage_status)
  ]));
  $('classCommentCoverage').innerHTML=reportData.commentsAvailable?renderTable(['Student','Class / Department','Class teacher','Comment status','Comment'],(reportData.comments||[]).map(x=>[
   esc(x.student_name)+'<br><small>'+esc(x.admission_no)+'</small>',esc(x.class_level)+' / '+esc(x.department||'General'),esc(x.class_teacher||'Not assigned'),esc(x.comment_status),esc(x.comment_text||'—')
  ])):'<p class="muted">Class teacher comments are not available because the comments table has not been installed.</p>';
 }
 async function ensureSessionOptions(){
  const select=$('monitorSession');
  if(!select)throw new Error('Academic session selector was not found.');
  if(select.options.length&&select.value)return select.value;
  select.innerHTML='<option value="">Loading academic sessions…</option>';
  const lookups=await API.req('/api/admin/lookups');
  const sessions=Array.isArray(lookups.sessions)?lookups.sessions:[];
  if(!sessions.length){select.innerHTML='<option value="">No academic sessions available</option>';throw new Error('No academic sessions were returned by the portal.');}
  select.innerHTML=sessions.map(s=>'<option value="'+esc(s.id)+'">'+esc(s.session_name)+(Number(s.is_active)===1?' (Active)':'')+'</option>').join('');
  const active=sessions.find(s=>Number(s.is_active)===1);
  select.value=String((active||sessions[0]).id);
  return select.value;
 }
 async function load(){
  const msg=$('monitorMessage');msg.textContent='Loading academic sessions…';
  try{
   const session=await ensureSessionOptions(),term=$('monitorTerm').value;
   msg.textContent='Loading monitoring data…';
   const d=await API.req('/api/admin/submission-monitoring?session_id='+encodeURIComponent(session)+'&term_id='+encodeURIComponent(term));
   reportData=d;
   const select=$('monitorTeacher'),previous=select.value;
   const teachers=[...new Map((d.teacherProgress||[]).map(x=>[String(x.staff_id),{id:x.staff_id,name:x.teacher_name,staffNo:x.staff_no}])).values()].sort((a,b)=>a.name.localeCompare(b.name));
   select.innerHTML='<option value="">All teachers</option>'+teachers.map(t=>'<option value="'+esc(t.id)+'">'+esc(t.name)+' ('+esc(t.staffNo)+')</option>').join('');
   if(teachers.some(t=>String(t.id)===previous))select.value=previous;
   renderReports();msg.textContent='Updated for '+termName(term)+'.';
  }catch(e){msg.textContent=e.message||'Unable to load monitoring data.';console.error('Submission monitoring load failed:',e);}
 }
 document.addEventListener('DOMContentLoaded',()=>{
  const btn=$('refreshMonitoring');if(btn)btn.addEventListener('click',load);
  const session=$('monitorSession');if(session)session.addEventListener('change',load);
  const term=$('monitorTerm');if(term)term.addEventListener('change',load);
  const teacher=$('monitorTeacher');if(teacher)teacher.addEventListener('change',renderReports);
 });
 window.loadSubmissionMonitoring=load;
})();