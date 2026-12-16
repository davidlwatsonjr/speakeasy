import {createServer} from 'node:http';

export const SUPPORTED_KEYS=new Set([
  'profile','morse-training','morse-timing','guided-asl','guided-braille'
]);
export const MAX_BYTES=60*1024;
const ORIGIN='https://speakeasy.davidlwatsonjr.com';
const safeJson=async(request,maxBytes=MAX_BYTES)=>{
  let bytes=0,fragments=[];
  for await(const fragment of request){
    bytes+=fragment.length;
    if(bytes>maxBytes){const error=new Error('payload_too_large');error.status=413;throw error;}
    fragments.push(fragment);
  }
  try{return JSON.parse(Buffer.concat(fragments).toString('utf8'))}
  catch{const error=new Error('invalid_json');error.status=400;throw error;}
};
const send=(res,status,data,headers={})=>{
  res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store',...headers});
  res.end(JSON.stringify(data));
};
function error(res,status,code){send(res,status,{error:code})}
export function createHandler({verify,store,origin=ORIGIN,limit=MAX_BYTES}){
  return async(req,res)=>{
    const source=req.headers.origin;
    if(source===origin){
      res.setHeader('Access-Control-Allow-Origin',origin);
      res.setHeader('Vary','Origin');
      res.setHeader('Access-Control-Allow-Headers','Authorization, Content-Type');
      res.setHeader('Access-Control-Allow-Methods','GET,PUT,DELETE,OPTIONS');
    }else if(source){
      error(res,403,'origin_not_allowed');return;
    }
    if(req.method==='OPTIONS'){res.writeHead(204);res.end();return;}
    if(req.url==='/healthz'&&req.method==='GET'){send(res,200,{ok:true});return;}
    const path=new URL(req.url||'/', 'https://local.invalid').pathname;
    const batchRead=req.method==='GET'&&path==='/v1/progress';
    const match=/^\/v1\/progress\/([a-z-]+)$/.exec(path);
    if(!batchRead&&(!match||!SUPPORTED_KEYS.has(match[1])||!['GET','PUT','DELETE'].includes(req.method))){
      error(res,404,'not_found');return;
    }
    const auth=req.headers.authorization||'';
    if(!/^Bearer [^\s]+$/.test(auth)){error(res,401,'invalid_token');return;}
    let uid;
    try{uid=await verify(auth.slice(7));if(typeof uid!=='string'||!uid){error(res,401,'invalid_token');return;}}
    catch(e){
      if(['auth/insufficient-permission','auth/internal-error','auth/project-not-found','app/invalid-credential','app/network-error'].includes(e?.code)){
        console.error(JSON.stringify({severity:'ERROR',message:'Firebase token verification unavailable',code:e.code}));
        error(res,503,'temporarily_unavailable');return;
      }
      error(res,401,'invalid_token');return;
    }
    try{
      if(batchRead){
        send(res,200,await store.readAll(uid,[...SUPPORTED_KEYS]));return;
      }
      const key=match[1];
      if(req.method==='GET'){
        const current=await store.read(uid,key);
        if(!current){error(res,404,'not_found');return;}
        send(res,200,current);return;
      }
      const body=await safeJson(req,limit);
      if(!Number.isSafeInteger(body?.baseRevision)||body.baseRevision<0){
        error(res,400,'invalid_revision');return;
      }
      if(req.method==='PUT'){
        if(!body.value||typeof body.value!=='object'||Array.isArray(body.value)
          ||body.value.schemaVersion!==1||body.value.storageKey!==key
          ||typeof body.value.json!=='string'){
          error(res,400,'invalid_value');return;
        }
        try{JSON.parse(body.value.json)}
        catch{error(res,400,'invalid_value');return;}
        if(Buffer.byteLength(JSON.stringify(body.value),'utf8')>limit){
          error(res,413,'payload_too_large');return;
        }
      }
      const result=await store.compareAndSwap(uid,key,body.baseRevision,req.method==='DELETE'?null:body.value);
      if(result.conflict){send(res,409,{error:'revision_conflict',revision:result.revision});return;}
      send(res,200,{revision:result.revision,updatedAt:result.updatedAt,deleted:result.deleted});
    }catch(e){
      if(e?.status){error(res,e.status,e.message);return;}
      const code=Number.isInteger(e?.code)?e.code:undefined;
      console.error(JSON.stringify({severity:'ERROR',message:'Firestore progress operation failed',method:req.method,code}));
      // Never return tokens, stack traces, Firestore errors, or payloads.
      error(res,503,'temporarily_unavailable');
    }
  };
}
export function serve(handler,port=Number(process.env.PORT)||8080){
  const server=createServer(handler);
  server.listen(port,'0.0.0.0');
  return server;
}
