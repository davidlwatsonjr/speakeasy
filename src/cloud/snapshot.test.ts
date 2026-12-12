import {describe,it,expect} from 'vitest';
import {CLOUD_KEYS,CLOUD_RECORDS,emptySnapshot,readSnapshot,applySnapshot,
  initialBaseline,parseBaseline,reconcile,serializeProgress,isPopulated} from './snapshot';
describe('cloud sync snapshot',()=>{
  it('only includes known domain keys and preserves missing values',()=>{
    const store=new Map<string,string>([['secret','private'],[CLOUD_RECORDS.profile,'{"course":"morse"}']]);
    const storage={
      getItem:(key:string)=>store.get(key)??null,
      setItem:(key:string,value:string)=>{store.set(key,value)},
      removeItem:(key:string)=>{store.delete(key)}
    };
    const snap=readSnapshot(storage);
    expect(CLOUD_KEYS).toHaveLength(5);
    expect(snap.profile).toBe('{"course":"morse"}');
    expect(snap['guided-asl']).toBeNull();
    applySnapshot({...snap,profile:null},storage);
    expect(store.get('secret')).toBe('private');
    expect(store.has(CLOUD_RECORDS.profile)).toBe(false);
    expect(isPopulated(snap)).toBe(true);
  });
  it('reconciles per-record changes without blind overwrites',()=>{
    expect(reconcile('A','A','B')).toBe('download');
    expect(reconcile('B','A','A')).toBe('upload');
    expect(reconcile('B','A','C')).toBe('conflict');
    expect(reconcile(null,null,null)).toBe('current');
    expect(reconcile('B','A','B')).toBe('current');
  });
  it('rejects corrupt baselines, wrong users and invalid JSON',()=>{
    const b=initialBaseline('uid1');
    expect(parseBaseline(JSON.stringify(b),'uid1')).toEqual(b);
    expect(parseBaseline(JSON.stringify(b),'uid2')).toBeNull();
    expect(parseBaseline(JSON.stringify({...b,revisions:{...b.revisions,profile:-1}}),'uid1')).toBeNull();
    expect(parseBaseline('bad','uid1')).toBeNull();
    expect(serializeProgress('guided-braille','{"lessonIndex":3}').storageKey).toBe('guided-braille');
    expect(()=>serializeProgress('profile','oops')).toThrow();
    expect(isPopulated(emptySnapshot())).toBe(false);
  });
});
