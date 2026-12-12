import {wordRecallWords} from '../data/wordRecallWords';
import {lessonCharacters,type TrainingProgress,type TrainingSession} from './curriculum/lessons';

/** Audio-only copy is gated by symbols the learner has encountered.
 * Word phrases use single ASCII spaces, which the Morse scheduler treats as word gaps.
 */
export type HeadCopyLevel='short'|'long'|'phrases';
export const HEAD_COPY_LEVELS:Record<HeadCopyLevel,{label:string;description:string;minLetters:number;maxLetters:number;wordCount:number;minCandidates:number}>={
  short:{label:'Short words',description:'Five 3–4 letter words',minLetters:3,maxLetters:4,wordCount:1,minCandidates:12},
  long:{label:'Longer words',description:'Five 5–7 letter words',minLetters:5,maxLetters:7,wordCount:1,minCandidates:20},
  phrases:{label:'Two-word copy',description:'Five two-word combinations',minLetters:3,maxLetters:6,wordCount:2,minCandidates:25},
};
export function eligibleHeadCopyWords(progress:Pick<TrainingProgress,'lesson'>,level:HeadCopyLevel):string[]{
  const config=HEAD_COPY_LEVELS[level];
  const learned=new Set(lessonCharacters(progress.lesson).filter(ch=>/^[A-Z]$/.test(ch)));
  return wordRecallWords.filter(word=>word.length>=config.minLetters&&word.length<=config.maxLetters
    &&[...word].every(ch=>learned.has(ch)));
}
export function unlockedHeadCopyLevels(progress:Pick<TrainingProgress,'lesson'>):HeadCopyLevel[]{
  return (Object.keys(HEAD_COPY_LEVELS) as HeadCopyLevel[]).filter(level=>
    eligibleHeadCopyWords(progress,level).length>=HEAD_COPY_LEVELS[level].minCandidates);
}
export function generateHeadCopy(progress:Pick<TrainingProgress,'lesson'>,level:HeadCopyLevel,count=5,random:()=>number=Math.random):string[]{
  const config=HEAD_COPY_LEVELS[level];
  const words=eligibleHeadCopyWords(progress,level);
  if(words.length<config.minCandidates)return [];
  // Fisher–Yates shuffle without altering the dictionary.
  const deck=[...words];
  for(let i=deck.length-1;i>0;i--){
    const j=Math.min(i,Math.max(0,Math.floor(random()*(i+1))));
    [deck[i],deck[j]]=[deck[j],deck[i]];
  }
  const output:string[]=[];
  for(let i=0;i<count;i++){
    if(config.wordCount===1)output.push(deck[i%deck.length]);
    else output.push(deck[(2*i)%deck.length]+' '+deck[(2*i+1)%deck.length]);
  }
  return output;
}
export function recommendedEffectiveWpm(sessions:readonly TrainingSession[],current:number):number{
  const recent=sessions.filter(s=>s.kind==='head-copy'&&s.asked>=5).slice(-2);
  if(recent.length<2)return current;
  if(recent.every(s=>s.correct/s.asked>=.8&&s.replays<=s.asked))return Math.min(30,current+1);
  return current;
}
export interface ListeningTrend{count:number;averageAccuracy:number;averageReplays:number;averageSeconds:number}
export function listeningTrend(sessions:readonly TrainingSession[],kind:TrainingSession['kind']):ListeningTrend{
  const selected=sessions.filter(s=>s.kind===kind&&s.asked>0).slice(-10);
  const count=selected.length;
  if(!count)return {count:0,averageAccuracy:0,averageReplays:0,averageSeconds:0};
  const round=(n:number)=>Math.round(n*10)/10;
  return {count,
    averageAccuracy:round(100*selected.reduce((n,s)=>n+s.correct/s.asked,0)/count),
    averageReplays:round(selected.reduce((n,s)=>n+s.replays/s.asked,0)/count),
    averageSeconds:round(selected.reduce((n,s)=>n+s.durationMs/s.asked/1000,0)/count)};
}
