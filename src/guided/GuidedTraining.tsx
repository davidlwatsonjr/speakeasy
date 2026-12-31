import {useEffect,useRef,useState} from 'react';
import {ArrowRight,Eye,RotateCcw,Zap} from 'lucide-react';
import {BrailleCell,SymbolVisual} from '../components/SymbolVisual';
import {brailleFor,courseById} from '../data/courses';
import {describeSymbol} from '../lib/accessibility';
import {AnswerKeys,DrillHeader,DrillResults,useDrillKeys} from '../training/DrillUI';
import {answerFromKey,REVEAL_AFTER,type Mark} from '../training/drill';
import {playTada,primeTada} from '../training/tada';
import {recallLevels,type RecallDifficulty} from '../lib/wordRecall';
import {GUIDED_LESSONS,GUIDED_QUESTIONS,makeQuestions,makeFlashQuestions,lessonOptions,reviewSymbols,expectedDots,dotsMatch,dotFromKey,type GuidedCourse,type GuidedQuestion} from './curriculum';
import {readGuided,saveGuided,completeGuided,errorsToReview,symbolStats,type GuidedAttempt,type GuidedProgress} from './progress';
import './guided.css';

type View='home'|'quiz'|'results';
/** The right answer stays up briefly: here, unlike Morse, seeing it is part of the lesson. */
const NEXT_PROMPT_MS=650;
type Drill='lesson'|'flash';
const FLASH_LEVELS={slow:{label:'2 seconds',ms:2000},medium:{label:'1 second',ms:1000},fast:{label:'Half a second',ms:500}};
type FlashLevel=keyof typeof FLASH_LEVELS;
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
  const [lastResult,setLastResult]=useState<{correct:number;total:number;promoted:boolean;finished:boolean}|null>(null);
  const [drill,setDrill]=useState<Drill>('lesson');
  const [flash,setFlash]=useState<FlashLevel>('slow');
  const [shown,setShown]=useState(true);
  const [looks,setLooks]=useState(0);
  // Words play by themselves unless the device asks for less motion.
  const [pace,setPace]=useState<RecallDifficulty|'manual'>(()=>window.matchMedia('(prefers-reduced-motion: reduce)').matches?'manual':'easy');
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
  const review=reviewSymbols(course,progress.lessonIndex);
  const keys=(drill==='flash'?lessonOptions(course,progress.lessonIndex):[...review,...lesson.symbols]).slice().sort();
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
  useEffect(()=>{
    if(view!=='quiz'||drill!=='flash'||!shown||right)return;
    const timer=window.setTimeout(()=>setShown(false),FLASH_LEVELS[flash].ms);
    return ()=>window.clearTimeout(timer);
  },[view,drill,shown,right,flash,index,looks]);
  function begin(kind:Drill){
    primeTada();
    const stats=symbolStats(progress.history);
    const prompts=kind==='flash'?makeFlashQuestions(course,progress.lessonIndex,Math.random,stats)
      :makeQuestions(course,progress.lessonIndex,Math.random,errors.map(item=>item.symbol),stats);
    // Fetched ahead so loading never eats into a flash.
    if(course==='asl')for(const letter of new Set(prompts.flatMap(prompt=>[...prompt.symbol])))new Image().src='/asl/'+letter.toLowerCase()+'.svg';
    setDrill(kind);setQuestions(prompts);setShown(true);setLooks(0);
    setLetter(prompts[0].activity==='recall-word'?0:null);
    setIndex(0);setAnswer('');setDots([]);setRight(false);setTried([]);setAttempts([]);
    setLastResult(null);setView('quiz');
  }
  /** Only the first answer is graded; the prompt stays until it is answered. */
  function grade(given:string,correct:boolean){
    if(attempts.length===index)setAttempts(items=>[...items,{symbol:current.symbol,given,correct,
      responseMs:Math.max(0,Math.round(performance.now()-askedAt.current))}]);
  }
  /** Each dot answers for itself: a wrong one shows at once, and the last right one finishes the cell. */
  function raiseDot(dot:number){
    if(!current||right||dots.includes(dot))return;
    const expected=expectedDots(current.symbol),cell=[...dots,dot].sort();
    if(!expected.includes(dot)){
      grade(cell.join(','),false);
      setTried(items=>items.includes(String(dot))?items:[...items,String(dot)]);
      return;
    }
    setDots(cell);
    if(dotsMatch(expected,cell)){grade(cell.join(','),true);setRight(true);}
  }
  function lookAgain(){
    if(right)return;
    setShown(true);setLooks(n=>n+1);
  }
  function type(value:string){
    const word=value.toUpperCase().replace(/[^A-Z]/g,'');
    setAnswer(word);
    if(word===current?.symbol)submit(word);
  }
  function submit(value:string){
    if(!current||right||playing)return;
    const response=value.trim().toUpperCase();
    if(!response)return;
    const ok=response===current.symbol;
    grade(response,ok);
    if(ok)setRight(true);
    else{
      setTried(items=>items.includes(response)?items:[...items,response]);
      answerRef.current?.select();
    }
  }
  function next(){
    if(index+1>=questions.length){finish(true);return;}
    setLetter(isRecall?0:null);setIndex(n=>n+1);setAnswer('');setDots([]);setRight(false);setTried([]);setShown(true);setLooks(0);
  }
  function finish(finished:boolean){
    const result={when:Date.now(),lessonId:drill==='flash'?'quick-recognition':lesson.id,correct:attempts.filter(a=>a.correct).length,
      total:attempts.length,attempts};
    const nextProgress=completeGuided(course,progress,result);
    const promoted=nextProgress.lessonIndex>progress.lessonIndex;
    setLastResult({correct:result.correct,total:result.total,promoted,finished});
    setProgress(nextProgress);setView('results');setRight(false);setLetter(null);
    if(finished)playTada(volume,promoted);
  }
  function leave(){
    // Once every prompt is graded the session counts, even if the last miss was left open.
    if(attempts.length)finish(attempts.length===questions.length);
    else{setView('home');setRight(false);setLetter(null);}
  }
  useDrillKeys(rootRef,view==='quiz'&&(!isWord||playing),event=>{
    if(playing){
      // Typing early means the word is already known: stop the playback and start the answer.
      if(!/^[a-z]$/i.test(event.key))return;
      event.preventDefault();setLetter(null);setAnswer(event.key.toUpperCase());return;
    }
    if(current?.activity==='compose'){
      const dot=dotFromKey(event.key);
      if(dot){event.preventDefault();raiseDot(dot);}
      return;
    }
    if(drill==='flash'&&event.key===' '){event.preventDefault();lookAgain();return;}
    const symbol=answerFromKey(event.key,keys);
    if(symbol){event.preventDefault();submit(symbol);}
  });
  const composing=current?.activity==='compose';
  const revealed=tried.length>=REVEAL_AFTER&&!right;
  const motion=course==='asl'&&!isWord?courseById.asl.cards.find(c=>c.label===current?.symbol)?.motion:undefined;
  const showsShapes=lesson.activity==='recognize'&&lesson.symbols.length<=12;
  const missMessage=!current||!tried.length||right?'':revealed
    ?composing?current.symbol+' is dots '+expectedDots(current.symbol).join(', ')+'.'
      :'It’s '+current.symbol+'.'+(motion?' '+motion:'')
    :composing?'Dot '+tried[tried.length-1]+' isn’t in '+current.symbol+'. Try another.':'Not '+tried[tried.length-1]+(drill==='flash'?'. Try again.':'. Look again.');
  const visible=drill!=='flash'||shown||right||revealed;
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
        </label>:lesson.activity!=='read-word'&&(showsShapes?<div className="guided-shapes">{lesson.symbols.map(symbol=><div key={symbol}>
          <SymbolVisual course={course} card={courseById[course].cards.find(c=>c.label===symbol)!} compact/><b>{symbol}</b></div>)}</div>
          :<div className="drill-chips">{lesson.symbols.map(symbol=><span key={symbol}>{symbol}</span>)}</div>)}
        {review.length>0&&<p>Earlier letters come back too, favoring the ones you miss.</p>}
        <p className="guided-pass-note drill-passes">{[1,2].map(n=><i key={n} className={progress.qualifyingPasses>=n?'done':''} aria-hidden="true"/>)}{progress.qualifyingPasses===2?'Lesson mastered':progress.qualifyingPasses+' of 2 passing sessions (90% accuracy or higher)'} · {GUIDED_QUESTIONS} prompts each</p>
        <button className="primary-action" onClick={()=>begin('lesson')}>Start lesson <ArrowRight size={17}/></button>
      </div>
      <div className="guided-lesson-card">
        <h3>Quick recognition</h3>
        <p>Each {course==='asl'?'handshape':'cell'} flashes, then disappears. 15 prompts from everything learned so far, favoring the ones you miss.</p>
        <label className="guided-pace">Flash length
          <select value={flash} onChange={event=>setFlash(event.target.value as FlashLevel)}>
            {Object.entries(FLASH_LEVELS).map(([value,level])=><option key={value} value={value}>{level.label}</option>)}
          </select>
        </label>
        <button className="secondary-action" onClick={()=>begin('flash')}><Zap size={16}/> Practice</button>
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
      <DrillHeader title={drill==='flash'?'Quick recognition':lesson.title} marks={marks} total={questions.length}
        endLabel={drill==='flash'?'End practice':'End lesson'} onEnd={leave}/>
      <div key={index} ref={stageRef} tabIndex={isWord?undefined:0} role={isWord?'group':'application'}
        aria-label={isWord?'Word prompt':composing?`Build the Braille cell for ${current.symbol}. Keys 1 to 6 raise dots.`
          :`Which character? ${describeSymbol(course,current.symbol)}. Type your answer.${drill==='flash'?' Space shows it again.':''}`}
        className={'drill-stage guided-prompt '+(right?'is-right':tried.length?'is-wrong':'')}>
        <div key={tried.length} className={'drill-focus guided-focus'+(drill==='flash'?' is-flash':'')}>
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
          {visible?<SymbolVisual key={course+current.symbol} course={course}
            card={courseById[course].cards.find(c=>c.label===current.symbol)!}/>
            :<div className="drill-orb"><strong aria-hidden="true">?</strong></div>}
          {course==='braille'&&visible&&<small>Identify the six-dot cell{current.symbol.match(/[0-9]/)?' (including number indicator)':''}.</small>}
        </>:<>
          <span className="guided-prompt-caption">BUILD THE BRAILLE CELL FOR</span>
          <strong className="guided-target">{current.symbol}</strong>
          <div className="guided-dot-choices" role="group" aria-label="Choose raised dots">{[1,4,2,5,3,6].map(dot=>
            <button type="button" key={dot} aria-label={'Dot '+dot+(tried.includes(String(dot))?', not in this cell':'')} aria-pressed={dots.includes(dot)}
              className={dots.includes(dot)?'pressed':tried.includes(String(dot))?'tried':revealed&&expectedDots(current.symbol).includes(dot)?'hint':''}
              onMouseDown={e=>e.preventDefault()} onClick={()=>raiseDot(dot)}>{dot}</button>)}</div>
        </>}
        </div>
        {!playing&&<p className="drill-line" aria-hidden="true">{right?current.symbol+' — yes!':missMessage}</p>}
        {drill==='flash'&&<button type="button" className="secondary-action" onMouseDown={e=>e.preventDefault()} onClick={lookAgain}>
          <Eye size={17}/> Look again{looks>0?' ('+looks+')':''}</button>}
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
        <AnswerKeys symbols={keys} tried={tried} right={right?current.symbol:null} hint={revealed?current.symbol:null} onPick={submit}/>
        <p className="drill-hint">Type or tap your answer. A right answer moves straight on.{drill==='flash'&&<> <kbd>Space</kbd> shows it again.</>}</p>
      </>:composing?<p className="drill-hint">Keys <kbd>1</kbd>–<kbd>6</kbd>, or <kbd>F</kbd> <kbd>D</kbd> <kbd>S</kbd> and <kbd>J</kbd> <kbd>K</kbd> <kbd>L</kbd> like a Braille writer. A finished cell moves straight on.</p>
      :!playing&&<form className="drill-word" onSubmit={e=>{e.preventDefault();submit(answer);}}>
        <input ref={answerRef} aria-label="Type the word" placeholder="Type the word" value={answer} readOnly={right} maxLength={9} autoCapitalize="characters"
          autoComplete="off" spellCheck={false} onChange={e=>type(e.target.value)}
          onKeyDown={e=>{if(isRecall&&!right&&!answer&&e.key==='Enter'){e.preventDefault();setLetter(0);}}}/>
        <button className="primary-action" type="submit" disabled={!answer||right}>Check</button>
      </form>}
      {isWord&&<p className="drill-hint">{playing?'Know it already? Just start typing.'
        :<>The right word moves straight on. <kbd>Enter</kbd> checks a guess{isRecall&&', or replays when the box is empty'}.</>}</p>}
    </div>}
    {view==='results'&&lastResult&&<DrillResults title={(drill==='flash'?'Practice ':'Lesson ')+(lastResult.finished?'complete':'ended early')}
      marks={marks} total={questions.length} celebrate={lastResult.finished} unlocked={lastResult.promoted}
      note={drill==='flash'?'Only your first answer to each one counts. Misses come up more often next time.'
        :!lastResult.finished?'Finish all '+GUIDED_QUESTIONS+' prompts for the session to count toward the next lesson.'
        :lastResult.promoted?'Up next: '+lesson.title+'.'
        :progress.qualifyingPasses===2?'Lesson mastered.'
        :lastResult.correct/lastResult.total>=.9?'Passing session recorded. Two in a row unlock the next lesson.'
        :'Reach 90% on first answers, twice in a row, to unlock the next lesson.'}
      stats={[{label:'Avg. response',value:(attempts.reduce((sum,a)=>sum+a.responseMs,0)/Math.max(1,attempts.length)/1000).toFixed(1)+'s'}]}
      missed={attempts.filter(a=>!a.correct).map(a=>a.symbol)}>
      <button className="secondary-action" onClick={()=>setView('home')}>Training home</button>
      <button className="primary-action" onClick={()=>begin(drill)}>{lastResult.promoted?'Next lesson':'Practice again'} <ArrowRight size={16}/></button>
    </DrillResults>}
  </section>;
}
