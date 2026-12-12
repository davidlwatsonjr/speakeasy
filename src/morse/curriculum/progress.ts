
import { INITIAL_TRAINING_PROGRESS, TOTAL_LESSONS, type TrainingProgress, type TrainingSession } from './lessons';
export const TRAINING_STORAGE_KEY='speakeasy:morse-training:v1';
export function readTrainingProgress():TrainingProgress {
  try{
    const x=JSON.parse(localStorage.getItem(TRAINING_STORAGE_KEY)||'null') as Partial<TrainingProgress>|null;
    if(!x||typeof x!=='object')return {...INITIAL_TRAINING_PROGRESS};
    const level=Math.round(Number(x.lesson));
    return {
      lesson:Number.isFinite(level)?Math.max(1,Math.min(TOTAL_LESSONS,level)):1,
      qualifyingPasses:Math.max(0,Math.min(1,Number(x.qualifyingPasses)||0)),
      stats:x.stats&&typeof x.stats==='object'&&!Array.isArray(x.stats)?x.stats:{},
      history:Array.isArray(x.history)?x.history.filter((s):s is TrainingSession=>s&&typeof s.id==='number'&&typeof s.correct==='number').slice(-50):[]
    };
  }catch{return {...INITIAL_TRAINING_PROGRESS};}
}
export function saveTrainingProgress(progress:TrainingProgress):void{
  try{localStorage.setItem(TRAINING_STORAGE_KEY,JSON.stringify(progress))}catch{/* private storage */}
}
