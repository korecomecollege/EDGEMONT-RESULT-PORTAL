const role=sessionStorage.getItem('kr');
if(!API.token()||role!=='Admin')location.href='/login.html';
const $=id=>document.getElementById(id);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const naira=v=>'₦'+Number(v||0).toLocaleString('en-NG',{minimumFractionDigits:2,maximumFractionDigits:2});
const dateToday=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Lagos',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
$('paidDate').value=dateToday();
$('logout').onclick=$('logoutTop').onclick=()=>API.logout();
function showSection(which){const overview=which==='overview',accounts=which==='accounts';$('overviewSection').hidden=!overview;$('accountsSection').hidden=!accounts;$('setupSection').hidden=which!=='setup';$('pageTitle').textContent=overview?'Finance overview':accounts?'Student accounts':'Fee setup';$('navOverview').classList.toggle('active',overview);$('navAccounts').classList.toggle('active',accounts);$('navSetup').classList.toggle('active',which==='setup');if(which==='setup')loadFeeSetup().catch(e=>alert(e.message));}
$('navOverview').onclick=$('mobileOverview').onclick=()=>showSection('overview');$('navAccounts').onclick=$('mobileAccounts').onclick=()=>showSection('accounts');$('navSetup').onclick=()=>showSection('setup');
async function loadFeeSetup(){
 const [cats,fees,lookups]=await Promise.all([API.req('/api/finance/categories'),API.req('/api/finance/fee-structures'),API.req('/api/admin/lookups')]);
 $('categoryList').innerHTML=cats.categories.length?'<table><thead><tr><th>Code</th><th>Category</th><th>Description</th><th>Status</th></tr></thead><tbody>'+cats.categories.map(c=>'<tr><td>'+esc(c.code)+'</td><td>'+esc(c.name)+'</td><td>'+esc(c.description||'—')+'</td><td>'+(Number(c.is_active)?'Active':'Inactive')+'</td></tr>').join('')+'</tbody></table>':'<p class="muted">No fee categories yet.</p>';
 $('feeCategory').innerHTML='<option value="">Select fee category</option>'+cats.categories.filter(c=>Number(c.is_active)).map(c=>'<option value="'+Number(c.id)+'">'+esc(c.name)+' ('+esc(c.code)+')</option>').join('');
 const old=$('feeSession').value;$('feeSession').innerHTML='<option value="">Select academic session</option>'+lookups.sessions.map(s=>'<option value="'+Number(s.id)+'">'+esc(s.session_name)+(Number(s.is_active)?' (Active)':'')+'</option>').join('');
 if(old&&lookups.sessions.some(s=>String(s.id)===old))$('feeSession').value=old;else{const active=lookups.sessions.find(s=>Number(s.is_active));if(active)$('feeSession').value=String(active.id);}
 $('feeStructureList').innerHTML=fees.fee_structures.length?'<table><thead><tr><th>Session</th><th>Term</th><th>Class</th><th>Department</th><th>Fee</th><th>Amount</th><th>Due date</th></tr></thead><tbody>'+fees.fee_structures.map(x=>'<tr><td>'+esc(x.session_name)+'</td><td>'+esc(x.term_name)+'</td><td>'+esc(x.class_level)+'</td><td>'+esc(x.department||'All')+'</td><td>'+esc(x.category_name)+'</td><td>'+naira(x.amount)+'</td><td>'+esc(x.due_date||'—')+'</td></tr>').join('')+'</tbody></table>':'<p class="muted">No fee structures configured.</p>';
}
$('feeClass').onchange=()=>{const junior=$('feeClass').value.startsWith('JSS');$('feeDepartmentWrap').hidden=junior;if(junior)$('feeDepartment').value='';};
$('categoryForm').onsubmit=async e=>{e.preventDefault();const f=e.target;try{const d=await API.req('/api/finance/categories',{method:'POST',body:JSON.stringify(Object.fromEntries(new FormData(f)))});$('categoryMessage').textContent=d.message;f.reset();await loadFeeSetup();}catch(x){$('categoryMessage').textContent=x.message;}};
$('feeStructureForm').onsubmit=async e=>{e.preventDefault();const f=e.target,body=Object.fromEntries(new FormData(f));body.session_id=Number(body.session_id);body.term_id=Number(body.term_id);body.fee_category_id=Number(body.fee_category_id);body.department=body.department||null;body.amount=Number(body.amount);try{const d=await API.req('/api/finance/fee-structures',{method:'POST',body:JSON.stringify(body)});$('feeStructureMessage').textContent=d.message;const keepSession=body.session_id;f.reset();$('feeSession').value=String(keepSession);$('feeDepartmentWrap').hidden=false;await loadFeeSetup();}catch(x){$('feeStructureMessage').textContent=x.message;}};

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
 $('accountBalance').textContent=naira(d.balance);$('accountBilled').textContent=naira(d.billed);$('accountPaid').textContent=naira(d.paid);$('accountCredit').textContent=naira(d.unapplied_credit);
 $('paymentForm').elements.student_id.value=st.student_id;$('paymentForm').elements.enrollment_id.value=st.enrollment_id;
 $('paymentHistory').innerHTML=d.payments.length?'<table><thead><tr><th>Payment ref.</th><th>Date</th><th>Method</th><th>Amount</th><th>Status</th><th>Actions</th></tr></thead><tbody>'+d.payments.map(p=>'<tr><td>'+esc(p.payment_number)+'</td><td>'+esc(p.paid_date)+'</td><td>'+esc(p.payment_method)+'</td><td>'+naira(p.amount)+'</td><td>'+esc(p.status)+'</td><td>'+(p.receipt_number?'<button class="btn light small print-receipt" data-id="'+Number(p.id)+'">'+(p.status==='Reversed'?'View reversed receipt':'Print receipt')+'</button>':'—')+(p.status==='Confirmed'?' <button class="btn small reverse-payment" data-id="'+Number(p.id)+'">Reverse</button>':'')+'</td></tr>').join('')+'</tbody></table>':'<p class="muted">No payment records for this enrollment.</p>';
 document.querySelectorAll('.print-receipt').forEach(b=>b.onclick=()=>printReceipt(Number(b.dataset.id)));
 document.querySelectorAll('.reverse-payment').forEach(b=>b.onclick=()=>reversePayment(Number(b.dataset.id)));
 $('billHistory').innerHTML=d.bills.length?'<table><thead><tr><th>Bill No.</th><th>Issue date</th><th>Due date</th><th>Status</th><th>Total</th><th>Allocated</th><th>Outstanding</th></tr></thead><tbody>'+d.bills.map(b=>'<tr><td>'+esc(b.bill_number)+'</td><td>'+esc(b.issue_date||'—')+'</td><td>'+esc(b.due_date||'—')+'</td><td>'+esc(b.status)+'</td><td>'+naira(b.total)+'</td><td>'+naira(b.allocated)+'</td><td>'+naira(b.outstanding)+'</td></tr>').join('')+'</tbody></table>':'<p class="muted">No bills have been issued to this student yet.</p>';
 const options=d.bills.flatMap(b=>b.items.map(i=>({id:i.id,label:b.bill_number+' · '+i.description+' · Outstanding '+naira(i.outstanding),outstanding:i.outstanding}))).filter(i=>i.outstanding>0);
 $('adjustmentBillItem').innerHTML='<option value="">Select an outstanding bill item</option>'+options.map(i=>'<option value="'+Number(i.id)+'">'+esc(i.label)+'</option>').join('');
 $('billAdjustmentForm').hidden=!options.length;
 $('adjustmentMessage').textContent=options.length?'Only outstanding bill items can be adjusted.':'No outstanding bill items are available for adjustment.';
 $('adjustmentHistory').innerHTML=d.adjustments.length?'<table><thead><tr><th>Date</th><th>Bill item</th><th>Type</th><th>Amount</th><th>Reason</th></tr></thead><tbody>'+d.adjustments.map(a=>'<tr><td>'+esc(a.created_at)+'</td><td>'+esc((d.bills.find(b=>Number(b.id)===Number(a.bill_id))?.items||[]).find(i=>Number(i.id)===Number(a.bill_item_id))?.description||'Bill item')+'</td><td>'+esc(a.adjustment_type)+'</td><td>'+naira(a.amount)+'</td><td>'+esc(a.reason)+'</td></tr>').join('')+'</tbody></table>':'<p class="muted">No discounts or waivers recorded for this account.</p>';
 $('billMessage').textContent='';
 $('accountPanel').scrollIntoView({behavior:'smooth',block:'start'});
}
async function reversePayment(paymentId){
 const reason=prompt('Enter the reason for reversing this payment (minimum 8 characters). The original record and receipt will be retained.');
 if(reason===null)return;
 if(reason.trim().length<8){alert('Please provide a clear reason of at least 8 characters.');return;}
 if(!confirm('Reverse this confirmed payment? This will remove its value from collection totals and restore any affected bill balances.'))return;
 try{const d=await API.req('/api/finance/payments/'+paymentId+'/reverse',{method:'POST',body:JSON.stringify({reason:reason.trim()})});$('paymentMessage').textContent=d.message;if(currentAccount)await Promise.all([loadAccount(Number(currentAccount.student.enrollment_id)),loadDashboard()]);}
 catch(e){$('paymentMessage').textContent=e.message;}
}

