import {cloudApi,SyncConflict,CloudUnavailable} from './api';
import {
  CLOUD_KEYS,emptySnapshot,readSnapshot,applySnapshot,reconcile,
  parseBaseline,guestBackupKey,localAccountKey,isValidSnapshot,
  type CloudKey,type Snapshot,type SyncBaseline
} from './snapshot';
export const ACTIVE_ACCOUNT_KEY='speakeasy:cloud:active';
const LOCAL_PENDING='speakeasy:cloud:last-conflict';
export interface CloudState {status:'synced'|'offline'|'conflict';message:string;lastSync?:string}
function loadBaseline(uid:string):SyncBaseline|null{
  return parseBaseline(localStorage.getItem(localAccountKey(uid)),uid);
}
function saveBaseline(uid:string,value:SyncBaseline){
  localStorage.setItem(localAccountKey(uid),JSON.stringify(value));
}
function saveGuest(){
  // Guest data is private to this browser. It is never transmitted by default.
  localStorage.setItem(guestBackupKey(),JSON.stringify(readSnapshot()));
}
export function restoreGuest(){
  const raw=localStorage.getItem(guestBackupKey());
  let snapshot=emptySnapshot();
  try{if(raw){const value=JSON.parse(raw) as Snapshot;if(isValidSnapshot(value))snapshot=value;}}catch{}
  // Do not leave the signed-in account's study data in the guest namespace.
  applySnapshot(snapshot);
  localStorage.removeItem(ACTIVE_ACCOUNT_KEY);
}
export function activatedAccount(uid:string):boolean{
  return localStorage.getItem(ACTIVE_ACCOUNT_KEY)===uid&&loadBaseline(uid)!==null;
}
export async function readRemoteAll(api:ReturnType<typeof cloudApi>){
  const entries=await Promise.all(CLOUD_KEYS.map(async key=>({key,...await api.read(key)})));
  const values=emptySnapshot();
  const revisions={} as Record<CloudKey,number>;
  for(const entry of entries){values[entry.key]=entry.json;revisions[entry.key]=entry.revision;}
  return {values,revisions};
}
/** Deliberate first sync choice: never silently reconcile unrelated guest and
 * account data or merge by e-mail. The previous guest snapshot is preserved. */
export async function activateAccount(uid:string,api:ReturnType<typeof cloudApi>,choice:'download'|'upload'){
  const remote=await readRemoteAll(api);
  const local=readSnapshot();
  saveGuest();
  const values=emptySnapshot(),revisions={...remote.revisions};
  for(const key of CLOUD_KEYS){
    if(choice==='download'){
      values[key]=remote.values[key];
    }else{
      values[key]=local[key];
      if(local[key]===remote.values[key])continue;
      revisions[key]=await api.write(key,revisions[key],local[key]);
    }
  }
  const baseline={uid,values,revisions};
  saveBaseline(uid,baseline);
  localStorage.setItem(ACTIVE_ACCOUNT_KEY,uid);
  localStorage.removeItem(LOCAL_PENDING);
  if(choice==='download')applySnapshot(values);
}
export async function syncAccount(uid:string,api:ReturnType<typeof cloudApi>):Promise<CloudState>{
  const baseline=loadBaseline(uid);
  if(!baseline||!activatedAccount(uid))throw new Error('Choose account progress before syncing.');
  const remote=await readRemoteAll(api);
  const local=readSnapshot();
  const actions=CLOUD_KEYS.map(key=>({
    key,kind:reconcile(local[key],baseline.values[key],remote.values[key])
  }));
  if(actions.some(a=>a.kind==='conflict')){
    const conflicted=actions.filter(a=>a.kind==='conflict').map(a=>a.key);
    localStorage.setItem(LOCAL_PENDING,JSON.stringify(conflicted));
    return {status:'conflict',message:'Progress changed on two devices. Choose which copy to keep.'};
  }
  let downloaded=false;
  const values={...baseline.values},revisions={...remote.revisions};
  for(const {key,kind} of actions){
    if(kind==='upload'){
      revisions[key]=await api.write(key,remote.revisions[key],local[key]);
      values[key]=local[key];
    }else{
      values[key]=remote.values[key];
      if(kind==='download'){downloaded=true;}
    }
  }
  saveBaseline(uid,{uid,values,revisions});
  localStorage.removeItem(LOCAL_PENDING);
  if(downloaded)applySnapshot(values);
  return {status:'synced',message:downloaded?'Newer cloud progress downloaded.':'All progress synced.',lastSync:new Date().toISOString()};
}
export async function replaceCloud(uid:string,api:ReturnType<typeof cloudApi>){
  // Explicit destructive resolution. A remote change after read is rejected
  // by the backend's compare-and-swap, never silently overwritten.
  const remote=await readRemoteAll(api);
  const local=readSnapshot();
  const revisions={...remote.revisions};
  for(const key of CLOUD_KEYS)if(local[key]!==remote.values[key])
    revisions[key]=await api.write(key,revisions[key],local[key]);
  saveBaseline(uid,{uid,values:local,revisions});
  localStorage.removeItem(LOCAL_PENDING);
}
export async function replaceLocal(uid:string,api:ReturnType<typeof cloudApi>){
  const remote=await readRemoteAll(api);
  const current=readSnapshot();
  localStorage.setItem('speakeasy:cloud:backup:'+uid+':'+Date.now(),JSON.stringify(current));
  applySnapshot(remote.values);
  saveBaseline(uid,{uid,values:remote.values,revisions:remote.revisions});
  localStorage.removeItem(LOCAL_PENDING);
}
export function syncErrorMessage(error:unknown):CloudState{
  if(error instanceof SyncConflict)return {status:'conflict',message:'This save changed on another device. Review before retrying.'};
  if(error instanceof CloudUnavailable)return {status:'offline',message:'Unable to reach cloud sync. Your local progress is still saved.'};
  return {status:'offline',message:'Could not sync. Local progress remains saved.'};
}
export function localCopyExists(){return CLOUD_KEYS.some(key=>readSnapshot()[key]!==null)}
export const accountCacheKey=(uid:string)=>'speakeasy:cloud:cached:'+uid;
export function cacheAccountData(uid:string){
  localStorage.setItem(accountCacheKey(uid),JSON.stringify(readSnapshot()));
}
export function canRestoreAccount(uid:string){
  try{
    const raw=localStorage.getItem(accountCacheKey(uid));
    return Boolean(raw&&loadBaseline(uid)&&isValidSnapshot(JSON.parse(raw) as Snapshot));
  }catch{return false}
}
export function restoreAccountData(uid:string){
  if(!canRestoreAccount(uid))throw new Error('No saved account session found.');
  const snapshot=JSON.parse(localStorage.getItem(accountCacheKey(uid))!) as Snapshot;
  saveGuest();
  applySnapshot(snapshot);
  localStorage.setItem(ACTIVE_ACCOUNT_KEY,uid);
}
export function localBackupKeyFor(uid:string){return localAccountKey(uid)}
