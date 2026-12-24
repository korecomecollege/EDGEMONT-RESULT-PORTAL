API.guard('Student');
const $=id=>document.getElementById(id);
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let firstLoad=true;
async function loadResults(){
  const params=new URLSearchParams();
  if($('studentSession').value)params.set('session_id',$('studentSession').value);
  params.set('term_id',$('studentTerm').value||'1');
  const d=await API.req('/api/student/results?'+params);
  $('studentName').textContent=[d.student.surname,d.student.first_name,d.student.other_names].filter(Boolean).join(' ');
  $('studentDetails').textContent=`${d.student.admission_no} · ${d.student.class_level} ${d.student.department} · ${d.student.session_name}`;
  if(firstLoad){
    $('studentSession').innerHTML=d.sessions.map(x=>`<option value="${x.id}">${esc(x.session_name)}</option>`).join('');
    $('studentSession').value=String(d.session_id);firstLoad=false;
  }
  $('registeredSubjects').innerHTML=(d.subjects||[]).map(x=>`<span class="subject-chip">${esc(x.subject_name)}</span>`).join(' ')||'<span class="muted">No subjects are registered for this session.</span>';
  $('studentMessage').textContent=d.results.length?'Published result':'No published results are available for this session and term yet.';
  $('results').innerHTML=d.results.length
    ? `<section id="studentResultPrintable" style="background:#fff;color:#17251d;padding:22px;border:1px solid #dce5df;border-radius:10px">
        <header style="display:flex;align-items:center;justify-content:center;gap:16px;text-align:left;border-bottom:2px solid #176b45;padding-bottom:14px;margin-bottom:16px">
          <img src="/images/korecome-logo.png" alt="KORECOME Comprehensive College logo" style="width:78px;height:78px;object-fit:contain">
          <div><h2 style="margin:0;color:#176b45">KORECOME COMPREHENSIVE COLLEGE</h2><p style="margin:5px 0 0">69, Celestial Road, General Bus Stop, LASU/ISHERI Road, Igando, Lagos State.</p><p style="margin:3px 0 0">Email: korecomecollege@gmail.com</p><p style="margin:5px 0 0">STUDENT ACADEMIC RESULT</p></div>
        </header>
        <p><b>Student:</b> ${esc([d.student.surname,d.student.first_name,d.student.other_names].filter(Boolean).join(' '))} &nbsp; <b>Admission No.:</b> ${esc(d.student.admission_no)}</p>
        <p><b>Class:</b> ${esc(d.student.class_level)} ${esc(d.student.department)} &nbsp; <b>Session:</b> ${esc(d.student.session_name)} &nbsp; <b>Term:</b> ${esc($('studentTerm').selectedOptions[0]?.textContent||'')}</p>
        <table><thead><tr><th>Subject</th><th>CA</th><th>Exam</th><th>Total</th><th>Grade</th></tr></thead><tbody>
        ${d.results.map(x=>`<tr><td>${esc(x.subject_name)}</td><td>${esc(x.ca_score)}</td><td>${esc(x.exam_score)}</td><td>${esc(x.total_score)}</td><td>${esc(x.grade)}</td></tr>`).join('')}
        </tbody></table>
        <section style="margin-top:20px;padding:16px;border:1px solid #d8e3dc;border-radius:9px;background:#f5f9f6"><h3 style="margin:0 0 12px;color:#176b45;font-size:15px">OVERALL PERFORMANCE</h3><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(125px,1fr));gap:10px"><div style="padding:11px;background:#fff;border:1px solid #e1e9e3;border-radius:7px"><small style="color:#64748b;font-weight:700">TOTAL SCORE</small><div style="font-size:17px;font-weight:700">${d.overall_total===null?'Pending':esc(d.overall_total)}</div></div><div style="padding:11px;background:#fff;border:1px solid #e1e9e3;border-radius:7px"><small style="color:#64748b;font-weight:700">AVERAGE</small><div style="font-size:17px;font-weight:700">${d.overall_average===null?'Pending':esc(d.overall_average)+'%'}</div></div><div style="padding:11px;background:#fff;border:1px solid #e1e9e3;border-radius:7px"><small style="color:#64748b;font-weight:700">OVERALL GRADE</small><div style="font-size:17px;font-weight:700">${d.overall_grade?esc(d.overall_grade):'Pending'}</div></div></div></section><section style="display:grid;grid-template-columns:1fr;gap:12px;margin-top:16px"><div style="padding:14px 16px;border:1px solid #d8e3dc;border-left:4px solid #176b45;border-radius:7px;background:#fff"><h3 style="margin:0 0 7px;color:#176b45;font-size:12px;letter-spacing:.04em">CLASS TEACHER'S COMMENT</h3><p style="margin:0;color:#263548;font-size:13px;white-space:pre-wrap;overflow-wrap:anywhere">${esc(d.class_teacher_comment || 'No class teacher comment has been added.')}</p></div><div style="padding:14px 16px;border:1px solid #d8e3dc;border-left:4px solid #176b45;border-radius:7px;background:#fff"><h3 style="margin:0 0 7px;color:#176b45;font-size:12px;letter-spacing:.04em">PRINCIPAL'S COMMENT</h3><p style="margin:0;color:#263548;font-size:13px;white-space:pre-wrap;overflow-wrap:anywhere">${esc(d.principal_comment || 'Pending completion of all registered subject results.')}</p></div></section>
        <p style="font-size:11px;color:#64736a;margin-top:18px">Official student copy · KORECOME Comprehensive College</p>
      </section>`
    :'<p>No published results yet. Contact the school if you believe a result should be available.</p>';
}
$('resultFilters').onsubmit=async e=>{e.preventDefault();try{await loadResults();}catch(x){$('studentMessage').textContent=x.message;}};
(async()=>{try{await loadResults();}catch(e){$('studentMessage').textContent=e.message;$('results').textContent='Unable to load student results.';}})();
