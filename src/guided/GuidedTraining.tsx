import {useEffect,useRef,useState} from 'react';
import {ArrowRight,RotateCcw} from 'lucide-react';
import {BrailleCell,SymbolVisual} from '../components/SymbolVisual';
import {brailleFor,courseById} from '../data/courses';
import {describeSymbol} from '../lib/accessibility';
import {AnswerKeys,DrillHeader,DrillResults,useDrillKeys} from '../training/DrillUI';
import {answerFromKey,REVEAL_AFTER,type Mark} from '../training/drill';
import {playTada,primeTada} from '../training/tada';
import {recallLevels,type RecallDifficulty} from '../lib/wordRecall';
import {GUIDED_LESSONS,GUIDED_QUESTIONS,makeQuestions,expectedDots,dotsMatch,type GuidedCourse,type GuidedQuestion} from './curriculum';
import {readGuided,saveGuided,completeGuided,errorsToReview,type GuidedAttempt,type GuidedProgress} from './progress';
import './guided.css';

type View='home'|'quiz'|'results';
/** The right answer stays up briefly: here, unlike Morse, seeing it is part of the lesson. */
const NEXT_PROMPT_MS=650;
export function GuidedTraining({course,volume}:{course:GuidedCourse;volume:number}){
  const [progress,setProgress]=useState<GuidedProgress>(()=>readGuided(course));
  const [view,setView]=useState<View>('home');
  const [questions,setQuestions]=useState<GuidedQuestion[]>([]);
  const [index,setIndex]=useState(0);
  const [answer,setAnswer]=useState('');
  const [dots,setDots]=useState<number[]>([]);
  const [right,setRight]=useState(false);
  const [tried,setTried]=useState<string[]>([]);
  const [attempts,setAttempts]=useState<GuidedAttempt[]>([]);
  const [lastResult,setLastResult]=useState<{correct:number;total:number;promoted:boolean}|null>(null);
  const [pace,setPace]=useState<RecallDifficulty|'manual'>('manual');
  const [letter,setLetter]=useState<number|null>(null);
  const playbackRef=useRef<HTMLButtonElement>(null);
  const rootRef=useRef<HTMLElement>(null);
  const stageRef=useRef<HTMLDivElement>(null);
  const answerRef=useRef<HTMLInputElement>(null);
  const askedAt=useRef(0);
  const lessons=GUIDED_LESSONS[course];
  const lesson=lessons[progress.lessonIndex];
  const current=questions[index];
  const isRecall=current?.activity==='recall-word';
  const isWord=isRecall||current?.activity==='read-word';
  const playing=isRecall&&letter!==null;
  const marks:Mark[]=attempts.map(a=>a.correct?'clean':'missed');
  const errors=errorsToReview(progress.history).slice(0,4);
  useEffect(()=>{saveGuided(course,progress)},[course,progress]);
  useEffect(()=>{
    if(view!=='quiz')return;
    if(playing)playbackRef.current?.focus();
    else (isWord?answerRef:stageRef).current?.focus();
    askedAt.current=performance.now();
  },[view,index,isWord,playing]);
  const advance=useRef(next);
  advance.current=next;
  useEffect(()=>{
    if(!right)return;
    const timer=window.setTimeout(()=>advance.current(),NEXT_PROMPT_MS);
    return ()=>window.clearTimeout(timer);
  },[right]);
  useEffect(()=>{
    if(!playing||!current||letter===null||pace==='manual')return;
    const timer=window.setTimeout(()=>{
      setLetter(letter+1<current.symbol.length?letter+1:null);
    },recallLevels[pace].milliseconds);
    return ()=>window.clearTimeout(timer);
  },[playing,current,letter,pace]);
  function begin(){
    primeTada();
    setQuestions(makeQuestions(course,progress.lessonIndex,Math.random,errors.map(item=>item.symbol)));
    setLetter(lesson.activity==='recall-word'?0:null);
    setIndex(0);setAnswer('');setDots([]);setRight(false);setTried([]);setAttempts([]);
    setLastResult(null);setView('quiz');
  }
  function submit(value:string){
    if(!current||right||playing)return;
    const composing=current.activity==='compose';
    const response=value.trim().toUpperCase();
    if(!response)return;
    const ok=composing?dotsMatch(expectedDots(current.symbol),dots):response===current.symbol;
    // Only the first answer is graded; the prompt stays until it is answered.
    if(attempts.length===index)setAttempts(items=>[...items,{symbol:current.symbol,given:response,correct:ok,
      responseMs:Math.max(0,Math.round(performance.now()-askedAt.current))}]);
    if(ok)setRight(true);
    else{
      setTried(items=>items.includes(response)?items:[...items,response]);
      answerRef.current?.select();
    }
  }
  function next(){
    if(index+1>=questions.length){
      const result={when:Date.now(),lessonId:lesson.id,correct:attempts.filter(a=>a.correct).length,
        total:attempts.length,attempts};
      const nextProgress=completeGuided(course,progress,result);
      const promoted=nextProgress.lessonIndex>progress.lessonIndex;
      setLastResult({correct:result.correct,total:result.total,promoted});
      setProgress(nextProgress);setView('results');setRight(false);
      playTada(volume,promoted);return;
    }
    setLetter(isRecall?0:null);setIndex(n=>n+1);setAnswer('');setDots([]);setRight(false);setTried([]);
  }
  function toggleDot(dot:number){
    if(!right)setDots(p=>p.includes(dot)?p.filter(n=>n!==dot):[...p,dot].sort());
  }
  useDrillKeys(rootRef,view==='quiz'&&!isWord,event=>{
    if(current?.activity==='compose'){
      if(/^[1-6]$/.test(event.key))toggleDot(Number(event.key));
      else if(event.key==='Enter')submit(dots.join(','));
      else return;
      event.preventDefault();return;
    }
    const symbol=answerFromKey(event.key,lesson.symbols);
    if(symbol){event.preventDefault();submit(symbol);}
  });
  const composing=current?.activity==='compose';
  const revealed=tried.length>=REVEAL_AFTER&&!right;
  const motion=course==='asl'&&!isWord?courseById.asl.cards.find(c=>c.label===current?.symbol)?.motion:undefined;
  const missMessage=!current||!tried.length||right?'':revealed
    ?composing?current.symbol+' is dots '+expectedDots(current.symbol).join(', ')+'.'
      :'It’s '+current.symbol+'.'+(motion?' '+motion:'')
    :composing?'Not quite. Adjust the dots and check again.':'Not '+tried[tried.length-1]+'. Look again.';
  const label=course==='asl'?'ASL Fingerspelling':'Visual Braille';
  return <section ref={rootRef} className="guided-training" aria-label={label+' guided curriculum'}>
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
        {lesson.activity==='recall-word'?<label className="guided-pace">Playback pace
          <select value={pace} onChange={event=>setPace(event.target.value as RecallDifficulty|'manual')}>
            <option value="manual">One handshape at a time</option>
            {Object.entries(recallLevels).map(([value,level])=><option key={value} value={value}>{level.label}</option>)}
          </select>
        </label>:lesson.activity!=='read-word'&&<div className="drill-chips">{lesson.symbols.map(symbol=><span key={symbol}>{symbol}</span>)}</div>}
        <p className="guided-pass-note drill-passes">{[1,2].map(n=><i key={n} className={progress.qualifyingPasses>=n?'done':''} aria-hidden="true"/>)}{progress.qualifyingPasses===2?'Lesson mastered':progress.qualifyingPasses+' of 2 passing sessions (90% accuracy or higher)'} · {GUIDED_QUESTIONS} prompts each</p>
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
    {view==='quiz'&&current&&<div className="drill">
      <DrillHeader title={lesson.title} marks={marks} total={questions.length} endLabel="End lesson"
        onEnd={()=>{setView('home');setRight(false);setLetter(null);}}/>
      <div key={index} ref={stageRef} tabIndex={isWord?undefined:0} role={isWord?'group':'application'}
        aria-label={isWord?'Word prompt':composing?`Build the Braille cell for ${current.symbol}. Keys 1 to 6 toggle dots; Enter checks.`
          :`Which character? ${describeSymbol(course,current.symbol)}. Type your answer.`}
        className={'drill-stage guided-prompt '+(right?'is-right':tried.length?'is-wrong':'')}>
        <div key={tried.length} className="drill-focus guided-focus">
        {current.activity==='read-word'?<>
          <span className="guided-prompt-caption">READ THE BRAILLE WORD</span>
          <div className="guided-word-cells" role="group" aria-label="Braille word">
            {[...current.symbol].map((character,position)=><BrailleCell key={position} dots={brailleFor(character)![0]}/>)}
          </div>
        </>:isRecall?<>
          <span className="guided-prompt-caption">{playing?'WATCH THE HANDSHAPES':'WHAT WAS THE WORD?'}</span>
          {playing&&letter!==null&&<>
            <div aria-live={pace==='manual'?'polite':'off'} aria-atomic="true">
              <SymbolVisual key={letter} course="asl" card={courseById.asl.cards.find(card=>card.label===current.symbol[letter])!}/>
            </div>
            <small>Handshape {letter+1} of {current.symbol.length}</small>
          </>}
        </>:current.activity==='recognize'?<>
          <span className="guided-prompt-caption">WHICH CHARACTER?</span>
          <SymbolVisual key={course+current.symbol} course={course}
            card={courseById[course].cards.find(c=>c.label===current.symbol)!}/>
          {course==='braille'&&<small>Identify the six-dot cell{current.symbol.match(/[0-9]/)?' (including number indicator)':''}.</small>}
        </>:<>
          <span className="guided-prompt-caption">BUILD THE BRAILLE CELL FOR</span>
          <strong className="guided-target">{current.symbol}</strong>
          <BrailleCell dots={dots}/>
        </>}
        </div>
        {!playing&&<p className="drill-line" aria-hidden="true">{right?current.symbol+' — yes!':missMessage}</p>}
      </div>
      <span className="sr-only" role="status">{missMessage||(composing&&!right&&dots.length?'Dots '+dots.join(', '):'')}</span>
      {!right&&isRecall&&<div className="guided-playback">
        {playing&&letter!==null?pace==='manual'?
          <button ref={playbackRef} className="secondary-action" onClick={()=>setLetter(letter+1<current.symbol.length?letter+1:null)}>
            {letter+1<current.symbol.length?'Next handshape':'Enter word'}
          </button>:<button ref={playbackRef} className="secondary-action" onClick={()=>setPace('manual')}>Pause playback</button>:
          <button className="secondary-action" onClick={()=>setLetter(0)}><RotateCcw size={16}/> Replay word</button>}
      </div>}
      {current.activity==='recognize'?<>
        <AnswerKeys symbols={lesson.symbols} tried={tried} right={right?current.symbol:null} hint={revealed?current.symbol:null} onPick={submit}/>
        <p className="drill-hint">Type or tap your answer. A right answer moves straight on.</p>
      </>:composing?<div className="guided-compose" role="group" aria-label="Choose raised dots">
        <div className="guided-dot-choices">{[1,4,2,5,3,6].map(num=><button type="button" key={num} aria-pressed={dots.includes(num)}
          className={dots.includes(num)?'pressed':''} onMouseDown={e=>e.preventDefault()} onClick={()=>toggleDot(num)}>
          Dot {num}</button>)}</div>
        <div className="guided-compose-actions">
        <button className="primary-action" disabled={!dots.length||right} onMouseDown={e=>e.preventDefault()} onClick={()=>submit(dots.join(','))}>Check cell</button>
        <button className="secondary-action" onMouseDown={e=>e.preventDefault()} onClick={()=>{if(!right)setDots([]);}}><RotateCcw size={16}/> Clear dots</button>
        </div>
        <p className="drill-hint">Keys <kbd>1</kbd>–<kbd>6</kbd> toggle dots, <kbd>Enter</kbd> checks</p>
      </div>:!playing&&<form className="drill-word" onSubmit={e=>{e.preventDefault();submit(answer);}}>
        <input ref={answerRef} aria-label="Type the word" placeholder="Type the word" value={answer} readOnly={right} maxLength={9} autoCapitalize="characters"
          autoComplete="off" spellCheck={false} onChange={e=>setAnswer(e.target.value.toUpperCase().replace(/[^A-Z]/g,''))}/>
        <button className="primary-action" type="submit" disabled={!answer||right}>Check</button>
      </form>}
    </div>}
    {view==='results'&&lastResult&&<DrillResults title="Lesson complete" marks={marks} total={questions.length} celebrate unlocked={lastResult.promoted}
      note={lastResult.promoted?'Up next: '+lesson.title+'.'
        :progress.qualifyingPasses===2?'Lesson mastered.'
        :lastResult.correct/lastResult.total>=.9?'Passing session recorded. Two in a row unlock the next lesson.'
        :'Reach 90% on first answers, twice in a row, to unlock the next lesson.'}
      stats={[{label:'Avg. response',value:(attempts.reduce((sum,a)=>sum+a.responseMs,0)/Math.max(1,attempts.length)/1000).toFixed(1)+'s'}]}
      missed={attempts.filter(a=>!a.correct).map(a=>a.symbol)}>
      <button className="secondary-action" onClick={()=>setView('home')}>Training home</button>
      <button className="primary-action" onClick={begin}>{lastResult.promoted?'Next lesson':'Practice again'} <ArrowRight size={16}/></button>
    </DrillResults>}
  </section>;
}
