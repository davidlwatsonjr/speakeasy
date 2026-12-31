import {describe,it,expect} from 'vitest';
import {GUIDED_LESSONS,GUIDED_QUESTIONS,lessonOptions,makeQuestions,expectedDots,dotsMatch,passesSession,dotFromKey,makeFlashQuestions,reviewSymbols} from './curriculum';
import {parseGuided,completeGuided,errorsToReview,symbolStats,INITIAL_GUIDED,type GuidedResult} from './progress';
describe('adaptive guided prompts',()=>{
  it('brings back earlier letters without crowding out the lesson',()=>{
    const kt=makeQuestions('braille',2).map(q=>q.symbol);
    expect([...'KLMNOPQRST'].every(symbol=>kt.includes(symbol))).toBe(true);
    expect(kt.filter(symbol=>'ABCDEFGHIJ'.includes(symbol))).toHaveLength(5);
    expect(reviewSymbols('braille',5)).toEqual([...'ABCDEFGHIJ']);
    expect(reviewSymbols('asl',0)).toEqual([]);
    expect(reviewSymbols('asl',1)).toEqual(['B','C','O','Y']);
  });
  it('favors missed symbols and never repeats one back to back',()=>{
    const attempts='ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').map(symbol=>({symbol,given:'',correct:symbol!=='Q',responseMs:900}));
    const stats=symbolStats([{when:1,lessonId:'x',correct:25,total:26,attempts}]);
    let q=0,a=0;
    for(let i=0;i<400;i++){
      const symbols=makeFlashQuestions('asl',4,Math.random,stats).map(item=>item.symbol);
      q+=Number(symbols.includes('Q'));a+=Number(symbols.includes('A'));
      const small=makeQuestions('asl',0).map(item=>item.symbol);
      expect(small.some((symbol,n)=>symbol===small[n-1])).toBe(false);
    }
    expect(q).toBeGreaterThan(a*1.2);
  });
  it('keeps the unlock count when practising or stopping early',()=>{
    const progress={...INITIAL_GUIDED,qualifyingPasses:1};
    const result:GuidedResult={when:1,lessonId:'cell-basics',correct:0,total:3,attempts:[]};
    expect(completeGuided('braille',progress,result)).toMatchObject({lessonIndex:0,qualifyingPasses:1,history:[result]});
    expect(completeGuided('braille',progress,{...result,lessonId:'quick-recognition',correct:15,total:15}).qualifyingPasses).toBe(1);
  });
  it('reads number keys and the six-key home row as dots',()=>{
    expect([...'123456'].map(dotFromKey)).toEqual([1,2,3,4,5,6]);
    expect([...'fdsJKL'].map(dotFromKey)).toEqual([1,2,3,4,5,6]);
    expect(['7','a','Enter',' '].map(dotFromKey)).toEqual([null,null,null,null]);
  });
});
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
