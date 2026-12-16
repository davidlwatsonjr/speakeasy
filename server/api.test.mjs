import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHandler,SUPPORTED_KEYS} from './api.mjs';

async function request(handler,method,path,{token='u1',origin='https://speakeasy.davidlwatsonjr.com',body}={}){
  const headers={origin,...(token?{authorization:'Bearer '+token}:{})};
  let status=0,responseHeaders={},responseBody='';
  async function* chunks(){if(body!==undefined)yield Buffer.from(JSON.stringify(body));}
  const req={method,url:path,headers,[Symbol.asyncIterator]:chunks};
  const res={
    setHeader(key,value){responseHeaders[key]=value},
    writeHead(code,more={}){status=code;Object.assign(responseHeaders,more)},
    end(str=''){responseBody=str}
  };
  await handler(req,res);
  return {status,body:responseBody?JSON.parse(responseBody):null,headers:responseHeaders};
}
function fixture(){
  const docs=new Map();
  const store={
    readAll:async(uid,keys)=>Object.fromEntries(keys.map(key=>[key,docs.get(uid+':'+key)||null])),
    read:async(uid,key)=>docs.get(uid+':'+key)||null,
    compareAndSwap:async(uid,key,baseRevision,value)=>{
      const id=uid+':'+key,current=docs.get(id),revision=current?.revision??0;
      if(baseRevision!==revision)return {conflict:true,revision};
      const record={revision:revision+1,updatedAt:'2026-12-12',deleted:value===null,...(value?{value}:{})};
      docs.set(id,record);return record;
    }
  };
  return createHandler({verify:async token=>token==='invalid'?null:token,store});
}
const payload=(key)=>({baseRevision:0,value:{schemaVersion:1,storageKey:key,json:'{"lesson":3}'}});
test('allowlisted keys and exact origin',async()=>{
  const handler=fixture();
  assert.equal(SUPPORTED_KEYS.has('guided-asl'),true);
  assert.equal((await request(handler,'GET','/v1/progress/../../arcade')).status,404);
  assert.equal((await request(handler,'GET','/v1/progress/guided-asl',{origin:'https://evil.example'})).status,403);
  assert.equal((await request(handler,'GET','/v1/progress/guided-asl',{token:null})).status,401);
  assert.equal((await request(handler,'GET','/healthz',{token:null})).status,200);
});
test('per-UID isolation, stale conflicts and tombstones',async()=>{
  const handler=fixture(),path='/v1/progress/guided-asl';
  assert.equal((await request(handler,'PUT',path,{body:payload('guided-asl')})).status,200);
  assert.equal((await request(handler,'GET',path)).body.value.json,'{"lesson":3}');
  assert.equal((await request(handler,'GET',path,{token:'u2'})).status,404);
  assert.equal((await request(handler,'PUT',path,{body:payload('guided-asl')})).status,409);
  assert.equal((await request(handler,'DELETE',path,{body:{baseRevision:1}})).status,200);
  const tombstone=await request(handler,'GET',path);
  assert.equal(tombstone.status,200);
  assert.equal(tombstone.body.deleted,true);
  assert.equal(tombstone.body.revision,2);
  assert.equal((await request(handler,'PUT',path,{body:payload('guided-asl')})).status,409);
});
test('reject malformed values, unsupported key and unauthenticated writes',async()=>{
  const handler=fixture(),path='/v1/progress/morse-training';
  assert.equal((await request(handler,'PUT',path,{body:{...payload('morse-training'),baseRevision:-1}})).status,400);
  assert.equal((await request(handler,'PUT',path,{body:payload('profile')})).status,400);
  assert.equal((await request(handler,'PUT',path,{body:{baseRevision:0,value:{schemaVersion:1,storageKey:'morse-training',json:'nope'}}})).status,400);
  assert.equal((await request(handler,'PUT',path,{token:null,body:payload('morse-training')})).status,401);
});

test('batch progress reads require a token and isolate records by UID',async()=>{
  const handler=fixture();
  assert.equal((await request(handler,'GET','/v1/progress',{token:null})).status,401);
  await request(handler,'PUT','/v1/progress/guided-asl',{body:payload('guided-asl')});
  const own=await request(handler,'GET','/v1/progress');
  const other=await request(handler,'GET','/v1/progress',{token:'u2'});
  assert.equal(own.status,200);
  assert.deepEqual(Object.keys(own.body),[...SUPPORTED_KEYS]);
  assert.equal(own.body['guided-asl'].value.json,'{"lesson":3}');
  assert.ok(Object.values(other.body).every(value=>value===null));
});
