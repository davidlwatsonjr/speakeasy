
import {useEffect,useMemo,useRef,useState} from 'react';
import {ArrowRight,Headphones,Play,RotateCcw,Volume2} from 'lucide-react';
import {AnswerKeys,DrillHeader,DrillResults,useDrillKeys} from '../training/DrillUI';
import {answerFromKey,REVEAL_AFTER,type Mark} from '../training/drill';
import {playTada,primeTada} from '../training/tada';
import {HEAD_COPY_LEVELS,generateHeadCopy,unlockedHeadCopyLevels,listeningTrend,recommendedEffectiveWpm,type HeadCopyLevel} from './headCopy';
import {DEFAULT_TIMING,type MorseTiming} from './audio/timing';
import {scheduleTrainingAudio,stopTrainingAudio} from './audio/scheduler';
import {lessonCharacters,recordTraining,qualifyKochSession,TOTAL_LESSONS,MIN_PROMPTS,missedCharacters,nextPracticeChar,type TrainingProgress,type TrainingSession} from './curriculum/lessons';
import {readTrainingProgress,saveTrainingProgress} from './curriculum/progress';
import './training.css';

type Drill='koch'|'recognition'|'head-copy';
type Screen='home'|'playing'|'results';
/** loading: no tone yet. sounding: tone playing. listening: waiting for an answer. right: about to move on. */
type Phase='loading'|'sounding'|'listening'|'right';
/** Long enough to separate one answer from the next sound, short enough to keep the rhythm. */
const NEXT_SOUND_MS=350;
interface Attempt {expected:string;given:string;latencyMs:number;replays:number;correct:boolean}
const TIMING_STORAGE='speakeasy:morse-timing:v1';
function readTiming():MorseTiming{
  try{
    const stored=JSON.parse(localStorage.getItem(TIMING_STORAGE)||'null') as Partial<MorseTiming>|null;
    if(!stored)return DEFAULT_TIMING;
    const c=Math.max(10,Math.min(40,Number(stored.characterWpm)||20));
    return {characterWpm:c,effectiveWpm:Math.max(3,Math.min(c,Number(stored.effectiveWpm)||5)),
      frequency:Math.max(350,Math.min(950,Number(stored.frequency)||650)),
      volume:Math.max(0,Math.min(100,Number.isFinite(stored.volume)?Number(stored.volume):70))};
  }catch{return DEFAULT_TIMING;}
}
function targetsFor(drill:Drill,progress:TrainingProgress,level:HeadCopyLevel):string[]{
  if(drill==='head-copy')return generateHeadCopy(progress,level);
  const chars=lessonCharacters(progress.lesson);
  const size=drill==='koch'?MIN_PROMPTS:15;
  const targets=Array.from({length:size},()=>nextPracticeChar(chars,progress.stats));
  if(drill==='koch')targets[0]=chars[chars.length-1];
  for(let i=targets.length-1;i>0;i--){
    const j=Math.floor(Math.random()*(i+1));
    [targets[i],targets[j]]=[targets[j],targets[i]];
  }
  return targets;
}