async function printReceipt(paymentId){
 const d=await API.req('/api/finance/receipts/'+paymentId),r=d.receipt;
 const name=[r.surname,r.first_name,r.other_names].filter(Boolean).join(' ');
 const w=window.open('','_blank','width=800,height=700');if(!w){alert('Allow pop-ups to print the receipt.');return;}
 w.document.write('<!doctype html><html><head><title>Payment receipt '+esc(r.receipt_number)+'</title><style>body{font-family:Arial,sans-serif;color:#20332a;padding:35px}.receipt{max-width:680px;margin:auto;border:1px solid #dce5df;padding:28px;border-radius:12px}h1{color:#123f2f;text-align:center;font-size:22px}.muted{color:#68776e;text-align:center}.line{display:flex;justify-content:space-between;gap:20px;padding:12px 0;border-bottom:1px solid #e4e8df}.amount{font-size:25px;font-weight:bold;color:#123f2f}.foot{text-align:center;margin-top:24px;color:#68776e;font-size:12px}@media print{body{padding:0}}</style></head><body><article class="receipt"><h1>EDGEMONT INTERNATIONAL SCHOOL</h1><p class="muted">'+(r.status==='Reversed'?'REVERSED — NOT VALID AS PROOF OF CURRENT PAYMENT':'OFFICIAL PAYMENT RECEIPT')+'</p><div class="line"><b>Receipt No.</b><span>'+esc(r.receipt_number)+'</span></div><div class="line"><b>Payment Reference</b><span>'+esc(r.payment_number)+'</span></div><div class="line"><b>Student</b><span>'+esc(name)+'</span></div><div class="line"><b>Admission No.</b><span>'+esc(r.admission_no)+'</span></div><div class="line"><b>Class</b><span>'+esc(r.class_level+' '+(r.department||''))+'</span></div><div class="line"><b>Academic Session</b><span>'+esc(r.session_name)+'</span></div><div class="line"><b>Transaction Date</b><span>'+esc(r.paid_date)+'</span></div><div class="line"><b>Payment Method</b><span>'+esc(r.payment_method)+'</span></div><div class="line"><b>Amount Received</b><span class="amount">'+naira(r.amount)+'</span></div><div class="line"><b>Narration</b><span>'+esc(r.narration||'—')+'</span></div><p class="foot">Payment recorded by the school. Thank you.</p></article><script>window.onload=()=>window.print()<\/script></body></html>');
 w.document.close();
}
$('billForm').onsubmit=async e=>{
 e.preventDefault();if(!currentAccount)return;
 const body=Object.fromEntries(new FormData(e.target));
 if(!confirm('Generate and issue this student bill using the configured fee structure?'))return;
 try{const d=await API.req('/api/finance/accounts/'+Number(currentAccount.student.enrollment_id)+'/bills',{method:'POST',body:JSON.stringify(body)});
 $('billMessage').textContent='Bill issued: '+d.bill_number+' · Total '+naira(d.total);
 e.target.reset();await loadAccount(Number(currentAccount.student.enrollment_id));
 }catch(x){$('billMessage').textContent=x.message;}
};

