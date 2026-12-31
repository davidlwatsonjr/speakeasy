import {courseById,type CourseId} from '../data/courses';
import {wordRecallWords} from '../data/wordRecallWords';
import {nextPracticeChar,type CharPerformance} from '../morse/curriculum/lessons';

export type GuidedCourse=Extract<CourseId,'asl'|'braille'>;
export type GuidedActivity='recognize'|'compose'|'read-word'|'recall-word';
export interface GuidedLesson {id:string;title:string;description:string;symbols:readonly string[];focus:string;activity:GuidedActivity}
export const GUIDED_LESSONS:Record<GuidedCourse,readonly GuidedLesson[]>={
  braille:[
    {id:'cell-basics',title:'Cell foundations',description:'Dots 1–3 form the left column; dots 4–6 form the right. Explore the first distinct patterns.',symbols:['A','B','C','D','E'],focus:'Read and identify the raised dots of each six-dot cell.',activity:'recognize'},
    {id:'first-ten',title:'Letters A–J',description:'Recognize the first ten uncontracted Braille letters.',symbols:[...'ABCDEFGHIJ'],focus:'Notice the upper-cell pattern families.',activity:'recognize'},
    {id:'next-ten',title:'Letters K–T',description:'Compare A–J with K–T. Each pattern adds dot 3.',symbols:[...'KLMNOPQRST'],focus:'Compare the same top pattern with a raised dot 3.',activity:'recognize'},
    {id:'last-six',title:'Letters U–Z',description:'Finish the visual alphabet, including W’s distinctive pattern.',symbols:[...'UVWXYZ'],focus:'Identify dot 6 and the exception for W.',activity:'recognize'},
    {id:'compose',title:'Build a Braille cell',description:'Select raised dots to compose the cell that represents a letter.',symbols:[...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'],focus:'Raise each dot in the cell. A finished cell moves straight on.',activity:'compose'},
    {id:'digits',title:'Numbers and the number sign',description:'Learn the number indicator (dots 3,4,5,6) followed by A–J patterns for digits 1–0.',symbols:[...'1234567890'],focus:'Recognize the numeric indicator and the following cell.',activity:'recognize'},
    {id:'read-words',title:'Read whole Braille words',description:'Read 3–6 letter words in uncontracted visual Braille.',symbols:[...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'],focus:'Read the cells in order, then type the word.',activity:'read-word'}
  ],
  asl:[
    {id:'distinct-shapes',title:'Distinct handshapes',description:'Start with a small group of readily distinguishable fingerspelling shapes.',symbols:['A','B','C','O','Y'],focus:'Study shape and orientation; ASL is more than fingerspelling.',activity:'recognize'},
    {id:'fist-families',title:'Closed-hand letters',description:'Compare A, E, M, N, S and T carefully.',symbols:['A','E','M','N','S','T'],focus:'Look for thumb placement and finger position.',activity:'recognize'},
    {id:'pointing-shapes',title:'Pointing and extended fingers',description:'Distinguish D, F, G, H, I, K, L, P, Q, R, U and V.',symbols:[...'DFGHIKLPQRUV'],focus:'Compare extended fingers and palm orientation.',activity:'recognize'},
    {id:'remaining-forms',title:'Other handshapes',description:'Practice remaining static fingerspelling shapes.',symbols:['W','X','Z','J'],focus:'J and Z are moving signs; illustrations show their motion paths.',activity:'recognize'},
    {id:'mixed-alphabet',title:'Mixed fingerspelling',description:'Identify letters from the whole alphabet, including moving J and Z.',symbols:[...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'],focus:'Prioritize correct handshape identification over speed.',activity:'recognize'},
    {id:'recall-words',title:'Recall fingerspelled words',description:'Watch 3–9 letter words one handshape at a time.',symbols:[...'ABCDEFGHIKLMNOPQRSTUVWXY'],focus:'Choose a pace or advance one handshape at a time. This drill uses static handshapes.',activity:'recall-word'}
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
const MAX_REVIEW=5;
/** Earlier symbols that return alongside a lesson's own. Digits reuse the A–J cells, so those are the contrast that matters. */
export function reviewSymbols(course:GuidedCourse,lessonIndex:number):string[]{
  const lesson=GUIDED_LESSONS[course][lessonIndex];
  if(lesson?.activity!=='recognize')return [];
  if(lesson.id==='digits')return [...'ABCDEFGHIJ'];
  return lessonOptions(course,lessonIndex-1).filter(symbol=>lessonIndex>0&&!lesson.symbols.includes(symbol));
}
/** Adaptive like Morse: unseen and often-missed symbols come up more. Each appears once before any repeats. */
function pickSymbols(pool:readonly string[],count:number,stats:Record<string,CharPerformance>,random:()=>number):string[]{
  const picked:string[]=[];
  let left=[...pool];
  while(picked.length<count&&pool.length){
    if(!left.length)left=[...pool];
    const symbol=nextPracticeChar(left,stats,random);
    picked.push(symbol);left=left.filter(item=>item!==symbol);
  }
  return picked;
}
/** With no pause between prompts, the same shape twice running would look like nothing happened. */
function separateRepeats(items:string[]){
  for(let i=1;i<items.length;i++){
    if(items[i]!==items[i-1])continue;
    const j=items.findIndex((item,k)=>item!==items[i]&&items[k-1]!==items[i]&&items[k+1]!==items[i]
      &&item!==items[i-1]&&item!==items[i+1]);
    if(j>=0)[items[i],items[j]]=[items[j],items[i]];
  }
}
/** Quick recognition: everything learned so far, outside the unlock rules. */
export function makeFlashQuestions(course:GuidedCourse,lessonIndex:number,random:()=>number=Math.random,
  stats:Record<string,CharPerformance>={}):GuidedQuestion[]{
  const symbols=pickSymbols(lessonOptions(course,lessonIndex),GUIDED_QUESTIONS,stats,random);
  shuffle(symbols,random);separateRepeats(symbols);
  return symbols.map(symbol=>({symbol,activity:'recognize'}));
}
export interface GuidedQuestion{symbol:string;activity:GuidedActivity}
export function makeQuestions(course:GuidedCourse,lessonIndex:number,
  random:()=>number=Math.random,review:readonly string[]=[],stats:Record<string,CharPerformance>={}):GuidedQuestion[]{
  const lesson=GUIDED_LESSONS[course][Math.max(0,Math.min(GUIDED_LESSONS[course].length-1,Math.trunc(lessonIndex)))];
  const isWord=lesson.activity==='read-word'||lesson.activity==='recall-word';
  // Every session tests material from the current lesson, never inaccessible future symbols.
  if(!isWord){
    const earlier=reviewSymbols(course,GUIDED_LESSONS[course].indexOf(lesson));
    const returning=Math.min(MAX_REVIEW,earlier.length,Math.max(0,GUIDED_QUESTIONS-lesson.symbols.length));
    const symbols=[...pickSymbols(lesson.symbols,GUIDED_QUESTIONS-returning,stats,random),...pickSymbols(earlier,returning,stats,random)];
    shuffle(symbols,random);separateRepeats(symbols);
    return symbols.map(symbol=>({symbol,activity:lesson.activity}));
  }
  const deck=wordRecallWords.filter(word=>word.length<=(course==='braille'?6:9)&&[...word].every(letter=>lesson.symbols.includes(letter)));
  shuffle(deck,random);
  const targets=deck.filter(word=>review.some(item=>item.length===1?word.includes(item):word===item)).slice(0,5);
  const seen=new Set(targets);
  const words=[...targets,...deck.filter(word=>!seen.has(word))].slice(0,GUIDED_QUESTIONS);
  if(targets.length)shuffle(words,random);
  return words.map(symbol=>({symbol,activity:lesson.activity}));
}
function shuffle<T>(result:T[],random:()=>number){
  for(let i=result.length-1;i>0;i--){
    const j=Math.min(i,Math.floor(random()*(i+1)));
    [result[i],result[j]]=[result[j],result[i]];
  }
}
export function expectedDots(symbol:string):number[]{
  const data=courseById.braille.cards.find(card=>card.label===symbol);
  if(!data?.dots?.length)return [];
  return data.dots[data.dots.length-1];
}
/** Number keys, plus the home-row layout of a six-key Braille writer: F D S for dots 1–3, J K L for 4–6. */
export function dotFromKey(key:string):number|null{
  const dot=/^[1-6]$/.test(key)?Number(key):'fdsjkl'.indexOf(key.toLowerCase())+1;
  return key.length===1&&dot>0?dot:null;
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
