import {useEffect,useRef,useState} from 'react';
import {ArrowRight,Check,RotateCcw} from 'lucide-react';
import {BrailleCell,SymbolVisual} from '../components/SymbolVisual';
import {courseById} from '../data/courses';
import {GUIDED_LESSONS,GUIDED_QUESTIONS,makeQuestions,expectedDots,dotsMatch,type GuidedCourse,type GuidedQuestion} from './curriculum';
import {readGuided,saveGuided,completeGuided,errorsToReview,type GuidedAttempt,type GuidedProgress} from './progress';
import './guided.css';

type View='home'|'quiz'|'results';
export function GuidedTraining({course}:{course:GuidedCourse}){
  const [progress,setProgress]=useState<GuidedProgress>(()=>readGuided(course));
  const [view,setView]=useState<View>('home');
  const [questions,setQuestions]=useState<GuidedQuestion[]>([]);
  const [index,setIndex]=useState(0);
  const [answer,setAnswer]=useState('');
  const [dots,setDots]=useState<number[]>([]);
  const [feedback,setFeedback]=useState<boolean|null>(null);
  const [attempts,setAttempts]=useState<GuidedAttempt[]>([]);
  const [lastResult,setLastResult]=useState<{correct:number;total:number;promoted:boolean}|null>(null);
  const answerRef=useRef<HTMLInputElement>(null);
  const nextRef=useRef<HTMLButtonElement>(null);
  const askedAt=useRef(0);
  const lessons=GUIDED_LESSONS[course];
  const lesson=lessons[progress.lessonIndex];
  const current=questions[index];
  const correct=attempts.filter(a=>a.correct).length;
  const errors=errorsToReview(progress.history).slice(0,4);
  useEffect(()=>{saveGuided(course,progress)},[course,progress]);
  useEffect(()=>{
    if(view==='quiz'&&feedback===null){
      if(current?.activity==='recognize')answerRef.current?.focus();
      askedAt.current=performance.now();
    }else if(view==='quiz'&&feedback!==null)nextRef.current?.focus();
  },[view,index,feedback,current?.activity]);
  function begin(){
    setQuestions(makeQuestions(course,progress.lessonIndex));
    setIndex(0);setAnswer('');setDots([]);setFeedback(null);setAttempts([]);
    setLastResult(null);setView('quiz');
  }
  function submit(){
    if(!current||feedback!==null)return;
    const response=current.activity==='compose' ? dots.join(',') : answer.trim().toUpperCase();
    if(current.activity==='recognize'&&!response)return;
    const ok=current.activity==='compose'
      ? dotsMatch(expectedDots(current.symbol),dots)
      : response===current.symbol;
    setAttempts(items=>[...items,{symbol:current.symbol,given:response,correct:ok,
      responseMs:Math.max(0,Math.round(performance.now()-askedAt.current))}]);
    setFeedback(ok);
  }
  function next(){
    if(feedback===null)return;
    if(index+1>=questions.length){
      const result={when:Date.now(),lessonId:lesson.id,correct:attempts.filter(a=>a.correct).length,
        total:attempts.length,attempts};
      const nextProgress=completeGuided(course,progress,result);
      setLastResult({correct:result.correct,total:result.total,promoted:nextProgress.lessonIndex>progress.lessonIndex});
      setProgress(nextProgress);setView('results');return;
    }
    setIndex(n=>n+1);setAnswer('');setDots([]);setFeedback(null);
  }
  const label=course==='asl'?'ASL Fingerspelling':'Visual Braille';
  return <section className="guided-training" aria-label={label+' guided curriculum'}>
    {view==='home'&&<>
      <div className="guided-header"><div><h2>{label} Training</h2>
        <p>{course==='braille'?'Learn to interpret visual six-dot Braille patterns. This does not teach tactile reading.':
          'Learn the fingerspelling alphabet. Full American Sign Language includes grammar, vocabulary, expression and Deaf culture.'}</p>
        </div><span className="guided-level">Lesson {progress.lessonIndex+1}/{lessons.length}</span>
      </div>
      <div className="guided-lesson-card">
        <h3>{lesson.title}</h3><p>{lesson.description}</p>
        <p>{lesson.focus}</p>
        {course==='braille'&&<div className="guided-braille-map" aria-label="Braille dot positions: left column one two three; right column four five six">
          <div><b>1</b><b>4</b></div><div><b>2</b><b>5</b></div><div><b>3</b><b>6</b></div>
        </div>}
        <p className="guided-lesson-characters">This lesson: {lesson.symbols.join(' ')}</p>
        <p className="guided-pass-note">{progress.qualifyingPasses} of 2 passing sessions (90% accuracy or higher) · {GUIDED_QUESTIONS} prompts each</p>
        <button className="primary-action" onClick={begin}>Start lesson <ArrowRight size={17}/></button>
      </div>
      <div className="guided-milestones">
        <h3>Learning path</h3>
        <ol>{lessons.map((item,i)=><li key={item.id} className={i===progress.lessonIndex?'current':''}>
          <span>{i<progress.lessonIndex?'✓':i+1}</span>
          <div><strong>{item.title}</strong><small>{i<progress.lessonIndex?'Completed':i===progress.lessonIndex?'Current lesson':'Locked'}</small></div>
        </li>)}</ol>
      </div>
      {errors.length>0&&<div className="guided-review"><h3>Worth reviewing</h3><p>{errors.map(x=>x.symbol+' ('+x.mistakes+' missed)').join(' · ')}</p></div>}
      <p className="guided-scope">{course==='asl'
        ?'ASL letters J and Z involve movement; illustrations are reference aids, not a substitute for instruction from fluent signers.'
        :'This is visual Braille learning. Tactile proficiency requires actual raised-dot materials and practice.'}</p>
    </>}
    {view==='quiz'&&current&&<>
      <div className="guided-quiz-top"><div><h2>{lesson.title}</h2><p>Question {index+1} of {questions.length} · {correct} correct</p></div>
        <button className="guided-end" onClick={()=>{setView('home');setFeedback(null);}}>End lesson</button>
      </div>
      <div className="guided-meter" role="progressbar" aria-label="Guided lesson questions completed" aria-valuemin={0}
        aria-valuemax={questions.length} aria-valuenow={index}><span style={{width:index/questions.length*100+'%'}}/></div>
      <div className="guided-prompt">
        {current.activity==='recognize'?<>
          <span className="guided-prompt-caption">WHICH CHARACTER?</span>
          <SymbolVisual key={course+current.symbol} course={course}
            card={courseById[course].cards.find(c=>c.label===current.symbol)!}/>
          {course==='braille'&&<small>Identify the six-dot cell{current.symbol.match(/[0-9]/)?' (including number indicator)':''}.</small>}
        </>:<>
          <span className="guided-prompt-caption">BUILD THE BRAILLE CELL FOR</span>
          <strong className="guided-target">{current.symbol}</strong>
          <BrailleCell dots={dots}/>
          <small>Toggle the six raised dots. Dots are numbered left 1–3, right 4–6.</small>
        </>}
      </div>
      {feedback===null?current.activity==='recognize'?<form className="guided-answer" onSubmit={e=>{e.preventDefault();submit();}}>
        <label htmlFor="guided-answer">Type the character</label>
        <div><input ref={answerRef} id="guided-answer" value={answer} maxLength={1} autoCapitalize="characters"
          autoComplete="off" spellCheck={false} onChange={e=>setAnswer(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g,''))}/>
          <button className="primary-action" type="submit" disabled={!answer}>Check</button></div>
      </form>:<div className="guided-compose" role="group" aria-label="Choose raised dots">
        <div className="guided-dot-choices">{[1,4,2,5,3,6].map(num=><button type="button" key={num} aria-pressed={dots.includes(num)}
          className={dots.includes(num)?'pressed':''} onClick={()=>setDots(p=>p.includes(num)?p.filter(n=>n!==num):[...p,num].sort())}>
          Dot {num}</button>)}</div>
        <button className="primary-action" onClick={submit}>Check cell</button>
        <button className="secondary-action" onClick={()=>setDots([])}><RotateCcw size={16}/> Clear dots</button>
      </div>:<div className={'guided-feedback '+(feedback?'correct':'incorrect')} role="status">
        <strong>{feedback?'Correct':'Not quite'}</strong>
        <span>{current.activity==='compose'
          ? 'The correct cell for '+current.symbol+' contains dots '+expectedDots(current.symbol).join(', ')+'.'
          : 'The answer was '+current.symbol+'.'}
          {course==='asl'&&courseById.asl.cards.find(c=>c.label===current.symbol)?.motion
            ? ' '+courseById.asl.cards.find(c=>c.label===current.symbol)?.motion :''}</span>
        <button ref={nextRef} className="primary-action" onClick={next}>{index+1>=questions.length?'View results':'Next'} <ArrowRight size={16}/></button>
      </div>}
    </>}
    {view==='results'&&lastResult&&<>
      <h2>Lesson results</h2>
      <div className="guided-result"><strong>{lastResult.correct}/{lastResult.total}</strong><span>Correct · {Math.round(lastResult.correct/lastResult.total*100)}% accuracy</span></div>
      <p>{lastResult.promoted?'New lesson unlocked!':
        lastResult.correct/lastResult.total>=.9?'Passing session recorded. Two successful sessions unlock the next lesson.':
        'Keep practicing these patterns. Another accurate session can improve recognition.'}</p>
      <div className="guided-result-actions"><button className="secondary-action" onClick={()=>setView('home')}>Training home</button>
        <button className="primary-action" onClick={begin}><Check size={16}/> Practice again</button></div>
    </>}
  </section>;
}