$('billAdjustmentForm').onsubmit=async e=>{e.preventDefault();const form=e.target,body=Object.fromEntries(new FormData(form));body.amount=Number(body.amount);body.bill_item_id=Number(body.bill_item_id);if(!body.bill_item_id)return;if(!confirm('Apply this '+body.adjustment_type.toLowerCase()+' of '+naira(body.amount)+' to the selected bill item? This action will be recorded in the financial audit trail.'))return;try{const d=await API.req('/api/finance/bill-items/'+body.bill_item_id+'/adjustments',{method:'POST',body:JSON.stringify(body)});$('adjustmentMessage').textContent=d.message+' New bill total: '+naira(d.bill_total)+'.';form.reset();await loadAccount(Number(currentAccount.student.enrollment_id));await loadDashboard();}catch(x){$('adjustmentMessage').textContent=x.message;}};
$('paymentForm').onsubmit=async e=>{
 e.preventDefault();const f=e.target,body=Object.fromEntries(new FormData(f));body.student_id=Number(body.student_id);body.enrollment_id=Number(body.enrollment_id);body.amount=Number(body.amount);
 if(!confirm('Confirm that this payment has been received and verified?'))return;
 try{const d=await API.req('/api/finance/payments',{method:'POST',body:JSON.stringify(body)});
 $('paymentMessage').textContent='Payment saved. Reference: '+d.payment_number+' · Receipt: '+d.receipt_number;
 f.elements.amount.value='';f.elements.payment_method.value='';f.elements.narration.value='';
 await Promise.all([loadAccount(body.enrollment_id),loadDashboard()]);await printReceipt(d.payment_id);
 }catch(x){$('paymentMessage').textContent=x.message;}
};
loadDashboard().catch(e=>{$('collectionDate').textContent=e.message;});
