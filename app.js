const express=require('express'),path=require('path'),helmet=require('helmet'),cors=require('cors'),rateLimit=require('express-rate-limit');
const app=express();

// Vercel runs Express behind its reverse proxy. Trust the immediate proxy so
// express-rate-limit can safely read the forwarded client IP address.
app.set('trust proxy', 1);

app.use(helmet({contentSecurityPolicy:false}));
app.use(cors());
app.use(express.json({limit:'1mb'}));
app.use('/api/auth/login',rateLimit({windowMs:15*60*1000,limit:30,standardHeaders:true,legacyHeaders:false}));
app.use('/api/public/result-check',rateLimit({windowMs:15*60*1000,limit:10,standardHeaders:true,legacyHeaders:false,message:{success:false,message:'Too many PIN attempts. Try again later.'}}));
app.get('/api/health',async(q,s)=>{
  try{
    await require('./config/db').query('SELECT 1');
    s.json({success:true,service:'Edgemont Result Portal',database:'connected'});
  }catch(e){
    console.error('Health check failed:',e.message);
    s.status(503).json({success:false,service:'Edgemont Result Portal',database:'unavailable'});
  }
});
app.use('/api',require('./routes/api'));
app.use(express.static(path.join(__dirname,'public')));
app.get('/',(q,s)=>s.sendFile(path.join(__dirname,'public/index.html')));
app.use((q,s)=>q.path.startsWith('/api/')?s.status(404).json({success:false,message:'API route not found'}):s.status(404).sendFile(path.join(__dirname,'public/404.html')));
app.use((e,q,s,n)=>{console.error(e);s.status(500).json({success:false,message:'Server error'});});
module.exports=app;
