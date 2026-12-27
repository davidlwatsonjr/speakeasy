import {describe,expect,it,vi} from 'vitest';
import {dailyStatus,defaultDaily,recordDailyReview,reviewQueue,readDaily,reminderDue,calendarReminder} from './dailyPractice';
import {rateCard,readPreferences,reviewCards,storageKey} from './storage';
const day=(d:number,h=12)=>new Date(2026,11,d,h);
describe('daily symbol practice',()=>{
  it('prioritizes overdue weak letters over unseen letters and excludes already-reviewed letters',()=>{
    const now=day(20);
    const p=rateCard({},'braille:X',false,day(19).getTime());
    const daily=recordDailyReview(defaultDaily,'braille:A',now);
    const queue=reviewQueue(['braille'],p,daily,now);
    expect(queue[0].card.id).toBe('braille:X');
    expect(queue.some(x=>x.card.id==='braille:A')).toBe(false);
  });
  it('lengthens spaced intervals only when due and resets after an error',()=>{
    let p=rateCard({},'morse:A',true,day(15).getTime());
    expect(p['morse:A'].intervalDays).toBe(1);
    p=rateCard(p,'morse:A',true,day(15,15).getTime());
    expect(p['morse:A'].intervalDays).toBe(1);
    p=rateCard(p,'morse:A',true,day(16,16).getTime());
    expect(p['morse:A'].intervalDays).toBe(3);
    expect(rateCard(p,'morse:A',false,day(17).getTime())['morse:A'].intervalDays).toBe(1);
  });
  it('counts distinct cards once per local day and keeps completed streaks across goal changes',()=>{
    let d={...defaultDaily,goal:5};
    for(const date of [20,21]){
      for(const letter of 'ABCDE')d=recordDailyReview(d,'asl:'+letter,day(date));
      d=recordDailyReview(d,'asl:A',day(date));
      expect(dailyStatus(d,day(date)).count).toBe(5);
    }
    d={...d,goal:10};
    expect(dailyStatus(d,day(22))).toMatchObject({goal:10,count:0,streak:2,complete:false});
    expect(dailyStatus(d,day(23)).streak).toBe(0);
    expect(readDaily(JSON.parse(JSON.stringify(d)))).toEqual(d);
  });
  it('uses local midnight, balances selected courses and excludes unvalidated ASL motion',()=>{
    const d=recordDailyReview(defaultDaily,'asl:A',day(20,23));
    expect(dailyStatus(d,day(21,0)).count).toBe(0);
    const q=reviewQueue(['asl','morse'],{},d,day(20));
    expect(q[0].course).toBe('morse');
    expect(q.filter(x=>x.course==='asl').some(x=>['J','Z'].includes(x.card.label))).toBe(false);
  });
  it('migrates an existing profile without losing mastery and preserves repeated-letter ratings',()=>{
    const legacy={course:'morse',selectedCourses:['morse'],progress:{'morse:A':{seen:3,correct:2,again:1,last:day(15).getTime(),mastered:true}},starred:['morse:A'],sessions:[]};
    vi.stubGlobal('localStorage',{getItem:(key:string)=>key===storageKey?JSON.stringify(legacy):null});
    try{
      const p=readPreferences();
      expect(p.progress).toEqual(legacy.progress);
      expect(p.starred).toEqual(legacy.starred);
      expect(p.daily).toEqual(defaultDaily);
      const updated=reviewCards(p,['morse:A','morse:A'],true,day(20));
      expect(updated.progress['morse:A'].seen).toBe(5);
      expect(dailyStatus(updated.daily,day(20)).count).toBe(1);
    }finally{vi.unstubAllGlobals();}
  });
  it('reminders are optional, honor local time, dismissal and goal completion',()=>{
    expect(reminderDue(defaultDaily,day(20))).toBe(false);
    const d={...defaultDaily,reminderTime:'09:00'};
    expect(reminderDue(d,day(20,8))).toBe(false);
    expect(reminderDue(d,day(20,9))).toBe(true);
    expect(reminderDue({...d,dismissedDate:'2026-12-20'},day(20))).toBe(false);
    let done={...d,goal:5};
    for(const letter of 'ABCDE')done=recordDailyReview(done,'morse:'+letter,day(20));
    expect(reminderDue(done,day(20))).toBe(false);
    const ics=calendarReminder('09:00',day(20,12));
    expect(ics).toContain('DTSTART:20261221T090000');
    expect(ics).toContain('RRULE:FREQ=DAILY');
    expect(ics).toContain('BEGIN:VALARM');
  });
});
