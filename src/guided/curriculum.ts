import {courseById,type CourseId} from '../data/courses';

export type GuidedCourse=Extract<CourseId,'asl'|'braille'>;
export type GuidedActivity='recognize'|'compose';
export interface GuidedLesson {id:string;title:string;description:string;symbols:readonly string[];focus:string;activity:GuidedActivity}
export const GUIDED_LESSONS:Record<GuidedCourse,readonly GuidedLesson[]>={
  braille:[
    {id:'cell-basics',title:'Cell foundations',description:'Dots 1–3 form the left column; dots 4–6 form the right. Explore the first distinct patterns.',symbols:['A','B','C','D','E'],focus:'Read and identify the raised dots of each six-dot cell.',activity:'recognize'},
    {id:'first-ten',title:'Letters A–J',description:'Recognize the first ten uncontracted Braille letters.',symbols:[...'ABCDEFGHIJ'],focus:'Notice the upper-cell pattern families.',activity:'recognize'},
    {id:'next-ten',title:'Letters K–T',description:'Compare A–J with K–T. Most patterns add dot 3.',symbols:[...'KLMNOPQRST'],focus:'Compare the same top pattern with a raised dot 3.',activity:'recognize'},
    {id:'last-six',title:'Letters U–Z',description:'Finish the visual alphabet, including W’s distinctive pattern.',symbols:[...'UVWXYZ'],focus:'Identify dot 6 and the exception for W.',activity:'recognize'},
    {id:'compose',title:'Build a Braille cell',description:'Select raised dots to compose the cell that represents a letter.',symbols:[...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'],focus:'Toggle dots 1–6, then check your cell.',activity:'compose'},
    {id:'digits',title:'Numbers and the number sign',description:'Learn the number indicator (dots 3,4,5,6) followed by A–J patterns for digits 1–0.',symbols:[...'1234567890'],focus:'Recognize the numeric indicator and the following cell.',activity:'recognize'}
  ],
  asl:[
    {id:'distinct-shapes',title:'Distinct handshapes',description:'Start with a small group of readily distinguishable fingerspelling shapes.',symbols:['A','B','C','O','Y'],focus:'Study shape and orientation; ASL is more than fingerspelling.',activity:'recognize'},
    {id:'fist-families',title:'Closed-hand letters',description:'Compare A, E, M, N, S and T carefully.',symbols:['A','E','M','N','S','T'],focus:'Look for thumb placement and finger position.',activity:'recognize'},
    {id:'pointing-shapes',title:'Pointing and extended fingers',description:'Distinguish D, F, G, H, I, K, L, P, Q, R, U and V.',symbols:[...'DFGHIKLPQRUV'],focus:'Compare extended fingers and palm orientation.',activity:'recognize'},
    {id:'remaining-forms',title:'Other handshapes',description:'Practice remaining static fingerspelling shapes.',symbols:['W','X','Z','J'],focus:'J and Z are moving signs; illustrations show their motion paths.',activity:'recognize'},
    {id:'mixed-alphabet',title:'Mixed fingerspelling',description:'Identify letters from the whole alphabet, including moving J and Z.',symbols:[...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'],focus:'Prioritize correct handshape identification over speed.',activity:'recognize'}
  ]
};
export const GUIDED_QUESTIONS=15;
export const GUIDED_PASS_RATE=90;
export const GUIDED_PASSES=2;
export function lessonOptions(course:GuidedCourse,lessonIndex:number):string[]{
  const lessons=GUIDED_LESSONS[course];
  const limit=Math.max(0,Math.min(lessons.length-1,Math.trunc(lessonIndex)));
  return [...new Set(lessons.slice(0,limit+1).flatMap(lesson=>lesson.symbols))];
}
export interface GuidedQuestion{symbol:string;activity:GuidedActivity}
export function makeQuestions(course:GuidedCourse,lessonIndex:number,
  random:()=>number=Math.random):GuidedQuestion[]{
  const lesson=GUIDED_LESSONS[course][Math.max(0,Math.min(GUIDED_LESSONS[course].length-1,Math.trunc(lessonIndex)))];
  const pool=lesson.symbols;
  // Every session tests material from the current lesson, never inaccessible future symbols.
  const result=Array.from({length:GUIDED_QUESTIONS},(_,i)=>({symbol:pool[i%pool.length],activity:lesson.activity}));
  for(let i=result.length-1;i>0;i--){
    const j=Math.min(i,Math.floor(random()*(i+1)));
    [result[i],result[j]]=[result[j],result[i]];
  }
  return result;
}
export function expectedDots(symbol:string):number[]{
  const data=courseById.braille.cards.find(card=>card.label===symbol);
  if(!data?.dots?.length)return [];
  return data.dots[data.dots.length-1];
}
export function normalizeDots(dots:readonly number[]):number[]{
  return [...new Set(dots.filter(n=>Number.isInteger(n)&&n>=1&&n<=6))].sort((a,b)=>a-b);
}
export function dotsMatch(expected:readonly number[],provided:readonly number[]):boolean{
  return normalizeDots(expected).join(',')===normalizeDots(provided).join(',');
}
export function passesSession(correct:number,total:number):boolean{
  return total>=GUIDED_QUESTIONS && correct/total>=GUIDED_PASS_RATE/100;
}
