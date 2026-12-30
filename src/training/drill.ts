/** Rules shared by the Morse, ASL and Braille drills. Only the first answer to a prompt is graded;
 * a missed prompt stays open until it is answered, so moving on is always the sign of a right answer. */
export type Mark='clean'|'missed';
/** Misses on one prompt before the answer is shown, so nobody gets stuck. */
export const REVEAL_AFTER=2;
export function currentStreak(marks:readonly Mark[]):number{
  let n=0;
  for(let i=marks.length-1;i>=0&&marks[i]==='clean';i--)n++;
  return n;
}
export function bestStreak(marks:readonly Mark[]):number{
  let best=0,run=0;
  for(const mark of marks){run=mark==='clean'?run+1:0;best=Math.max(best,run);}
  return best;
}
/** The symbol a key press answers with, or null when it isn't one of the lesson's symbols. */
export function answerFromKey(key:string,symbols:readonly string[]):string|null{
  const symbol=key.toUpperCase();
  return symbols.includes(symbol)?symbol:null;
}
export function resultHeadline(percent:number):string{
  return percent===100?'Flawless!':percent>=90?'Excellent!':percent>=70?'Getting there!':'Good practice!';
}
