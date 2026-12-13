import {describe,it,expect} from 'vitest';
import {GUIDED_LESSONS,GUIDED_QUESTIONS,lessonOptions,makeQuestions,expectedDots,dotsMatch,passesSession} from './curriculum';
import {parseGuided,completeGuided,errorsToReview,INITIAL_GUIDED,type GuidedResult} from './progress';
describe('shared guided curriculum',()=>{
  it('contains supported symbols and no empty lessons',()=>{
    for(const course of ['asl','braille'] as const){
      for(const lesson of GUIDED_LESSONS[course]){
        expect(lesson.symbols.length).toBeGreaterThan(0);
        for(const symbol of lesson.symbols)expect(lessonOptions(course,GUIDED_LESSONS[course].indexOf(lesson))).toContain(symbol);
      }
      const set=makeQuestions(course,0,()=>.2);
      expect(set).toHaveLength(GUIDED_QUESTIONS);
      expect(set.every(q=>GUIDED_LESSONS[course][0].symbols.includes(q.symbol))).toBe(true);
    }
  });
  it('mixes missed material into distinct whole-word prompts',()=>{
    const questions=makeQuestions('braille',6,()=>.2,['CAT','Z']);
    expect(questions).toHaveLength(15);
    expect(new Set(questions.map(q=>q.symbol)).size).toBe(15);
    expect(questions.some(q=>q.symbol.includes('Z')||q.symbol==='CAT')).toBe(true);
    expect(questions.every(q=>q.activity==='read-word'&&/^[A-Z]{3,6}$/.test(q.symbol))).toBe(true);
    expect(makeQuestions('asl',5,()=>.2).every(q=>q.activity==='recall-word'&&/^[A-IK-Y]{3,9}$/.test(q.symbol))).toBe(true);
  });
  it('advances old progress without renumbering or erasing its history',()=>{
    const session:GuidedResult={when:1,lessonId:'digits',correct:15,total:15,attempts:[]};
    const saved=parseGuided({version:1,lessonIndex:5,qualifyingPasses:1,history:[session]},'braille');
    expect(parseGuided({...saved,qualifyingPasses:2},'braille').lessonIndex).toBe(6);
    const advanced=completeGuided('braille',saved,session);
    expect(advanced.lessonIndex).toBe(6);
    expect(advanced.history).toEqual([session,session]);
    const mastered={...advanced,qualifyingPasses:2};
    expect(parseGuided(mastered,'braille')).toEqual(mastered);
  });
  it('knows braille dot patterns and compares as sets',()=>{
    expect(expectedDots('A')).toEqual([1]);
    expect(expectedDots('K')).toEqual([1,3]);
    expect(expectedDots('W')).toEqual([2,4,5,6]);
    expect(expectedDots('1')).toEqual([1]);
    expect(dotsMatch([1,4,5],[5,1,4,4])).toBe(true);
    expect(dotsMatch([1,4],[1,4,5])).toBe(false);
  });
  it('requires two independent 90% sessions with 15 questions',()=>{
    const result=(correct:number):GuidedResult=>({when:1,lessonId:'cell-basics',correct,total:15,attempts:[]});
    expect(passesSession(14,15)).toBe(true);
    expect(passesSession(13,15)).toBe(false);
    expect(passesSession(9,10)).toBe(false);
    const a=completeGuided('braille',INITIAL_GUIDED,result(14));
    expect(a.qualifyingPasses).toBe(1);expect(a.lessonIndex).toBe(0);
    const b=completeGuided('braille',a,result(14));
    expect(b.lessonIndex).toBe(1);expect(b.qualifyingPasses).toBe(0);
    expect(completeGuided('braille',a,result(10)).qualifyingPasses).toBe(0);
  });
  it('safely validates persisted states and tracks errors',()=>{
    expect(parseGuided({version:999,lessonIndex:900,history:'bad'},'asl').lessonIndex).toBe(GUIDED_LESSONS.asl.length-1);
    expect(parseGuided(null,'braille')).toEqual(INITIAL_GUIDED);
    expect(errorsToReview([{when:1,lessonId:'x',correct:0,total:1,attempts:[{symbol:'A',given:'B',correct:false,responseMs:2}]}])).toEqual([{symbol:'A',mistakes:1}]);
  });
});
