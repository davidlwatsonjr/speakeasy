import {useEffect,useRef,type ReactNode,type RefObject} from 'react';
import {Flame} from 'lucide-react';
import {bestStreak,currentStreak,resultHeadline,type Mark} from './drill';
import './drill.css';

/** Hears keys while focus is in the drill or nowhere in particular, so a stray click never deafens it. */
export function useDrillKeys(root:RefObject<HTMLElement|null>,active:boolean,onKey:(event:KeyboardEvent)=>void){
  const latest=useRef(onKey);
  latest.current=onKey;
  useEffect(()=>{
    if(!active)return;
    const listen=(event:KeyboardEvent)=>{
      const target=event.target as HTMLElement;
      if(event.repeat||event.ctrlKey||event.metaKey||event.altKey||document.querySelector('dialog[open]'))return;
      if(target!==document.body&&!root.current?.contains(target))return;
      if(target.closest('input,select,textarea'))return;
      if((event.key===' '||event.key==='Enter')&&target.closest('button'))return;
      latest.current(event);
    };
    window.addEventListener('keydown',listen);
    return ()=>window.removeEventListener('keydown',listen);
  },[active,root]);
}

export function DrillHeader({title,marks,total,endLabel,onEnd}:{title:string;marks:readonly Mark[];total:number;endLabel:string;onEnd:()=>void}){
  const streak=currentStreak(marks);
  return <div className="drill-header">
    <div className="drill-header-row">
      <h2>{title}</h2>
      {streak>=3&&<span className="drill-streak" key={streak}><Flame size={16} aria-hidden="true"/> {streak}<span className="sr-only"> in a row</span></span>}
      <button type="button" className="drill-end" onClick={onEnd}>{endLabel}</button>
    </div>
    <DrillTrack marks={marks} total={total}/>
  </div>;
}
export function DrillTrack({marks,total}:{marks:readonly Mark[];total:number}){
  return <div className="drill-track" role="img"
    aria-label={marks.length+' of '+total+' answered, '+marks.filter(m=>m==='clean').length+' right first time'}>
    {Array.from({length:total},(_,i)=><span key={i} className={marks[i]??''}/>)}
  </div>;
}
/** Touch and switch-access equivalent of the keyboard. */
export function AnswerKeys({symbols,tried,right,hint,onPick}:{symbols:readonly string[];tried:readonly string[];right:string|null;hint:string|null;onPick:(symbol:string)=>void}){
  return <div className="drill-keys" role="group" aria-label="Answers">
    {symbols.map(symbol=><button type="button" key={symbol} onMouseDown={e=>e.preventDefault()} onClick={()=>onPick(symbol)}
      aria-label={tried.includes(symbol)?symbol+', already tried':symbol}
      className={symbol===right?'right':symbol===hint?'hint':tried.includes(symbol)?'tried':''}>{symbol}</button>)}
  </div>;
}
export function DrillResults({title,marks,total,celebrate,unlocked,note,stats,missed,children}:{
  title:string;marks:readonly Mark[];total:number;celebrate:boolean;unlocked:boolean;note:string;
  stats:readonly {label:string;value:string}[];missed:readonly string[];children:ReactNode}){
  const heading=useRef<HTMLHeadingElement>(null);
  useEffect(()=>heading.current?.focus(),[]);
  const right=marks.filter(m=>m==='clean').length;
  const percent=marks.length?Math.round(right/marks.length*100):0;
  return <div className="drill-results">
    {celebrate&&<div className="drill-confetti" aria-hidden="true">{Array.from({length:28},(_,i)=>
      <span key={i} style={{left:(i*37%100)+'%',animationDelay:(i%7)*70+'ms',animationDuration:1500+(i*53%900)+'ms'}}/>)}</div>}
    <h2 ref={heading} tabIndex={-1}>{title}</h2>
    <div className="drill-score">
      <svg viewBox="0 0 120 120" aria-hidden="true">
        <circle cx="60" cy="60" r="52"/><circle cx="60" cy="60" r="52" pathLength={100} strokeDasharray={percent+' 100'}/>
      </svg>
      <strong>{percent}%</strong>
    </div>
    <p className="drill-headline">{unlocked?'New lesson unlocked!':resultHeadline(percent)}</p>
    <p className="drill-note">{note}</p>
    <DrillTrack marks={marks} total={total}/>
    <dl className="drill-stats">
      {[{label:'Right first time',value:right+'/'+marks.length},{label:'Best streak',value:String(bestStreak(marks))},...stats].map(item=>
        <div key={item.label}><dt>{item.label}</dt><dd>{item.value}</dd></div>)}
    </dl>
    {missed.length>0&&<p className="drill-missed">Worth another look: {[...new Set(missed)].map(symbol=><b key={symbol}>{symbol}</b>)}</p>}
    <div className="drill-actions">{children}</div>
  </div>;
}
