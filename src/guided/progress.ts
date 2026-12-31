import type {CharPerformance} from '../morse/curriculum/lessons';
import {GUIDED_LESSONS,GUIDED_PASSES,GUIDED_QUESTIONS,passesSession,type GuidedCourse} from './curriculum';
export interface GuidedAttempt{symbol:string;correct:boolean;responseMs:number;given:string}
export interface GuidedResult{when:number;lessonId:string;correct:number;total:number;attempts:GuidedAttempt[]}
export interface GuidedProgress{version:1;lessonIndex:number;qualifyingPasses:number;history:GuidedResult[]}
export const INITIAL_GUIDED:GuidedProgress={version:1,lessonIndex:0,qualifyingPasses:0,history:[]};
export const guidedStorageKey=(course:GuidedCourse)=>'speakeasy:guided:'+course+':v1';
export function parseGuided(value:unknown,course:GuidedCourse):GuidedProgress{
  if(!value||typeof value!=='object'||Array.isArray(value))return {...INITIAL_GUIDED,history:[]};
  const data=value as Partial<GuidedProgress>;
  const max=GUIDED_LESSONS[course].length-1;
  const lessonIndex=Number.isInteger(data.lessonIndex)?Math.max(0,Math.min(max,data.lessonIndex!)):0;
  const unlockWordLesson=data.qualifyingPasses===GUIDED_PASSES&&lessonIndex===max-1;
  return {version:1,lessonIndex:unlockWordLesson?max:lessonIndex,qualifyingPasses:data.qualifyingPasses===2&&lessonIndex===max?2:data.qualifyingPasses===1?1:0,
    history:Array.isArray(data.history)?data.history.filter(r=>r&&typeof r.when==='number'&&typeof r.lessonId==='string'
      &&typeof r.total==='number'&&typeof r.correct==='number'&&Array.isArray(r.attempts)).slice(-40):[]};
}
export function readGuided(course:GuidedCourse):GuidedProgress{
  try{return parseGuided(JSON.parse(localStorage.getItem(guidedStorageKey(course))||'null'),course)}
  catch{return {...INITIAL_GUIDED,history:[]};}
}
export function saveGuided(course:GuidedCourse,value:GuidedProgress){
  try{localStorage.setItem(guidedStorageKey(course),JSON.stringify(value));}catch{/* private mode */}
}
export function completeGuided(course:GuidedCourse,current:GuidedProgress,result:GuidedResult):GuidedProgress{
  const lessons=GUIDED_LESSONS[course];
  const active=lessons[current.lessonIndex];
  const history=[...current.history,result].slice(-40);
  // Quick recognition and lessons ended early inform review, but never touch the unlock count.
  if(result.lessonId!==active.id||result.total<GUIDED_QUESTIONS)return {...current,history};
  const passed=passesSession(result.correct,result.total);
  let qualifyingPasses=passed?current.qualifyingPasses+1:current.qualifyingPasses===GUIDED_PASSES?GUIDED_PASSES:0;
  let lessonIndex=current.lessonIndex;
  if(qualifyingPasses>=GUIDED_PASSES&&lessonIndex<lessons.length-1){
    lessonIndex++;qualifyingPasses=0;
  }else if(qualifyingPasses>=GUIDED_PASSES)qualifyingPasses=GUIDED_PASSES;
  return {...current,lessonIndex,qualifyingPasses,history};
}
/** Recent results per symbol, in the shape the shared adaptive picker reads. */
export function symbolStats(history:readonly GuidedResult[]):Record<string,CharPerformance>{
  const stats:Record<string,CharPerformance>={};
  for(const session of history.slice(-10))for(const attempt of session.attempts){
    if(attempt.symbol.length!==1)continue;
    const item=stats[attempt.symbol]??={asked:0,correct:0,latencySumMs:0,confusions:{}};
    item.asked++;item.correct+=Number(attempt.correct);item.latencySumMs+=attempt.responseMs;
  }
  return stats;
}
export function errorsToReview(history:readonly GuidedResult[]):{symbol:string;mistakes:number}[]{
  const misses=new Map<string,number>();
  for(const session of history.slice(-10))for(const attempt of session.attempts){
    if(!attempt.correct)misses.set(attempt.symbol,(misses.get(attempt.symbol)||0)+1);
  }
  return [...misses.entries()].map(([symbol,mistakes])=>({symbol,mistakes}))
    .sort((a,b)=>b.mistakes-a.mistakes||a.symbol.localeCompare(b.symbol));
}
