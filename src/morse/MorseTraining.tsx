
import {useEffect,useMemo,useRef,useState} from 'react';
import {ArrowRight,Headphones,Play,RotateCcw,Volume2} from 'lucide-react';
import {HEAD_COPY_LEVELS,generateHeadCopy,unlockedHeadCopyLevels,listeningTrend,recommendedEffectiveWpm,type HeadCopyLevel} from './headCopy';
import {DEFAULT_TIMING,type MorseTiming} from './audio/timing';
import {scheduleTrainingAudio,stopTrainingAudio} from './audio/scheduler';
import {lessonCharacters,recordTraining,accuracy,TOTAL_LESSONS,MIN_PROMPTS,missedCharacters,nextPracticeChar,type TrainingProgress,type TrainingSession} from './curriculum/lessons';
import {readTrainingProgress,saveTrainingProgress} from './curriculum/progress';
import './training.css';

type Drill='koch'|'recognition'|'head-copy';
type Screen='home'|'playing'|'results';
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
  const [ready,setReady]=useState(false);
  const [playing,setPlaying]=useState(false);
  const [input,setInput]=useState('');
  const [feedback,setFeedback]=useState<'correct'|'incorrect'|null>(null);
  const [error,setError]=useState('');
  const [replays,setReplays]=useState(0);
  const [attempts,setAttempts]=useState<Attempt[]>([]);
  const [lastSession,setLastSession]=useState<TrainingSession|null>(null);
  const audioTimer=useRef<ReturnType<typeof setTimeout>|null>(null);
  const audioVersion=useRef(0);
  const readyAt=useRef(0);
  const startedAt=useRef(0);
  const answerRef=useRef<HTMLInputElement>(null);
  const nextRef=useRef<HTMLButtonElement>(null);
  const liveStats=useMemo(()=>({right:attempts.filter(a=>a.correct).length,total:attempts.length,replay:attempts.reduce((n,a)=>n+a.replays,0)}),[attempts]);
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
  useEffect(()=>{if(screen==='playing'&&ready&&feedback===null)answerRef.current?.focus()},[ready,screen,feedback]);
  useEffect(()=>{if(feedback!==null)nextRef.current?.focus()},[feedback]);

  function cancelAudio(){
    audioVersion.current++;
    if(audioTimer.current)clearTimeout(audioTimer.current);
    audioTimer.current=null;
    stopTrainingAudio();
  }
  async function play(text:string,repeat=false){
    cancelAudio();
    const version=audioVersion.current;
    setReady(false);setPlaying(true);setError('');
    if(repeat)setReplays(n=>n+1);
    try{
      const duration=await scheduleTrainingAudio(text,timing);
      if(version!==audioVersion.current)return;
      audioTimer.current=setTimeout(()=>{
        if(version!==audioVersion.current)return;
        setPlaying(false);setReady(true);readyAt.current=performance.now();
      },duration);
    }catch(e){
      if(version!==audioVersion.current)return;
      setPlaying(false);setError(e instanceof Error?e.message:'Audio playback failed.');
    }
  }
  function start(kind:Drill){
    const next=targetsFor(kind,progress,selectedHeadCopyLevel);
    if(!next.length)return;
    cancelAudio();setDrill(kind);setTargets(next);setIndex(0);setAttempts([]);
    setInput('');setReplays(0);setReady(false);setFeedback(null);
    setError('');startedAt.current=Date.now();setScreen('playing');
    void play(next[0]);
  }
  function answer(value:string){
    if(!ready||feedback!==null||!targets[index])return;
    const expected=targets[index];
    const given=value.trim().toUpperCase();
    if(!given)return;
    const correct=expected===given.replace(/\s+/g,' ');
    const latencyMs=Math.max(0,Math.round(performance.now()-readyAt.current));
    setAttempts(a=>[...a,{expected,given,correct,replays,latencyMs}]);
    setFeedback(correct?'correct':'incorrect');
    setReady(false);
    setInput('');
  }
  function finish(all:Attempt[]){
    cancelAudio();
    const session:TrainingSession={
      id:Date.now(),kind:drill,lesson:progress.lesson,asked:all.length,
      correct:all.filter(a=>a.correct).length,
      replays:all.reduce((n,a)=>n+a.replays,0),
      durationMs:Date.now()-startedAt.current,
      characterWpm:timing.characterWpm,effectiveWpm:timing.effectiveWpm
    };
    setProgress(p=>recordTraining(p,session,all.map(a=>({expected:a.expected,given:a.given,latencyMs:a.latencyMs}))));
    setLastSession(session);setScreen('results');setFeedback(null);
  }
  function next(){
    if(feedback===null)return;
    const nextIndex=index+1;
    if(nextIndex>=targets.length){finish(attempts);return;}
    setIndex(nextIndex);setInput('');setFeedback(null);setReplays(0);
    void play(targets[nextIndex]);
  }
  function leave(){
    cancelAudio();
    if(screen==='playing'&&attempts.length)finish(attempts);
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
  const failed=missedCharacters(progress).filter(item=>item.asked>=2).slice(0,5);
  return <section className="morse-training" aria-label="Morse training">
    {screen==='home'&&<>
      <div className="morse-training-heading"><div>
        <h2>Morse Training</h2>
        <p>Learn to recognize Morse by sound, not by counting dots and dashes.</p>
      </div><span className="morse-lesson-badge">Lesson {progress.lesson}/{TOTAL_LESSONS}</span></div>
      <div className="morse-training-level">
        <div className="morse-training-level-row"><strong>Current Koch lesson</strong><span>{chars.join(' ')}</span></div>
        <div className="morse-training-meter" aria-hidden="true"><span style={{width:(progress.lesson/TOTAL_LESSONS*100)+'%'}}/></div>
        <p>{progress.qualifyingPasses} of 2 qualifying sessions at 90% accuracy completed. Each session contains 20 characters.</p>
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
    {screen==='playing'&&<div className="morse-training-player">
      <div className="morse-training-heading">
        <div><h2>{drill==='koch'?'Koch listening':drill==='recognition'?'Instant recognition':'Head copy'}</h2>
          <p>Prompt {index+1} of {targets.length} · {accuracy(liveStats.right,liveStats.total)}% correct{drill==='head-copy'?' · '+HEAD_COPY_LEVELS[selectedHeadCopyLevel].label:''}</p></div>
        <button className="morse-quiet-button" onClick={leave}>End session</button>
      </div>
      <div className="morse-audio-prompt">
        <Headphones size={48} aria-hidden="true"/>
        <strong>{playing?'Listening…':feedback!==null?'Answer received':ready?'What did you hear?':'Preparing audio…'}</strong>
        <span>{timing.characterWpm} character WPM · {timing.effectiveWpm} effective WPM</span>
        <button type="button" className="secondary-action" disabled={feedback!==null}
          onClick={()=>void play(targets[index],true)}><RotateCcw size={17}/> Replay {replays>0?'('+replays+')':''}</button>
      </div>
      {error&&<p role="alert" className="morse-audio-error">{error}</p>}
      {feedback===null?<div className="morse-answer-form">
        <label htmlFor="morse-answer">Your answer</label>
        <div className="morse-answer-row">
          <input ref={answerRef} id="morse-answer" value={input} disabled={!ready}
            aria-describedby="morse-answer-hint"
            onChange={e=>{
              const v=e.target.value.toUpperCase().replace(/[^A-Z0-9.,?/@ ]/g,'').replace(/ +/g,' ').slice(0,16);
              setInput(v);
              if(drill!=='head-copy'&&v)answer(v.slice(0,1));
            }}
            onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();answer(input);}}}
            maxLength={drill==='head-copy'?16:1} autoCapitalize="characters" autoComplete="off" spellCheck={false}
            placeholder={drill==='head-copy'?'Type the word':'Type the character'}/>
          {drill==='head-copy'&&<button className="primary-action" disabled={!ready||!input.trim()} onClick={()=>answer(input)}>Check</button>}
        </div>
        <p id="morse-answer-hint">The symbols are intentionally hidden. Listen for the rhythm.</p>
      </div>:<div className={'morse-feedback '+(feedback==='correct'?'is-correct':'is-incorrect')} role="status">
        <strong>{feedback==='correct'?'Correct':'Not quite'}</strong>
        <span>It was {targets[index]} · {attempts[attempts.length-1]?.latencyMs} ms response · {replays} replays</span>
        <button ref={nextRef} className="primary-action" onClick={next}>
          {index+1===targets.length?'View results':'Next sound'} <ArrowRight size={16}/>
        </button>
      </div>}
    </div>}
    {screen==='results'&&lastSession&&<div className="morse-training-results">
      <h2>{lastSession.kind==='koch'?'Koch lesson':'Practice'} complete</h2>
      <div className="morse-result-stats">
        <div><strong>{accuracy(lastSession.correct,lastSession.asked)}%</strong><span>Accuracy</span></div>
        <div><strong>{lastSession.correct}/{lastSession.asked}</strong><span>Correct</span></div>
        <div><strong>{lastSession.replays}</strong><span>Replays</span></div>
        <div><strong>{lastSession.asked?Math.round(attempts.reduce((sum,a)=>sum+a.latencyMs,0)/lastSession.asked):0} ms</strong><span>Avg. response</span></div>
      </div>
      {lastSession.kind==='koch'&&<p className="morse-lesson-note">{progress.lesson>lastSession.lesson?'Lesson unlocked!':
        lastSession.correct/Math.max(1,lastSession.asked)>=.9
          ?'Qualifying session recorded. Two passing sessions unlock each lesson.'
          :'Keep practicing this character set until recognition is consistent.'}</p>}
      <div className="morse-training-result-actions">
        <button className="secondary-action" onClick={()=>setScreen('home')}>Training home</button>
        <button className="primary-action" onClick={()=>start(lastSession.kind)}>Practice again</button>
      </div>
    </div>}
  </section>;
}
