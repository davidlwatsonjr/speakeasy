import {courseById, type CourseId, type SymbolCard} from '../data/courses';
import type {CardProgress, Progress} from './storage';

export const dailyGoals = [5,10,15,20] as const;
export interface DailyPractice {
  goal:number;
  date:string;
  target:number;
  reviewed:string[];
  completed:string[];
  reminderTime:string;
  dismissedDate:string;
}
export const defaultDaily:DailyPractice={goal:10,date:'',target:10,reviewed:[],completed:[],reminderTime:'',dismissedDate:''};
const pad=(n:number)=>String(n).padStart(2,'0');
export const localDay=(date:Date)=>`${date.getFullYear()}-${pad(date.getMonth()+1)}-${pad(date.getDate())}`;
const validDate=(v:unknown):v is string=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v);
const validTime=(v:unknown):v is string=>typeof v==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(v);
const validGoal=(v:unknown):v is number=>dailyGoals.some(g=>g===v);
const validCard=(id:unknown):id is string=>typeof id==='string'&&/^(asl|braille|morse):[A-Z]$/.test(id)&&!/^asl:[JZ]$/.test(id);
export function readDaily(value:unknown):DailyPractice {
  const v=(value&&typeof value==='object'?value:{}) as Partial<DailyPractice>;
  return {
    goal:validGoal(v.goal)?v.goal:10,date:validDate(v.date)?v.date:'',target:validGoal(v.target)?v.target:10,
    reviewed:Array.isArray(v.reviewed)?[...new Set(v.reviewed.filter(validCard))].slice(0,78):[],
    completed:Array.isArray(v.completed)?[...new Set(v.completed.filter(validDate))].sort().slice(-366):[],
    reminderTime:validTime(v.reminderTime)?v.reminderTime:'',dismissedDate:validDate(v.dismissedDate)?v.dismissedDate:''
  };
}
function previousDay(date:Date){const copy=new Date(date);copy.setDate(copy.getDate()-1);return copy;}
export function dailyStatus(daily:DailyPractice,now=new Date()){
  const date=localDay(now), active=daily.date===date;
  const goal=active?daily.target:daily.goal;
  const reviewed=active?daily.reviewed:[];
  const complete=daily.completed.includes(date)||reviewed.length>=goal;
  const completed=new Set(daily.completed);
  let cursor=complete?new Date(now):previousDay(now);
  let streak=0;
  while(completed.has(localDay(cursor))){streak++;cursor=previousDay(cursor);}
  return {date,goal,reviewed,count:reviewed.length,complete,streak};
}
export function recordDailyReview(daily:DailyPractice,id:string,now=new Date()):DailyPractice {
  if(!validCard(id))return daily;
  const current=dailyStatus(daily,now);
  if(current.reviewed.includes(id))return daily;
  const reviewed=[...current.reviewed,id];
  const completed=reviewed.length>=current.goal?[...new Set([...daily.completed,current.date])].sort().slice(-366):daily.completed;
  return {...daily,date:current.date,target:current.goal,reviewed,completed};
}
const dayMs=86400000;
export function nextSpacing(previous:CardProgress,correct:boolean,now:number){
  const prior=Number.isFinite(previous.intervalDays)?Math.min(30,Math.max(0,previous.intervalDays!)):0;
  const due=Number.isFinite(previous.dueAt)?previous.dueAt!:0;
  if(correct&&prior>0&&due>now)return {intervalDays:prior,dueAt:due};
  const intervalDays=correct?(prior<1?1:prior<3?3:prior<7?7:prior<14?14:30):1;
  return {intervalDays,dueAt:now+intervalDays*dayMs};
}
interface ReviewItem {course:CourseId;card:SymbolCard}
export function reviewQueue(languages:readonly CourseId[],progress:Progress,daily:DailyPractice,now=new Date()):ReviewItem[]{
  const today=dailyStatus(daily,now),reviewed=new Set(today.reviewed),time=now.getTime();
  const count=(course:CourseId)=>today.reviewed.filter(id=>id.startsWith(course+':')).length;
  function rank(id:string){
    const p=progress[id];
    if(!p?.seen)return 1;
    return (p.dueAt??p.last)<=time?0:2;
  }
  const items=languages.flatMap(course=>courseById[course].cards.filter(card=>validCard(card.id)&&!reviewed.has(card.id)).map(card=>({course,card})));
  return items.sort((a,b)=>rank(a.card.id)-rank(b.card.id)||count(a.course)-count(b.course)
    || (progress[a.card.id]?.dueAt??progress[a.card.id]?.last??0)-(progress[b.card.id]?.dueAt??progress[b.card.id]?.last??0)
    || (progress[b.card.id]?.again??0)-(progress[a.card.id]?.again??0));
}
export function reminderDue(daily:DailyPractice,now=new Date()){
  const status=dailyStatus(daily,now);
  return !!daily.reminderTime&&!status.complete&&daily.dismissedDate!==status.date&&
    `${pad(now.getHours())}:${pad(now.getMinutes())}`>=daily.reminderTime;
}
/** Calendar alerts are scheduled by the user's calendar, not by an unreliable closed PWA timer. */
export function calendarReminder(time:string,now=new Date()){
  if(!validTime(time))throw new Error('Choose a valid reminder time.');
  const [h,m]=time.split(':').map(Number);
  const start=new Date(now);start.setHours(h,m,0,0);
  if(start<=now)start.setDate(start.getDate()+1);
  const stamp=now.toISOString().replace(/[-:]/g,'').replace(/\.\d{3}Z$/,'Z');
  const local=localDay(start).replaceAll('-','')+'T'+pad(h)+pad(m)+'00';
  return ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//SpeakEasy//Practice reminder//EN','BEGIN:VEVENT',
    'UID:speakeasy-daily-practice@davidlwatsonjr.com','DTSTAMP:'+stamp,'DTSTART:'+local,'DURATION:PT10M','RRULE:FREQ=DAILY',
    'SUMMARY:SpeakEasy daily practice','DESCRIPTION:Open SpeakEasy for your daily symbol review.','URL:https://speakeasy.davidlwatsonjr.com/',
    'BEGIN:VALARM','ACTION:DISPLAY','TRIGGER:PT0M','DESCRIPTION:Time for SpeakEasy practice','END:VALARM','END:VEVENT','END:VCALENDAR',''].join('\r\n');
}