export function MorseTraining(){
  const [progress,setProgress]=useState(readTrainingProgress);
  const [timing,setTiming]=useState(readTiming);
  const [screen,setScreen]=useState<Screen>('home');
  const [drill,setDrill]=useState<Drill>('koch');
  const [headCopyLevel,setHeadCopyLevel]=useState<HeadCopyLevel>('short');
  const [targets,setTargets]=useState<string[]>([]);
  const [index,setIndex]=useState(0);
  const [phase,setPhase]=useState<Phase>('loading');
  const [input,setInput]=useState('');
  const [tried,setTried]=useState<string[]>([]);
  const [error,setError]=useState('');
  const [replays,setReplays]=useState(0);
  const [attempts,setAttempts]=useState<Attempt[]>([]);
  const [lastSession,setLastSession]=useState<TrainingSession|null>(null);
  const [finished,setFinished]=useState(false);
  const audioTimer=useRef<ReturnType<typeof setTimeout>|null>(null);
  const audioVersion=useRef(0);
  const readyAt=useRef(0);
  const startedAt=useRef(0);
  const answerRef=useRef<HTMLInputElement>(null);
  const rootRef=useRef<HTMLElement>(null);
  const stageRef=useRef<HTMLDivElement>(null);
  const early=useRef<string|null>(null);
  const marks:Mark[]=attempts.map(a=>a.correct?'clean':'missed');
  const chars=lessonCharacters(progress.lesson);
  const unlocked=useMemo(()=>unlockedHeadCopyLevels(progress),[progress.lesson]);
  const headCopyAvailable=unlocked.length>0;
  const selectedHeadCopyLevel=unlocked.includes(headCopyLevel)?headCopyLevel:unlocked[0]??'short';
  const recentHeadCopy=useMemo(()=>listeningTrend(progress.history,'head-copy'),[progress.history]);
  const recentKoch=useMemo(()=>listeningTrend(progress.history,'koch'),[progress.history]);
  const suggestedSpeed=recommendedEffectiveWpm(progress.history,timing.effectiveWpm);
  useEffect(()=>{saveTrainingProgress(progress)},[progress]);
  useEffect(()=>{try{localStorage.setItem(TIMING_STORAGE,JSON.stringify(timing))}catch{}},[timing]);
  useEffect(()=>()=>{audioVersion.current++;if(audioTimer.current)clearTimeout(audioTimer.current);stopTrainingAudio()},[]);
  useEffect(()=>{if(screen==='playing')(drill==='head-copy'?answerRef:stageRef).current?.focus()},[screen,drill]);

  function cancelAudio(){
    audioVersion.current++;
    if(audioTimer.current)clearTimeout(audioTimer.current);
    audioTimer.current=null;
    stopTrainingAudio();
  }
  async function play(text:string,onEnd?:()=>void){
    cancelAudio();
    const version=audioVersion.current;
    early.current=null;
    setPhase('loading');setError('');
    try{
      const duration=await scheduleTrainingAudio(text,timing);
      if(version!==audioVersion.current)return;
      setPhase('sounding');
      audioTimer.current=setTimeout(()=>{
        if(version!==audioVersion.current)return;
        setPhase('listening');readyAt.current=performance.now();
        onEnd?.();
      },duration);
    }catch(e){
      if(version!==audioVersion.current)return;
      setError(e instanceof Error?e.message:'Audio playback failed.');
    }
  }
  // Timers outlive the render that set them, so they always call the current handlers.
  const handlers=useRef({answer,advance});
  handlers.current={answer,advance};
  /** A key pressed during the sound is held until it ends, so a quick answer is never lost. */
  function playPrompt(text:string){
    void play(text,()=>{if(early.current)handlers.current.answer(early.current);});
  }
  function replay(){
    if(phase==='right')return;
    setReplays(n=>n+1);
    setAttempts(all=>all.map((a,i)=>i===index?{...a,replays:a.replays+1}:a));
    playPrompt(targets[index]);
  }
  function start(kind:Drill){
    const next=targetsFor(kind,progress,selectedHeadCopyLevel);
    if(!next.length)return;
    primeTada();
    cancelAudio();setDrill(kind);setTargets(next);setIndex(0);setAttempts([]);
    setInput('');setReplays(0);setTried([]);setFinished(false);
    startedAt.current=Date.now();setScreen('playing');
    playPrompt(next[0]);
  }
  function pick(value:string){
    if(phase==='sounding')early.current=value;
    else if(phase==='listening')answer(value);
  }
  /** Right: the next sound is the reward. Wrong: silence, so a repeat is never mistaken for a new prompt. */
  function answer(value:string){
    const expected=targets[index];
    const given=value.trim().toUpperCase().replace(/\s+/g,' ');
    if(!expected||!given)return;
    const correct=expected===given;
    if(attempts.length===index){
      const latencyMs=Math.max(0,Math.round(performance.now()-readyAt.current));
      setAttempts(all=>[...all,{expected,given,correct,replays,latencyMs}]);
    }
    if(correct){
      setPhase('right');
      audioTimer.current=setTimeout(()=>handlers.current.advance(),NEXT_SOUND_MS);
    }else{
      setTried(all=>all.includes(given)?all:[...all,given]);
      answerRef.current?.select();
    }
  }
  function advance(){
    const nextIndex=index+1;
    if(nextIndex>=targets.length){finish(true);return;}
    setIndex(nextIndex);setInput('');setTried([]);setReplays(0);
    playPrompt(targets[nextIndex]);
  }
  function finish(complete:boolean){
    cancelAudio();
    const session:TrainingSession={
      id:Date.now(),kind:drill,lesson:progress.lesson,asked:attempts.length,
      correct:attempts.filter(a=>a.correct).length,
      replays:attempts.reduce((n,a)=>n+a.replays,0),
      durationMs:Date.now()-startedAt.current,
      characterWpm:timing.characterWpm,effectiveWpm:timing.effectiveWpm
    };
    const updated=recordTraining(progress,session,attempts.map(a=>({expected:a.expected,given:a.given,latencyMs:a.latencyMs})));
    setProgress(updated);setLastSession(session);setFinished(complete);setScreen('results');
    if(complete)playTada(timing.volume,updated.lesson>progress.lesson);
  }
  function leave(){
    cancelAudio();
    if(attempts.length)finish(false);
    else setScreen('home');
  }
  function change<K extends keyof MorseTiming>(key:K,value:MorseTiming[K]){
    cancelAudio();
    setTiming(p=>{
      const n={...p,[key]:value};
      if(key==='characterWpm')n.effectiveWpm=Math.min(n.effectiveWpm,value);
      return n;
    });
  }
  useDrillKeys(rootRef,screen==='playing'&&drill!=='head-copy',event=>{
    if(event.key===' '){event.preventDefault();replay();return;}
    const symbol=answerFromKey(event.key,chars);
    if(symbol){event.preventDefault();pick(symbol);}
  });
  const target=targets[index]??'';
  const revealed=tried.length>=REVEAL_AFTER&&phase!=='right';
  const missMessage=!tried.length||phase==='right'?'':revealed
    ?`It’s ${target}. ${drill==='head-copy'?'Type it':'Press '+target} to go on.`
    :`Not ${tried[tried.length-1]}. Try again.`;
  const failed=missedCharacters(progress).filter(item=>item.asked>=2).slice(0,5);
  return <section ref={rootRef} className="morse-training" aria-label="Morse training">
    {screen==='home'&&<>
      <div className="morse-training-heading"><div>
        <h2>Morse Training</h2>
        <p>Learn to recognize Morse by sound, not by counting dots and dashes.</p>
      </div><span className="morse-lesson-badge">Lesson {progress.lesson}/{TOTAL_LESSONS}</span></div>
      <div className="morse-training-level">
        <div className="morse-training-level-row"><strong>Current Koch lesson</strong></div>
        <div className="drill-chips">{chars.map((char,i)=><span key={char} className={i===chars.length-1?'new':''}>{char}</span>)}</div>
        <div className="morse-training-meter" aria-hidden="true"><span style={{width:(progress.lesson/TOTAL_LESSONS*100)+'%'}}/></div>
        <p className="drill-passes">{[1,2].map(n=><i key={n} className={progress.qualifyingPasses>=n?'done':''} aria-hidden="true"/>)}{progress.qualifyingPasses} of 2 qualifying sessions at 90% accuracy completed. Each session contains 20 characters.</p>
      </div>
      <div className="morse-training-cards">
        <div className="morse-training-option"><div><strong>Koch lessons</strong><p>Listen and identify {chars.length} learned characters. Two accurate sessions unlock the next character.</p></div>
          <button className="primary-action" onClick={()=>start('koch')}><Play size={16}/> Start lesson</button></div>
        <div className="morse-training-option"><div><strong>Instant recognition</strong><p>15 adaptive prompts emphasizing frequently missed characters and response speed.</p></div>
          <button className="secondary-action" onClick={()=>start('recognition')}><Headphones size={16}/> Practice</button></div>
        <div className="morse-training-option"><div><strong>Head copy</strong>
          <p>Listen without visual clues. Progress from short words to longer words and two-word groups as more characters unlock.</p>
          {headCopyAvailable&&<div className="morse-headcopy-levels" role="group" aria-label="Head copy difficulty">
            {unlocked.map(level=><button type="button" key={level} aria-pressed={selectedHeadCopyLevel===level}
              className={selectedHeadCopyLevel===level?'active':''} onClick={()=>setHeadCopyLevel(level)}>
              {HEAD_COPY_LEVELS[level].label}</button>)}
          </div>}
          {headCopyAvailable&&<p>{HEAD_COPY_LEVELS[selectedHeadCopyLevel].description} · no displayed symbols</p>}
        </div>
        <button className="secondary-action" disabled={!headCopyAvailable} onClick={()=>start('head-copy')}>
          <Volume2 size={16}/> {headCopyAvailable?'Practice copy':'Unlock later'}</button></div>
      </div>
      <div className="morse-timing-controls">
        <h3>Listening speed</h3>
        <label htmlFor="morse-char-speed">Character speed <strong>{timing.characterWpm} WPM</strong></label>
        <input id="morse-char-speed" type="range" min={10} max={40} value={timing.characterWpm}
          onChange={e=>change('characterWpm',Number(e.target.value))}/>
        <label htmlFor="morse-effective-speed">Effective speed <strong>{timing.effectiveWpm} WPM</strong></label>
        <input id="morse-effective-speed" type="range" min={3} max={timing.characterWpm} value={timing.effectiveWpm}
          onChange={e=>change('effectiveWpm',Number(e.target.value))}/>
        <div className="morse-audio-small">
          <label htmlFor="morse-pitch">Pitch <strong>{timing.frequency} Hz</strong></label>
          <input id="morse-pitch" type="range" min={350} max={950} step={50} value={timing.frequency}
            onChange={e=>change('frequency',Number(e.target.value))}/>
          <label htmlFor="morse-train-volume">Volume <strong>{timing.volume}%</strong></label>
          <input id="morse-train-volume" type="range" min={0} max={100} step={5} value={timing.volume}
            onChange={e=>change('volume',Number(e.target.value))}/>
        </div>
        <button className="secondary-action" onClick={()=>void play('SOS')}>Preview audio</button>
        {error&&<p className="morse-audio-error" role="alert">{error}</p>}
      </div>
      {(recentKoch.count>0||recentHeadCopy.count>0)&&<div className="morse-listening-trends">
        <h3>Recent listening progress</h3>
        <div className="morse-trend-grid">
          {([{label:'Koch listening',data:recentKoch},{label:'Head copy',data:recentHeadCopy}]).filter(t=>t.data.count>0).map(item=>
            <div className="morse-trend-card" key={item.label}>
              <strong>{item.label}</strong>
              <span>{item.data.averageAccuracy}% average accuracy</span>
              <span>{item.data.averageReplays} replays per prompt · {item.data.averageSeconds}s per prompt</span>
              <small>Last {item.data.count} sessions</small>
            </div>)}
        </div>
        {suggestedSpeed>timing.effectiveWpm&&<div className="morse-speed-suggestion">
          <span>You're consistently recognizing the audio. Try {suggestedSpeed} effective WPM.</span>
          <button className="secondary-action" onClick={()=>change('effectiveWpm',Math.min(timing.characterWpm,suggestedSpeed))}>Try suggested speed</button>
        </div>}
      </div>}
      {failed.length>0&&<div className="morse-weakness"><h3>Characters to revisit</h3><p>{failed.map(item=>item.char+' ('+item.accuracy+'%)').join(' · ')}</p></div>}
    </>}
    {screen==='playing'&&<div className="drill">
      <DrillHeader title={drill==='koch'?'Koch listening':drill==='recognition'?'Instant recognition':'Head copy'}
        marks={marks} total={targets.length} endLabel="End session" onEnd={leave}/>
      <div ref={stageRef} tabIndex={drill==='head-copy'?undefined:0} role={drill==='head-copy'?'group':'application'}
        aria-label={drill==='head-copy'?'Listening':'Listening. Type each character you hear. Space replays.'}
        className={'drill-stage '+(phase==='right'?'is-right':phase==='sounding'?'is-sounding':tried.length?'is-wrong':'')}>
        <div key={tried.length} className={'drill-focus drill-orb'+(drill==='head-copy'&&(phase==='right'||revealed)?' is-word':'')}>
          {phase==='right'||revealed?<strong>{target}</strong>
            :phase==='listening'?<strong aria-hidden="true">?</strong>
            :<div className="drill-wave" aria-hidden="true"><i/><i/><i/><i/><i/></div>}
        </div>
        <p className="drill-line" aria-hidden="true">{phase==='right'?'Yes!':missMessage||(phase==='listening'?'What did you hear?':'Listen…')}</p>
        <button type="button" className="secondary-action" onMouseDown={e=>e.preventDefault()} onClick={replay}>
          <RotateCcw size={17}/> Replay{replays>0?' ('+replays+')':''}</button>
      </div>
      <span className="sr-only" role="status">{missMessage}</span>
      {error&&<p role="alert" className="morse-audio-error">{error}</p>}
      {drill==='head-copy'?<>
        <form className="drill-word" onSubmit={e=>{e.preventDefault();if(phase==='listening')answer(input);}}>
          <input ref={answerRef} aria-label="Your answer" value={input} readOnly={phase!=='listening'}
            onChange={e=>setInput(e.target.value.toUpperCase().replace(/[^A-Z0-9.,?/ ]/g,'').replace(/ +/g,' ').slice(0,16))}
            onKeyDown={e=>{if(e.key==='Enter'&&phase==='listening'&&!input.trim()){e.preventDefault();replay();}}}
            maxLength={16} autoCapitalize="characters" autoComplete="off" spellCheck={false} placeholder="Type what you heard"/>
          <button className="primary-action" disabled={phase!=='listening'||!input.trim()}>Check</button>
        </form>
        <p className="drill-hint"><kbd>Enter</kbd> checks, or replays when the box is empty</p>
      </>:<>
        <AnswerKeys symbols={chars} tried={tried} right={phase==='right'?target:null} hint={revealed?target:null} onPick={pick}/>
        <p className="drill-hint">Type what you hear. A right answer plays the next sound; a wrong one stays silent. <kbd>Space</kbd> replays.</p>
      </>}
    </div>}
    {screen==='results'&&lastSession&&<DrillResults
      title={(lastSession.kind==='koch'?'Koch lesson ':'Practice ')+(finished?'complete':'ended early')}
      marks={marks} total={targets.length} celebrate={finished} unlocked={progress.lesson>lastSession.lesson}
      note={lastSession.kind!=='koch'?'Only your first answer to each sound counts.'
        :progress.lesson>lastSession.lesson?'Your next session adds '+chars[chars.length-1]+'.'
        :!finished?'Finish all '+MIN_PROMPTS+' sounds for the session to count toward the next lesson.'
        :qualifyKochSession(lastSession)?'Qualifying session recorded. Two in a row unlock the next lesson.'
        :'Reach 90% on first answers, twice in a row, to unlock the next character.'}
      stats={[{label:'Replays',value:String(lastSession.replays)},
        {label:'Avg. response',value:(attempts.reduce((sum,a)=>sum+a.latencyMs,0)/Math.max(1,attempts.length)/1000).toFixed(1)+'s'}]}
      missed={attempts.filter(a=>!a.correct).map(a=>a.expected)}>
      <button className="secondary-action" onClick={()=>setScreen('home')}>Training home</button>
      <button className="primary-action" onClick={()=>start(lastSession.kind)}>{progress.lesson>lastSession.lesson?'Next lesson':'Practice again'} <ArrowRight size={16}/></button>
    </DrillResults>}
  </section>;
}
