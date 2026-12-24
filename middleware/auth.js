const jwt=require('jsonwebtoken');
function auth(q,s,n){const h=q.headers.authorization||'',t=h.startsWith('Bearer ')?h.slice(7):null;if(!t)return s.status(401).json({success:false,message:'Sign in required'});try{q.user=jwt.verify(t,process.env.JWT_SECRET);n();}catch{return s.status(401).json({success:false,message:'Session expired'});}}
const roles=(...r)=>(q,s,n)=>r.includes(q.user?.role)?n():s.status(403).json({success:false,message:'Permission denied'});
module.exports={auth,roles};
