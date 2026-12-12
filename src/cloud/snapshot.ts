/** Small, explicitly supported local learning stores. Never upload arbitrary localStorage. */
export const CLOUD_RECORDS={
  profile:'speakeasy:state:v1',
  'morse-training':'speakeasy:morse-training:v1',
  'morse-timing':'speakeasy:morse-timing:v1',
  'guided-asl':'speakeasy:guided:asl:v1',
  'guided-braille':'speakeasy:guided:braille:v1'
} as const;
export type CloudKey=keyof typeof CLOUD_RECORDS;
export const CLOUD_KEYS=Object.keys(CLOUD_RECORDS) as CloudKey[];
export type Snapshot=Record<CloudKey,string|null>;
export function emptySnapshot():Snapshot{
  return {profile:null,'morse-training':null,'morse-timing':null,'guided-asl':null,'guided-braille':null};
}
export function readSnapshot(storage:Pick<Storage,'getItem'>=localStorage):Snapshot {
  const result=emptySnapshot();
  for(const key of CLOUD_KEYS)result[key]=storage.getItem(CLOUD_RECORDS[key]);
  return result;
}
export function applySnapshot(snapshot:Snapshot,storage:Pick<Storage,'setItem'|'removeItem'>=localStorage){
  for(const key of CLOUD_KEYS){
    const value=snapshot[key];
    if(value===null)storage.removeItem(CLOUD_RECORDS[key]);
    else storage.setItem(CLOUD_RECORDS[key],value);
  }
}
export function isPopulated(snapshot:Snapshot){
  return CLOUD_KEYS.some(key=>snapshot[key]!==null);
}
export function isValidSnapshot(snapshot:Snapshot):boolean{
  return CLOUD_KEYS.every(key=>snapshot[key]===null||typeof snapshot[key]==='string');
}
export type Change='upload'|'download'|'current'|'conflict';
export function reconcile(
  local:string|null,
  baseline:string|null,
  remote:string|null
):Change{
  if(local===remote)return 'current';
  if(local===baseline)return 'download';
  if(remote===baseline)return 'upload';
  return 'conflict';
}
export interface SyncBaseline {uid:string;revisions:Record<CloudKey,number>;values:Snapshot}
export function initialBaseline(uid:string):SyncBaseline{
  return {uid,revisions:Object.fromEntries(CLOUD_KEYS.map(key=>[key,0])) as Record<CloudKey,number>,values:emptySnapshot()};
}
export function localAccountKey(uid:string):string{return 'speakeasy:cloud:account:'+uid}
export function guestBackupKey():string{return 'speakeasy:cloud:guest:v1'}
export function parseBaseline(raw:string|null,uid:string):SyncBaseline|null{
  if(!raw)return null;
  try{
    const value=JSON.parse(raw) as SyncBaseline;
    if(value.uid!==uid||!value.values||!value.revisions)return null;
    if(!isValidSnapshot(value.values)||!CLOUD_KEYS.every(key=>Number.isSafeInteger(value.revisions[key])&&value.revisions[key]>=0))return null;
    return value;
  }catch{return null;}
}
export function serializeProgress(key:CloudKey,json:string):{schemaVersion:1;storageKey:CloudKey;json:string}{
  JSON.parse(json);
  return {schemaVersion:1,storageKey:key,json};
}
