document.getElementById('f').onsubmit=async e=>{e.preventDefault();let m=document.getElementById('m');try{let d=await API.req('/api/auth/login',{method:'POST',body:JSON.stringify(Object.fromEntries(new FormData(e.target)))});sessionStorage.setItem('kt',d.token);sessionStorage.setItem('kr',d.user.role);if(d.user.role==='Admin'){
  location.href='/admin.html';
}else if(d.user.role==='FinanceOfficer'){
  location.href='/finance.html';
}else if(d.user.role==='Teacher'){
  location.href='/teacher.html';
}else{
  m.textContent='Access denied. Contact the administrator.';
  sessionStorage.removeItem('kt');
  sessionStorage.removeItem('kr');
}}catch(x){m.textContent=x.message;}};
