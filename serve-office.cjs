const fs=require('node:fs'), https=require('node:https'), path=require('node:path');
const [cert,key]=process.argv.slice(2);
if(!cert||!key)throw Error('Usage: node serve-office.cjs certificate.pem private-key.pem');
const files=new Map([['/taskpane.html','text/html'],['/help.html','text/html'],['/folio-32.png','image/png'],['/folio-64.png','image/png']]);
https.createServer({cert:fs.readFileSync(cert),key:fs.readFileSync(key)},(req,res)=>{
  const route=new URL(req.url,'https://localhost:3443').pathname;
  if(req.method!=='GET'||!files.has(route)){res.writeHead(404).end();return}
  res.writeHead(200,{'Content-Type':files.get(route),'Cache-Control':'no-store','Referrer-Policy':'no-referrer'});
  fs.createReadStream(path.join(__dirname,route.slice(1))).on('error',()=>res.destroy()).pipe(res);
}).listen(3443,'127.0.0.1',()=>console.log('Static Office files at https://localhost:3443/'));

