const db=require('../config/db'),bcrypt=require('bcryptjs'),jwt=require('jsonwebtoken');

exports.login=async(q,s)=>{
  try{
    const username=typeof q.body?.username==='string'?q.body.username.trim():'';
    const password=typeof q.body?.password==='string'?q.body.password:'';
    if(!username||!password){
      return s.status(400).json({success:false,message:'Enter your username and password.'});
    }
    if(!process.env.JWT_SECRET){
      console.error('Login unavailable: JWT_SECRET is not configured.');
      return s.status(503).json({success:false,message:'Login service is temporarily unavailable. Contact the administrator.'});
    }
    const [[u]]=await db.query(
      'SELECT id,username,password_hash,role,staff_id,student_id,status FROM users WHERE username=? LIMIT 1',
      [username]
    );
    if(!u||u.status!=='Active'||!(await bcrypt.compare(password,u.password_hash))){
      return s.status(401).json({success:false,message:'Invalid login details'});
    }
    const token=jwt.sign(
      {id:u.id,username:u.username,role:u.role,staff_id:u.staff_id,student_id:u.student_id},
      process.env.JWT_SECRET,
      {expiresIn:process.env.JWT_EXPIRES_IN||'8h'}
    );
    await db.query('UPDATE users SET last_login=NOW() WHERE id=?',[u.id]);
    return s.json({success:true,token,user:{username:u.username,role:u.role}});
  }catch(e){
    console.error('Login request failed:',e.message);
    return s.status(500).json({success:false,message:'Unable to sign in right now. Please try again or contact the administrator.'});
  }
};

exports.me=(q,s)=>s.json({success:true,user:{id:q.user.id,username:q.user.username,role:q.user.role}});
