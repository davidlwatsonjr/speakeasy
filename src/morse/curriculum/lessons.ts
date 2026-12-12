
import { morseMap } from '../../data/courses';
/** Conventional Koch/LCWO-style order, including digits and supported punctuation.
 * This is data, so alternate curricula can be added without changing the engine. */
export const KOCH_ORDER=[...'K M R S U A P T L O W I . N J E F 0 Y , V G 5 / Q 9 Z H 3 8 B ? 4 2 7 C 1 D 6 X'.split(' ')] as readonly string[];
if(KOCH_ORDER.some(char=>!morseMap[char]))throw new Error('Unsupported Koch character');
export const TOTAL_LESSONS=KOCH_ORDER.length-1; // lesson 1: K,M
export const MIN_PROMPTS=20;
export const PASS_ACCURACY=.90;
export const PASSES_REQUIRED=2;
export const MAX_HISTORY=50;
export function lessonCharacters(lesson:number):string[]{
  const count=Math.max(2,Math.min(KOCH_ORDER.length,Math.floor(lesson)+1));
  return KOCH_ORDER.slice(0,count);
}
export interface CharPerformance {asked:number;correct:number;latencySumMs:number;confusions:Record<string,number>}
export interface TrainingSession {
  id:number;kind:'koch'|'recognition'|'head-copy';lesson:number;asked:number;correct:number;replays:number;durationMs:number;characterWpm:number;effectiveWpm:number;
}
export interface TrainingProgress {
  lesson:number;qualifyingPasses:number;stats:Record<string,CharPerformance>;
  history:TrainingSession[];
}
export const INITIAL_TRAINING_PROGRESS:TrainingProgress={lesson:1,qualifyingPasses:0,stats:{},history:[]};
export function accuracy(correct:number,asked:number):number{return asked?Math.round(correct/asked*100):0;}
export function qualifyKochSession(session:TrainingSession):boolean{
  return session.kind==='koch'&&session.asked>=MIN_PROMPTS&&session.correct/session.asked>=PASS_ACCURACY;
}
export function recordTraining(progress:TrainingProgress,session:TrainingSession,answers:{expected:string;given:string;latencyMs:number}[]):TrainingProgress {
  const stats:Record<string,CharPerformance>={...progress.stats};
  for(const item of answers){
    if(item.expected.length!==1)continue; // Word head-copy outcomes do not count as letter recognition.
    const old=stats[item.expected]??{asked:0,correct:0,latencySumMs:0,confusions:{}};
    const good=item.expected===item.given;
    stats[item.expected]={
      asked:old.asked+1,correct:old.correct+Number(good),latencySumMs:old.latencySumMs+Math.max(0,item.latencyMs),
      confusions:good?old.confusions:{...old.confusions,[item.given||'?']:(old.confusions[item.given||'?']||0)+1}
    };
  }
  let lesson=progress.lesson,qualifyingPasses=progress.qualifyingPasses;
  if(session.kind==='koch'&&session.lesson===progress.lesson){
    qualifyingPasses=qualifyKochSession(session)?qualifyingPasses+1:0;
    if(qualifyingPasses>=PASSES_REQUIRED&&lesson<TOTAL_LESSONS){lesson++;qualifyingPasses=0;}
  }
  return {lesson,qualifyingPasses,stats,history:[...progress.history,session].slice(-MAX_HISTORY)};
}
export function nextPracticeChar(chars:readonly string[],stats:Record<string,CharPerformance>,random:()=>number=Math.random):string{
  const weights=chars.map(ch=>{
    const item=stats[ch];if(!item)return 4;
    const error=item.asked?1-item.correct/item.asked:1;
    return 1+Math.round(error*5);
  });
  const sum=weights.reduce((a,b)=>a+b,0);
  let pick=random()*sum;
  for(let i=0;i<chars.length;i++){pick-=weights[i];if(pick<0)return chars[i];}
  return chars[chars.length-1];
}
export function missedCharacters(progress:TrainingProgress):Array<{char:string;accuracy:number;asked:number}>{
  return Object.entries(progress.stats).map(([char,s])=>({char,accuracy:accuracy(s.correct,s.asked),asked:s.asked})).sort((a,b)=>a.accuracy-b.accuracy||b.asked-a.asked);
}
