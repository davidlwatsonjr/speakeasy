import {type CloudKey,serializeProgress} from './snapshot';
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
  async function request(key:CloudKey,method:'GET'|'PUT'|'DELETE',body?:object):Promise<Response>{
    try{return await fetch(new URL('/v1/progress/'+key,url),{
      method,headers:{Authorization:'Bearer '+await token(),...(body?{'Content-Type':'application/json'}:{})},
      ...(body?{body:JSON.stringify(body)}:{}),
      signal:AbortSignal.timeout(20000),
      cache:'no-store'
    })}catch{throw new CloudUnavailable()}
  }
  return {
    async read(key:CloudKey):Promise<RemoteState>{
      const response=await request(key,'GET');
      if(response.status===404)return {revision:0,json:null};
      if(!response.ok)throw new CloudUnavailable();
      const record=await response.json() as RemoteRecord;
      if(record.deleted&&Number.isSafeInteger(record.revision))return {revision:record.revision,json:null};
      if(!Number.isSafeInteger(record.revision)||record.value?.storageKey!==key
        ||record.value?.schemaVersion!==1||typeof record.value?.json!=='string')throw new CloudUnavailable();
      try{JSON.parse(record.value!.json)}catch{throw new CloudUnavailable()}
      return {revision:record.revision,json:record.value!.json};
    },
    async write(key:CloudKey,revision:number,json:string|null):Promise<number>{
      const response=await request(key,json===null?'DELETE':'PUT',json===null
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
