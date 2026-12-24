require('dotenv').config();
const app=require('./app'),db=require('./config/db');
(async()=>{try{await db.query('SELECT 1');const p=Number(process.env.PORT||3000);app.listen(p,'0.0.0.0',()=>console.log(`EDGEMONT INTERNATIONAL SCHOOL result portal running at http://localhost:${p}`));}catch(e){console.error('Startup failed:',e.message);process.exit(1);}})();
