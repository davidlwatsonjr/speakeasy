import { showBackDialog } from '../modal-history.js';
import {useEffect,useRef,useState} from 'react';
import {CalendarDays,Check,Flame,X} from 'lucide-react';
import {SymbolVisual} from './SymbolVisual';
import {useBackdropDismiss} from './dialog-dismiss';
import {dailyStatus,reviewQueue,reminderDue,calendarReminder,dailyGoals,type DailyPractice as DailyState} from '../lib/dailyPractice';
import type {Preferences} from '../lib/storage';
import {languageLabel} from '../lib/languageSelection';
import type {CourseId,SymbolCard} from '../data/courses';

export function usePracticeClock(){
  const [,setNow]=useState(()=>new Date());
  useEffect(()=>{
    const refresh=()=>setNow(new Date());
    const timer=window.setInterval(refresh,30000);
    window.addEventListener('focus',refresh);
    document.addEventListener('visibilitychange',refresh);
    return()=>{window.clearInterval(timer);window.removeEventListener('focus',refresh);document.removeEventListener('visibilitychange',refresh);};
  },[]);
  return new Date();
}
function ReviewCard({course,card,onGrade}:{course:CourseId;card:SymbolCard;onGrade:(id:string,correct:boolean)=>void}){
  const [revealed,setRevealed]=useState(false);
  const revealRef=useRef<HTMLButtonElement>(null);
  const againRef=useRef<HTMLButtonElement>(null);
  useEffect(()=>{revealRef.current?.focus({preventScroll:true});},[]);
  return <div className="daily-review-card">
    <span className="daily-language">{languageLabel(course)}</span>
    <div className="daily-symbol"><SymbolVisual course={course} card={card}/></div>
    {revealed?<><p className="daily-answer" role="status">{card.label}</p>
      <div className="daily-actions">
        <button ref={againRef} className="secondary-action" onClick={()=>onGrade(card.id,false)}>Again</button>
        <button className="primary-action" onClick={()=>onGrade(card.id,true)}>Got it <Check size={16} aria-hidden="true"/></button>
      </div></>:<button ref={revealRef} className="primary-action" onClick={()=>{setRevealed(true);requestAnimationFrame(()=>againRef.current?.focus());}}>Reveal answer</button>}
  </div>;
}
export function DailyPractice({prefs,now,open,onOpen,onClose,onGrade,onDismiss,showReminder}:{prefs:Preferences;now:Date;open:boolean;onOpen:()=>void;onClose:()=>void;onGrade:(id:string,correct:boolean)=>void;onDismiss:()=>void;showReminder:boolean}){
  const dialog=useRef<HTMLDialogElement>(null),trigger=useRef<HTMLButtonElement>(null),doneRef=useRef<HTMLButtonElement>(null);
  const status=dailyStatus(prefs.daily,now);
  const next=reviewQueue(prefs.selectedCourses,prefs.progress,prefs.daily,now)[0];
  const done=status.complete||!next;
  const backdrop=useBackdropDismiss(onClose);
  useEffect(()=>{
    if(open&&!dialog.current?.open)showBackDialog(dialog.current);
    if(!open&&dialog.current?.open){dialog.current.close();trigger.current?.focus({preventScroll:true});}
  },[open]);
  useEffect(()=>{if(open&&done)doneRef.current?.focus({preventScroll:true});},[open,done]);
  return <>
    <div className="daily-entry">
      <button type="button" ref={trigger} className="daily-entry-button" aria-haspopup="dialog" onClick={onOpen}>
        {status.complete?<Check size={17} aria-hidden="true"/>:<CalendarDays size={17} aria-hidden="true"/>}
        <span>Daily practice</span><span className="daily-count">{Math.min(status.count,status.goal)}/{status.goal}</span>
        {status.streak>0&&<span className="daily-streak" aria-label={status.streak+' day streak'}><Flame size={15} aria-hidden="true"/>{status.streak}</span>}
      </button>
      {showReminder&&reminderDue(prefs.daily,now)&&<div className="daily-reminder" role="status"><span>Time for your daily practice.</span><button type="button" aria-label="Dismiss practice reminder for today" className="icon-button" onClick={onDismiss}><X size={16}/></button></div>}
    </div>
    <dialog ref={dialog} className="modal daily-dialog" aria-labelledby="daily-title" onCancel={e=>{e.preventDefault();onClose();}} {...backdrop}>
      <div className="modal-top"><h2 id="daily-title">Daily practice</h2><button type="button" aria-label="Close daily practice" className="icon-button" onClick={onClose}><X size={18}/></button></div>
      <div className="modal-scroll daily-content">
        <div className="daily-overview"><strong>{Math.min(status.count,status.goal)} of {status.goal} symbols reviewed</strong><span><Flame size={16} aria-hidden="true"/> {status.streak} day streak</span></div>
        <div className="progress-track" role="progressbar" aria-label="Daily review goal" aria-valuenow={Math.min(status.count,status.goal)} aria-valuemin={0} aria-valuemax={status.goal}><span style={{width:Math.min(100,status.count/status.goal*100)+'%'}}/></div>
        {done?<div className="daily-complete">
          <Check size={32} aria-hidden="true"/><h3>{status.complete?'Daily goal complete!':'All available symbols reviewed'}</h3>
          <p>{status.complete?'Come back tomorrow for your next review. You can keep practicing in Study or Test.':'Select another language to continue, or come back tomorrow.'}</p>
        </div>:<><p className="daily-help">Recall the symbol, reveal its answer, and rate how well you remembered it.</p>
          <ReviewCard key={next.card.id} course={next.course} card={next.card} onGrade={onGrade}/></>}
      </div>
      <div className="modal-actions"><button ref={doneRef} type="button" className="primary-action" onClick={onClose}>{done?"Done":"Close"}</button></div>
    </dialog>
  </>;
}

export function DailySettings({daily,now,onChange}:{daily:DailyState;now:Date;onChange:(daily:DailyState)=>void}){
  const [time,setTime]=useState(daily.reminderTime||'09:00');
  const status=dailyStatus(daily,now);
  function download(){
    const url=URL.createObjectURL(new Blob([calendarReminder(time)],{type:'text/calendar;charset=utf-8'}));
    const a=document.createElement('a');a.href=url;a.download='speakeasy-daily-practice.ics';a.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  return <div className="settings-section daily-settings">
    <h3>Daily practice</h3>
    <div className="daily-goal-setting" role="group" aria-label="Daily symbol goal">
      {dailyGoals.map(goal=><button key={goal} type="button" className="secondary-action" aria-pressed={daily.goal===goal} onClick={()=>onChange({...daily,goal})}>{goal}</button>)}
    </div>
    <p className="daily-help">{status.count>0&&status.goal!==daily.goal?'Your new goal starts tomorrow.':'Review a few symbols each day in Study or Test; repeated symbols count once.'}</p>
    <label className="setting-check"><input type="checkbox" checked={!!daily.reminderTime} onChange={e=>onChange({...daily,reminderTime:e.target.checked?time:'',dismissedDate:''})}/>Daily practice reminder</label>
    <label className="daily-time">Reminder time <input type="time" value={time} onChange={e=>{if(!e.target.value)return;setTime(e.target.value);if(daily.reminderTime)onChange({...daily,reminderTime:e.target.value,dismissedDate:''});}}/></label>
    <p className="daily-help">In-app reminders appear when SpeakEasy is open. For alerts when it is closed, import a recurring reminder into your calendar; manage or remove it there.</p>
    <button type="button" className="secondary-action" onClick={download}><CalendarDays size={17} aria-hidden="true"/> Add calendar reminder</button>
  </div>;
}
