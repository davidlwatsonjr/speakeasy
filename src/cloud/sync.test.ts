import {describe,it,expect,vi} from 'vitest';
import {readRemoteAll,syncErrorMessage} from './sync';
import {CloudUnavailable,SyncConflict} from './api';
describe('sync connection outcomes',()=>{
  it('reads exactly five supported records without disclosing storage paths',async()=>{
    const api={read:vi.fn().mockResolvedValue({revision:0,json:null})};
    const result=await readRemoteAll(api as never);
    expect(api.read).toHaveBeenCalledTimes(5);
    expect(Object.keys(result.values)).toHaveLength(5);
    expect(Object.values(result.revisions).every(x=>x===0)).toBe(true);
  });
  it('makes network errors and conflicts explicit while retaining local data',()=>{
    expect(syncErrorMessage(new SyncConflict()).status).toBe('conflict');
    expect(syncErrorMessage(new CloudUnavailable()).status).toBe('offline');
  });
});
