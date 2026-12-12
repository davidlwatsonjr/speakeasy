
import {describe,it,expect} from 'vitest';
import {planMorse,timingUnits} from './audio/timing';
import {KOCH_ORDER,TOTAL_LESSONS,lessonCharacters,recordTraining,qualifyKochSession,accuracy,nextPracticeChar,INITIAL_TRAINING_PROGRESS} from './curriculum/lessons';
describe('Farnsworth audio timing',()=>{
  it('preserves element timing while extending spacing',()=>{
    const fast=planMorse('K M',20,20),slow=planMorse('K M',20,5);
    expect(fast.events.map(e=>e.durationMs)).toEqual(slow.events.map(e=>e.durationMs));
    expect(slow.durationMs).toBeGreaterThan(fast.durationMs);
    expect(timingUnits(20,5).dit).toBe(60);
  });
  it('honors standard character rhythms and empty input',()=>{
    const a=planMorse('A',20,20);
    expect(a.events).toEqual([{startMs:0,durationMs:60},{startMs:120,durationMs:180}]);
    expect(a.durationMs).toBe(300);
    expect(planMorse('   ',20,5).events).toHaveLength(0);
    const f=planMorse('PARIS ',20,5);
    // PARIS 5-letter standard word without a final word gap is less than 12s.
    expect(f.durationMs).toBeGreaterThan(6000);
  });
  it('never allows effective WPM to exceed character WPM',()=>{
    const t=timingUnits(10,30);
    expect(t.effectiveWpm).toBe(10);
    expect(t.spacing).toBe(t.dit);
  });
});
describe('Koch progression',()=>{
  it('covers all supported lesson symbols without duplicates',()=>{
    expect(new Set(KOCH_ORDER).size).toBe(KOCH_ORDER.length);
    expect(TOTAL_LESSONS).toBe(KOCH_ORDER.length-1);
    expect(lessonCharacters(1)).toEqual(['K','M']);
    expect(lessonCharacters(2)).toEqual(['K','M','R']);
    expect(lessonCharacters(100)).toEqual([...KOCH_ORDER]);
  });
  it('requires two distinct 90% passes at 20 prompts',()=>{
    const s={id:1,kind:'koch' as const,lesson:1,asked:20,correct:18,replays:0,durationMs:20000,characterWpm:20,effectiveWpm:5};
    expect(qualifyKochSession(s)).toBe(true);
    expect(qualifyKochSession({...s,asked:10,correct:10})).toBe(false);
    let p=recordTraining(INITIAL_TRAINING_PROGRESS,s,[]);
    expect(p.lesson).toBe(1);expect(p.qualifyingPasses).toBe(1);
    p=recordTraining(p,{...s,id:2},[]);
    expect(p.lesson).toBe(2);expect(p.qualifyingPasses).toBe(0);
    expect(accuracy(18,20)).toBe(90);
  });
  it('tracks latency, confusions and weighted practice',()=>{
    const s={id:1,kind:'recognition' as const,lesson:1,asked:2,correct:1,replays:1,durationMs:5000,characterWpm:20,effectiveWpm:5};
    const p=recordTraining(INITIAL_TRAINING_PROGRESS,s,[{expected:'K',given:'M',latencyMs:600},{expected:'K',given:'K',latencyMs:450}]);
    expect(p.stats.K).toMatchObject({asked:2,correct:1,latencySumMs:1050,confusions:{M:1}});
    expect(nextPracticeChar(['K','M'],p.stats,()=>0)).toBe('K');
  });
});
