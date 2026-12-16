import {CLOUD_KEYS,type CloudKey,serializeProgress} from './snapshot';
export interface RemoteRecord {
  revision:number;updatedAt:string;deleted?:boolean;
  value?:{schemaVersion:1;storageKey:CloudKey;json:string}
}
export interface RemoteState {revision:number;json:string|null}
export class SyncConflict extends Error{constructor(){super('Progress was changed on another device.')}} 
export class CloudUnavailable extends Error{constructor(){super('Cloud sync is currently unavailable. Local learning remains saved.')}} 
export function cloudApi(base:string,token:()=>Promise<string>){
  const url=new URL(base);
  if(url.protocol!=='https:'&&url.hostname!=='localhost')throw new Error('Sync requires HTTPS.');
  async function request(path:string,method:'GET'|'PUT'|'DELETE',body?:object):Promise<Response>{
    try{return await fetch(new URL(path,url),{
      method,headers:{Authorization:'Bearer '+await token(),...(body?{'Content-Type':'application/json'}:{})},
      ...(body?{body:JSON.stringify(body)}:{}),
      signal:AbortSignal.timeout(20000),
      cache:'no-store'
    })}catch{throw new CloudUnavailable()}
  }
  function decode(key:CloudKey,record:RemoteRecord|null):RemoteState{
    if(record===null)return {revision:0,json:null};
    if(!record||!Number.isSafeInteger(record.revision))throw new CloudUnavailable();
    if(record.deleted)return {revision:record.revision,json:null};
    if(record.value?.storageKey!==key||record.value?.schemaVersion!==1||typeof record.value?.json!=='string')throw new CloudUnavailable();
    try{JSON.parse(record.value.json)}catch{throw new CloudUnavailable();}
    return {revision:record.revision,json:record.value.json};
  }
  function recordPath(key:CloudKey){return '/v1/progress/'+key;}
  async function read(key:CloudKey):Promise<RemoteState>{
    const response=await request(recordPath(key),'GET');
    if(response.status===404)return decode(key,null);
    if(!response.ok)throw new CloudUnavailable();
    return decode(key,await response.json() as RemoteRecord);
  }
  return {
    read,
    async readAll():Promise<Record<CloudKey,RemoteState>>{
      const response=await request('/v1/progress','GET');
      // Pages and Cloud Run can deploy in either order.
      if(response.status===404){
        const entries=await Promise.all(CLOUD_KEYS.map(async key=>[key,await read(key)] as const));
        return Object.fromEntries(entries) as Record<CloudKey,RemoteState>;
      }
      if(!response.ok)throw new CloudUnavailable();
      const records=await response.json() as Record<CloudKey,RemoteRecord|null>;
      if(!records||typeof records!=='object')throw new CloudUnavailable();
      return Object.fromEntries(CLOUD_KEYS.map(key=>[key,decode(key,records[key])])) as Record<CloudKey,RemoteState>;
    },
    async write(key:CloudKey,revision:number,json:string|null):Promise<number>{
      const response=await request(recordPath(key),json===null?'DELETE':'PUT',json===null
        ?{baseRevision:revision}
        :{baseRevision:revision,value:serializeProgress(key,json)});
      if(response.status===409)throw new SyncConflict();
      if(!response.ok)throw new CloudUnavailable();
      const next=await response.json() as {revision:number};
      if(!Number.isSafeInteger(next.revision)||next.revision<=revision)throw new CloudUnavailable();
      return next.revision;
    }
  };
}
