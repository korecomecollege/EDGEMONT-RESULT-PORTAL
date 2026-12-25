document.getElementById('f').onsubmit=async e=>{
  e.preventDefault();
  const form=e.currentTarget;
  const message=document.getElementById('m');
  const button=form.querySelector('button[type="submit"],button:not([type])');
  if(button){button.disabled=true;button.textContent='Signing in…';}
  message.textContent='';
  try{
    const credentials=Object.fromEntries(new FormData(form));
    credentials.username=String(credentials.username||'').trim();
    const d=await API.req('/api/auth/login',{
      method:'POST',
      body:JSON.stringify(credentials)
    });
    const destinations={
      Admin:'/admin.html',
      Teacher:'/teacher.html',
      Student:'/student.html'
    };
    const destination=destinations[d.user?.role];
    if(!destination||!d.token){
      throw Error('This account does not have portal access. Contact the school administrator.');
    }
    sessionStorage.setItem('kt',d.token);
    sessionStorage.setItem('kr',d.user.role);
    location.href=destination;
  }catch(x){
    sessionStorage.removeItem('kt');
    sessionStorage.removeItem('kr');
    message.textContent=x.message||'Unable to sign in. Please try again.';
  }finally{
    if(button){button.disabled=false;button.textContent='Sign in';}
  }
};
