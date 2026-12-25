const role=sessionStorage.getItem('kr');
if(!API.token()||role!=='Admin')location.href='/login.html';
const $=id=>document.getElementById(id);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const naira=v=>'₦'+Number(v||0).toLocaleString('en-NG',{minimumFractionDigits:2,maximumFractionDigits:2});
const dateToday=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Lagos',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
$('paidAt').value=(()=>{const d=new Date();const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Lagos',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(d);const v=Object.fromEntries(parts.map(p=>[p.type,p.value]));return v.year+'-'+v.month+'-'+v.day+'T'+v.hour+':'+v.minute;})();
const methodSelect=$('paymentForm').elements.payment_method;
function updateTransferFields(){const transfer=methodSelect.value==='Transfer';$('paymentForm').elements.bank_name.required=transfer;$('paymentForm').elements.bank_transaction_reference.required=transfer;}
methodSelect.addEventListener('change',updateTransferFields);
$('logout').onclick=$('logoutTop').onclick=()=>API.logout();
function showSection(which){const overview=which==='overview';$('overviewSection').hidden=!overview;$('accountsSection').hidden=overview;$('pageTitle').textContent=overview?'Finance overview':'Student accounts';$('navOverview').classList.toggle('active',overview);$('navAccounts').classList.toggle('active',!overview);}
$('navOverview').onclick=$('mobileOverview').onclick=()=>showSection('overview');$('navAccounts').onclick=$('mobileAccounts').onclick=()=>showSection('accounts');
async function loadDashboard(){
 const d=await API.req('/api/finance/dashboard');
 $('dailyTotal').textContent=naira(d.daily_total);$('dailyCount').textContent=d.transaction_count+' confirmed transactions';
 $('cashTotal').textContent=naira(d.methods.Cash);$('transferTotal').textContent=naira(d.methods.Transfer);$('posTotal').textContent=naira(d.methods.POS);
 $('cashCount').textContent=(d.method_counts.Cash||0)+' transactions';$('transferCount').textContent=(d.method_counts.Transfer||0)+' transactions';$('posCount').textContent=(d.method_counts.POS||0)+' transactions';
 $('collectionDate').textContent='Transaction date: '+d.date+' (Africa/Lagos). Total confirmed collections across all methods.';
}
$('refreshDashboard').onclick=()=>loadDashboard().catch(e=>alert(e.message));
async function searchStudents(){
 const query=$('studentSearch').value.trim();if(query.length<2){$('studentResults').textContent='Enter at least two characters.';return;}
 const d=await API.req('/api/finance/students?search='+encodeURIComponent(query));
 if(!d.students.length){$('studentResults').textContent='No active student account found.';return;}
 $('studentResults').innerHTML='<table><thead><tr><th>Admission No.</th><th>Student</th><th>Class</th><th>Session</th><th>Billed</th><th>Received</th><th>Balance</th><th></th></tr></thead><tbody>'+d.students.map(x=>'<tr><td>'+esc(x.admission_no)+'</td><td>'+esc([x.surname,x.first_name,x.other_names].filter(Boolean).join(' '))+'</td><td>'+esc(x.class_level+' '+(x.department||''))+'</td><td>'+esc(x.session_name)+'</td><td>'+naira(x.billed)+'</td><td>'+naira(x.paid)+'</td><td>'+naira(x.balance)+'</td><td><button class="btn small open-account" data-enrollment="'+Number(x.enrollment_id)+'" data-student="'+Number(x.student_id)+'">Open account</button></td></tr>').join('')+'</tbody></table>';
 document.querySelectorAll('.open-account').forEach(b=>b.onclick=()=>loadAccount(Number(b.dataset.enrollment)));
}
$('searchStudents').onclick=()=>searchStudents().catch(e=>$('studentResults').textContent=e.message);
$('studentSearch').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();searchStudents().catch(x=>$('studentResults').textContent=x.message);}});
let currentAccount=null;
async function loadAccount(enrollmentId){
 const d=await API.req('/api/finance/accounts/'+enrollmentId);currentAccount=d;
 const st=d.student,name=[st.surname,st.first_name,st.other_names].filter(Boolean).join(' ');
 $('accountPanel').hidden=false;$('accountName').textContent=name;$('accountMeta').textContent=st.admission_no+' · '+st.class_level+(st.department?' · '+st.department:'')+' · '+st.session_name;
 $('accountBalance').textContent=naira(d.balance);$('accountBilled').textContent=naira(d.billed);$('accountPaid').textContent=naira(d.paid);
 $('paymentForm').elements.student_id.value=st.student_id;$('paymentForm').elements.enrollment_id.value=st.enrollment_id;
 $('paymentHistory').innerHTML=d.payments.length?'<table><thead><tr><th>Payment ref.</th><th>Date &amp; time</th><th>Method</th><th>Bank</th><th>Bank reference</th><th>Amount</th><th>Status</th><th>Receipt</th></tr></thead><tbody>'+d.payments.map(p=>'<tr><td>'+esc(p.payment_number)+'</td><td>'+esc(String(p.paid_at||p.paid_date).replace('T',' ').slice(0,16))+'</td><td>'+esc(p.payment_method)+'</td><td>'+esc(p.bank_name||'—')+'</td><td>'+esc(p.bank_transaction_reference||'—')+'</td><td>'+naira(p.amount)+'</td><td>'+esc(p.status)+'</td><td>'+(p.status==='Confirmed'?'<button class="btn light small print-receipt" data-id="'+Number(p.id)+'">Print receipt</button>':'—')+'</td></tr>').join('')+'</tbody></table>':'<p class="muted">No payment records for this enrollment.</p>';
 document.querySelectorAll('.print-receipt').forEach(b=>b.onclick=()=>printReceipt(Number(b.dataset.id)));
 $('billHistory').innerHTML=d.bills.length?'<table><thead><tr><th>Bill No.</th><th>Issue date</th><th>Due date</th><th>Status</th><th>Total</th></tr></thead><tbody>'+d.bills.map(b=>'<tr><td>'+esc(b.bill_number)+'</td><td>'+esc(b.issue_date||'—')+'</td><td>'+esc(b.due_date||'—')+'</td><td>'+esc(b.status)+'</td><td>'+naira(b.total)+'</td></tr>').join('')+'</tbody></table>':'<p class="muted">No bills have been issued to this student yet.</p>';
 $('accountPanel').scrollIntoView({behavior:'smooth',block:'start'});
}
async function printReceipt(paymentId){
 const d=await API.req('/api/finance/receipts/'+paymentId),r=d.receipt;
 const name=[r.surname,r.first_name,r.other_names].filter(Boolean).join(' ');
 const w=window.open('','_blank','width=800,height=700');if(!w){alert('Allow pop-ups to print the receipt.');return;}
 w.document.write('<!doctype html><html><head><title>Payment receipt '+esc(r.receipt_number)+'</title><style>body{font-family:Arial,sans-serif;color:#20332a;padding:35px}.receipt{max-width:680px;margin:auto;border:1px solid #dce5df;padding:28px;border-radius:12px}h1{color:#123f2f;text-align:center;font-size:22px}.muted{color:#68776e;text-align:center}.line{display:flex;justify-content:space-between;gap:20px;padding:12px 0;border-bottom:1px solid #e4e8df}.amount{font-size:25px;font-weight:bold;color:#123f2f}.foot{text-align:center;margin-top:24px;color:#68776e;font-size:12px}@media print{body{padding:0}}</style></head><body><article class="receipt"><h1>EDGEMONT INTERNATIONAL SCHOOL</h1><p class="muted">OFFICIAL PAYMENT RECEIPT</p><div class="line"><b>Receipt No.</b><span>'+esc(r.receipt_number)+'</span></div><div class="line"><b>Payment Reference</b><span>'+esc(r.payment_number)+'</span></div><div class="line"><b>Student</b><span>'+esc(name)+'</span></div><div class="line"><b>Admission No.</b><span>'+esc(r.admission_no)+'</span></div><div class="line"><b>Class</b><span>'+esc(r.class_level+' '+(r.department||''))+'</span></div><div class="line"><b>Academic Session</b><span>'+esc(r.session_name)+'</span></div><div class="line"><b>Transaction Date &amp; Time</b><span>'+esc(String(r.paid_at||r.paid_date).replace('T',' ').slice(0,16))+'</span></div><div class="line"><b>Payment Method</b><span>'+esc(r.payment_method)+'</span></div><div class="line"><b>Bank</b><span>'+esc(r.bank_name||'—')+'</span></div><div class="line"><b>Bank Reference</b><span>'+esc(r.bank_transaction_reference||'—')+'</span></div><div class="line"><b>Amount Received</b><span class="amount">'+naira(r.amount)+'</span></div><div class="line"><b>Narration</b><span>'+esc(r.narration||'—')+'</span></div><p class="foot">Payment recorded by the school. Thank you.</p></article><script>window.onload=()=>window.print()<\/script></body></html>');
 w.document.close();
}
$('paymentForm').onsubmit=async e=>{
 e.preventDefault();const f=e.target,body=Object.fromEntries(new FormData(f));body.student_id=Number(body.student_id);body.enrollment_id=Number(body.enrollment_id);body.amount=Number(body.amount);
 if(!confirm('Confirm that this payment has been received and verified?'))return;
 try{const d=await API.req('/api/finance/payments',{method:'POST',body:JSON.stringify(body)});
 $('paymentMessage').textContent='Payment saved. Reference: '+d.payment_number+' · Receipt: '+d.receipt_number;
 f.elements.amount.value='';f.elements.payment_method.value='';f.elements.bank_name.value='';f.elements.bank_transaction_reference.value='';f.elements.narration.value='';updateTransferFields();
 await Promise.all([loadAccount(body.enrollment_id),loadDashboard()]);await printReceipt(d.payment_id);
 }catch(x){$('paymentMessage').textContent=x.message;}
};
loadDashboard().catch(e=>{$('collectionDate').textContent=e.message;});
