import {beforeEach,describe,it,expect,vi} from 'vitest';
import {
  activateAccount,activatedAccount,cacheAccountData,canRestoreAccount,
  readRemoteAll,replaceCloud,replaceLocal,restoreAccountData,restoreGuest,
  syncAccount,syncErrorMessage
} from './sync';
import {CLOUD_RECORDS,CLOUD_KEYS} from './snapshot';
import {CloudUnavailable,SyncConflict} from './api';
import type {cloudApi} from './api';

const records=():Record<(typeof CLOUD_KEYS)[number],{revision:number;json:string|null}>=>
  Object.fromEntries(CLOUD_KEYS.map(key=>[key,{revision:0,json:null as string|null}])) as Record<(typeof CLOUD_KEYS)[number],{revision:number;json:string|null}>;
function fakeApi(){
  const data=records();
  const api={
    read:vi.fn(async(key:(typeof CLOUD_KEYS)[number])=>({...data[key]})),
    write:vi.fn(async(key:(typeof CLOUD_KEYS)[number],revision:number,json:string|null)=>{
      if(data[key].revision!==revision)throw new SyncConflict();
      data[key]={revision:revision+1,json};
      return data[key].revision;
    })
  };
  return {api:api as unknown as ReturnType<typeof cloudApi>,data};
}
beforeEach(()=>{
  const memory=new Map<string,string>();
  vi.stubGlobal('localStorage',{
    getItem:(key:string)=>memory.get(key)??null,
    setItem:(key:string,value:string)=>{memory.set(key,value)},
    removeItem:(key:string)=>{memory.delete(key)}
  });
});

describe('local-first, account-isolated synchronization',()=>{
  it('reads only approved records and has safe network failure messages',async()=>{
    const {api}=fakeApi();
    const result=await readRemoteAll(api);
    expect(Object.keys(result.values)).toHaveLength(5);
    expect(Object.values(result.revisions).every(x=>x===0)).toBe(true);
    expect(syncErrorMessage(new SyncConflict()).status).toBe('conflict');
    expect(syncErrorMessage(new CloudUnavailable()).status).toBe('offline');
  });
  it('uploads guest progress only after opt-in, then uploads and downloads changed data',async()=>{
    const {api,data}=fakeApi();
    const key=CLOUD_RECORDS['guided-asl'];
    localStorage.setItem(key,'{"lessonIndex":1}');
    expect(data['guided-asl'].json).toBeNull();
    await activateAccount('user-one',api,'upload');
    expect(activatedAccount('user-one')).toBe(true);
    expect(data['guided-asl'].json).toBe('{"lessonIndex":1}');
    localStorage.setItem(key,'{"lessonIndex":2}');
    expect((await syncAccount('user-one',api)).status).toBe('synced');
    expect(data['guided-asl'].json).toBe('{"lessonIndex":2}');
    await api.write('guided-asl',data['guided-asl'].revision,'{"lessonIndex":3}');
    const status=await syncAccount('user-one',api);
    expect(status.status).toBe('synced');
    expect(status.message).toContain('downloaded');
    expect(localStorage.getItem(key)).toBe('{"lessonIndex":3}');
  });
  it('stops when two devices changed the same record and does not overwrite either side',async()=>{
    const {api,data}=fakeApi();
    const key=CLOUD_RECORDS['guided-braille'];
    localStorage.setItem(key,'{"lessonIndex":1}');
    await activateAccount('u1',api,'upload');
    await api.write('guided-braille',data['guided-braille'].revision,'{"lessonIndex":3}');
    localStorage.setItem(key,'{"lessonIndex":2}');
    expect((await syncAccount('u1',api)).status).toBe('conflict');
    expect(data['guided-braille'].json).toBe('{"lessonIndex":3}');
    expect(localStorage.getItem(key)).toBe('{"lessonIndex":2}');
    await replaceLocal('u1',api);
    expect(localStorage.getItem(key)).toBe('{"lessonIndex":3}');
  });
  it('keeps local guest state separate and restores account changes after sign out',async()=>{
    const {api}=fakeApi();
    const key=CLOUD_RECORDS.profile;
    localStorage.setItem(key,'{"course":"asl"}');
    await activateAccount('u2',api,'upload');
    localStorage.setItem(key,'{"course":"morse"}');
    cacheAccountData('u2');
    restoreGuest();
    expect(activatedAccount('u2')).toBe(false);
    expect(localStorage.getItem(key)).toBe('{"course":"asl"}');
    expect(canRestoreAccount('u2')).toBe(true);
    restoreAccountData('u2');
    expect(activatedAccount('u2')).toBe(true);
    expect(localStorage.getItem(key)).toBe('{"course":"morse"}');
  });
  it('requires an explicit keep-device action for destructive conflict resolution',async()=>{
    const {api,data}=fakeApi();
    const key=CLOUD_RECORDS.profile;
    localStorage.setItem(key,'{"course":"asl"}');
    await activateAccount('u3',api,'upload');
    await api.write('profile',data.profile.revision,'{"course":"braille"}');
    localStorage.setItem(key,'{"course":"morse"}');
    expect((await syncAccount('u3',api)).status).toBe('conflict');
    await replaceCloud('u3',api);
    expect(data.profile.json).toBe('{"course":"morse"}');
    expect((await syncAccount('u3',api)).status).toBe('synced');
  });
});
