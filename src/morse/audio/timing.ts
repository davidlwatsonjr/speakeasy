
import { morseMap } from '../../data/courses';

/** International Morse, PARIS=50 units: 31 character units, 19 spacing units.
 * Farnsworth preserves within-character rhythm and extends only letter/word gaps.
 * Durations returned here are in milliseconds; the audio scheduler uses seconds. */
export interface MorseTiming { characterWpm:number; effectiveWpm:number; frequency:number; volume:number }
export const DEFAULT_TIMING: MorseTiming={characterWpm:20,effectiveWpm:5,frequency:650,volume:70};
export function timingUnits(characterWpm:number,effectiveWpm:number){
  const c=Math.max(5,Math.min(45,Number.isFinite(characterWpm)?characterWpm:20));
  const e=Math.max(3,Math.min(c,Number.isFinite(effectiveWpm)?effectiveWpm:5));
  const dit=1200/c;
  const extra=(60000/e - 31*dit)/19;
  const spacing=Math.max(dit,extra);
  return {dit,spacing,characterWpm:c,effectiveWpm:e};
}
export interface ToneEvent {startMs:number;durationMs:number}
export function planMorse(text:string,characterWpm:number,effectiveWpm:number):{events:ToneEvent[];durationMs:number}{
  const {dit,spacing}=timingUnits(characterWpm,effectiveWpm);
  const words=text.toUpperCase().trim().split(/\s+/).map(word=>[...word].filter(c=>Boolean(morseMap[c]))).filter(w=>w.length);
  const events:ToneEvent[]=[];
  let at=0;
  words.forEach((word,wi)=>{
    word.forEach((ch,ci)=>{
      const marks=morseMap[ch];
      [...marks].forEach((mark,mi)=>{
        const durationMs=dit*(mark==='-'?3:1);
        events.push({startMs:at,durationMs});
        at+=durationMs;
        if(mi<marks.length-1)at+=dit;
      });
      if(ci<word.length-1)at+=3*spacing;
    });
    if(wi<words.length-1)at+=7*spacing;
  });
  return {events,durationMs:at};
}
export function msForMorse(text:string,settings:Pick<MorseTiming,'characterWpm'|'effectiveWpm'>):number{
  return planMorse(text,settings.characterWpm,settings.effectiveWpm).durationMs;
}
