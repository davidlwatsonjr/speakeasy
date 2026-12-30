import { showBackDialog, replaceModalRoute } from './modal-history.js';
import { ReleaseVersion, UpdateNotice } from './Release';
import '@fontsource-variable/dm-sans/wght.css';
import '@fontsource-variable/outfit/wght.css';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ArrowLeft, ArrowRight, Check, Clock3, Copy, RotateCcw, Settings, Star, Trophy, UserRound, Volume2, X } from 'lucide-react';
import { BrailleCell, SymbolVisual } from './components/SymbolVisual';
import {DailyPractice,DailySettings,usePracticeClock} from './components/DailyPractice';
import {dailyStatus,localDay,reminderDue} from './lib/dailyPractice';
import {shareToken,consumeShare} from './lib/shareTarget';
import { CustomSelect } from './components/CustomSelect';
import { useBackdropDismiss } from './components/dialog-dismiss';
import { MorseTraining } from './morse/MorseTraining';
import { AccountPanel } from './cloud/AccountPanel';
import { cloudEnabled, type User } from './cloud/auth';
import { ACTIVE_ACCOUNT_KEY,restoreGuest } from './cloud/sync';
import { GuidedTraining } from './guided/GuidedTraining';
import { guidedStorageKey,readGuided } from './guided/progress';
import { TRAINING_STORAGE_KEY, readTrainingProgress } from './morse/curriculum/progress';
import { languageLabel } from './lib/languageSelection';
import { brailleTextCells, courseById, courses, translateText, type CourseId } from './data/courses';
import { calculateMetrics, cardsFor, generateQuestions, matchesAnswer, shuffle, type Attempt, type Question, type TestDirection, type TestLength, type TestUnit } from './lib/practice';
import { playMorse, stopMorse } from './lib/audio';
import { addSession, initialPreferences, reviewCards, readPreferences, storageKey, type AccessibilityPreferences } from './lib/storage';
import { cardIndex, formatDeepLink, parseDeepLink, type Mode, type DeckFilter } from './lib/deepLink';
import { describeSequence, describeMorsePattern } from './lib/accessibility';
import { chooseRecallWords, calculateRecallMetrics, recallLevels, type RecallDifficulty, type RecallCount, type RecallResult } from './lib/wordRecall';
import './style.css';
type Phase = 'ready' | 'running' | 'finished';

function SymbolSequence({ course, text, mini = false }: { course: CourseId; text: string; mini?: boolean }) {
  if (course === 'morse') return <div className={mini ? 'sequence morse-sequence mini' : 'sequence morse-sequence'} role="img" aria-label={describeSequence(course,text)}>
    {[...text.toUpperCase()].map((ch, i) => <span key={i}>{translateText('morse', ch).replaceAll('.', '·').replaceAll('-', '−')}</span>)}
  </div>;
  return <div className={mini ? 'sequence mini' : 'sequence'} role="img" aria-label={describeSequence(course,text)}>
    {[...text.toUpperCase()].map((ch, i) => {
      const card = courseById[course].cards.find(c => c.label === ch);
      return card ? <SymbolVisual key={i} course={course} card={card} compact /> : <span key={i} className="unknown">?</span>;
    })}
  </div>;
}

function CombinedSymbols({languages,text,compact=false}:{languages:CourseId[];text:string;compact?:boolean}) {
  if(languages.length===1){
    const id=languages[0],card=text.length===1?courseById[id].cards.find(c=>c.label===text.toUpperCase()):undefined;
    return card?<SymbolVisual course={id} card={card} compact={compact}/>:<SymbolSequence course={id} text={text} mini={compact}/>;
  }
  return <div className={'combined-symbols'+(compact?' combined-compact':'')} role="group" aria-label="Selected communication systems">
    {languages.map(id=><div className="combined-row" key={id}>
      <span className="combined-name">{languageLabel(id)}</span>
      <div className="combined-content">
        {text.length===1?<SymbolVisual course={id} card={courseById[id].cards.find(c=>c.label===text.toUpperCase())!} compact={compact}/>
          :<SymbolSequence course={id} text={text} mini={compact}/>}
      </div>
    </div>)}
  </div>;
}

function lockPageScroll() {
  const root = document.documentElement;
  const body = document.body;
  const x = window.scrollX;
  const y = window.scrollY;
  const overflow = root.style.overflow;
  const previous = { position: body.style.position, top: body.style.top, width: body.style.width };

  root.style.overflow = 'hidden';
  Object.assign(body.style, { position: 'fixed', top: `-${y}px`, width: '100%' });

  return () => {
    Object.assign(body.style, previous);
    root.style.overflow = overflow;
    window.scrollTo({ left: x, top: y, behavior: 'instant' });
  };
}

function App() {
  const [initial] = useState(() => {
    if(!cloudEnabled&&localStorage.getItem(ACTIVE_ACCOUNT_KEY))restoreGuest();
    const saved = readPreferences();
    return {saved, route: parseDeepLink(window.location.search, saved.course, saved.selectedCourses),shared:shareToken(window.location.search),shareError:new URLSearchParams(window.location.search).has('shareError')};
  });
  const [prefs, setPrefs] = useState<ReturnType<typeof readPreferences>>(() => ({...initial.saved, course:initial.route.course,selectedCourses:initial.route.selectedCourses}));
  const [mode, setMode] = useState<Mode>(initial.route.mode);
  const [filter, setFilter] = useState<DeckFilter>(initial.route.filter);
  const [reverse, setReverse] = useState(initial.route.reverse);
  const [randomDeck, setRandomDeck] = useState(false);
  const [deckIndex, setDeckIndex] = useState(cardIndex(initial.route));
  const [revealed, setRevealed] = useState(false);
  const [unit, setUnit] = useState<TestUnit>(initial.route.unit);
  const [direction, setDirection] = useState<TestDirection>(initial.route.direction);
  const [length, setLength] = useState<TestLength>(initial.saved.accessibility.untimed && !new URLSearchParams(window.location.search).has('length') ? '10' : initial.route.length);
  const [phase, setPhase] = useState<Phase>('ready');
  const [questions, setQuestions] = useState<Question[]>([]);
  const [questionIndex, setQuestionIndex] = useState(0);
  const [answer, setAnswer] = useState<string | null>(null);
  const [typedAnswer, setTypedAnswer] = useState('');
  const [attempts, setAttempts] = useState<Attempt[]>([]);
  const [remaining, setRemaining] = useState(60);
  // Word Recall shares the Test tab but runs a separate, sequential and untimed session.
  const [recallDifficulty, setRecallDifficulty] = useState<RecallDifficulty>(initial.route.difficulty);
  const [recallCount, setRecallCount] = useState<RecallCount>(initial.route.wordCount);
  const [recallWords, setRecallWords] = useState<string[]>([]);
  const [recallIndex, setRecallIndex] = useState(0);
  const [recallStage, setRecallStage] = useState<'showing'|'answering'|'feedback'>('showing');
  const [recallLetter, setRecallLetter] = useState(0);
  const [recallPlayToken, setRecallPlayToken] = useState(0);
  const [recallInput, setRecallInput] = useState('');
  const [recallGuesses, setRecallGuesses] = useState(0);
  const [recallReplays, setRecallReplays] = useState(0);
  const [recallMessage, setRecallMessage] = useState('');
  const [recallResults, setRecallResults] = useState<RecallResult[]>([]);
  const recallStartedAt = useRef(0);
  const recallInputRef = useRef<HTMLInputElement>(null);
  const recallNextRef = useRef<HTMLButtonElement>(null);
  const [input, setInput] = useState(initial.shared||initial.shareError?'':'HELLO WORLD');
  const [shareMessage,setShareMessage]=useState(initial.shareError?'Could not receive shared text. Try sharing again.':'');
  const shareRequest=useRef<Promise<string>|null>(null);
  const typeRef=useRef<HTMLTextAreaElement>(null);
  const [copied, setCopied] = useState(false);
  const [settings, setSettings] = useState(false);
  const [accountUser, setAccountUser] = useState<User | null>(null);
  const [failedPhotoUrl, setFailedPhotoUrl] = useState<string | null>(null);
  const googleProfile = accountUser?.providerData.find(provider => provider.providerId === 'google.com');
  const photoUrl = googleProfile ? googleProfile.photoURL || accountUser?.photoURL : null;
  const accountLabel = accountUser ? 'Profile (signed in)' : 'Account (sign in)';
  const [accountOpen,setAccountOpen]=useState(()=>cloudEnabled&&new URLSearchParams(window.location.search).has('oobCode'));
  const [morseGuided, setMorseGuided] = useState(true);
  const [otherGuided, setOtherGuided] = useState(true);
  const [progressOpen, setProgressOpen] = useState(false);
  const [deleteConfirmOpen,setDeleteConfirmOpen]=useState(false);
  const [deleteNotice,setDeleteNotice]=useState('');
  const [accountBusy,setAccountBusy]=useState(false);
  const deleteDialogRef=useRef<HTMLDialogElement>(null);
  const deleteCancelRef=useRef<HTMLButtonElement>(null);
  const settingsBackdrop=useBackdropDismiss(()=>setSettings(false));
  const progressBackdrop=useBackdropDismiss(()=>setProgressOpen(false));
  const closeAccount=()=>{if(!accountBusy)setAccountOpen(false);};
  const accountBackdrop=useBackdropDismiss(closeAccount);
  const deleteBackdrop=useBackdropDismiss(()=>setDeleteConfirmOpen(false));
  const [dailyOpen,setDailyOpen]=useState(false);
  const practiceClock=usePracticeClock();
  const practiceStatus=dailyStatus(prefs.daily,practiceClock);
  const [settingsTab, setSettingsTab] = useState<'study'|'audio'|'accessibility'>('study');
  const dialogRef = useRef<HTMLDialogElement>(null);
  const accountDialogRef=useRef<HTMLDialogElement>(null);
  const accountTrigger=useRef<HTMLButtonElement>(null);
  const progressDialogRef = useRef<HTMLDialogElement>(null);
  const settingsTrigger = useRef<HTMLButtonElement>(null);
  const progressTrigger = useRef<HTMLButtonElement>(null);
  const promptRef = useRef<HTMLDivElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  const resultRef = useRef<HTMLDivElement>(null);
  const studyRef = useRef<HTMLButtonElement>(null);
  const [notice, setNotice] = useState('');
  const startRef = useRef<HTMLButtonElement>(null);
  const beganAt = useRef(0);
  const endedAt = useRef(0);
  const questionAt = useRef(0);
  const saveCompleted = useRef(false);
  const selectedCourses=prefs.selectedCourses;
  const course=courseById[selectedCourses[0]];
  const lettersOnly = selectedCourses.length > 1;
  const active = questions[questionIndex];
  const totalMastered=selectedCourses.reduce((n,id)=>n+courseById[id].cards.filter(c=>c.group==='letters'&&prefs.progress[c.id]?.mastered).length,0);
  const totalCards=selectedCourses.length*26;
  const morseTrainingVisible=mode==='study'&&selectedCourses.length===1&&course.id==='morse';
  const otherTrainingVisible=mode==='study'&&selectedCourses.length===1&&(course.id==='asl'||course.id==='braille');
  const guidedVisible=(morseTrainingVisible&&morseGuided)||(otherTrainingVisible&&otherGuided);
  const deck = useMemo(() => {
    const subset = course.cards.filter(card => {
      if (lettersOnly && card.group !== 'letters') return false;
      if (filter === 'starred') return prefs.starred.includes(card.id);
      if (filter === 'review') return (prefs.progress[card.id]?.seen ?? 0) > 0 && !prefs.progress[card.id]?.mastered;
      return filter === 'all' || card.group === filter;
    });
    return randomDeck ? shuffle(subset) : subset;
  }, [course, lettersOnly, filter, prefs.starred, filter === 'review' ? prefs.progress : null, randomDeck]);
  const current = deck.length ? deck[((deckIndex % deck.length) + deck.length) % deck.length] : undefined;
  const pastSessions = prefs.sessions.filter(s => s.course === course.id);
  const latest = pastSessions[pastSessions.length - 1];
  const recentSessions = prefs.sessions.slice(-10).reverse();
  const progressByLanguage = courses.map(item => ({
    ...item,
    mastered: item.cards.filter(card => card.group === 'letters' && prefs.progress[card.id]?.mastered).length,
    practiced: item.cards.filter(card => card.group === 'letters' && (prefs.progress[card.id]?.seen ?? 0) > 0).length
  }));
  const duration = Math.max(1, ((endedAt.current || Date.now()) - beganAt.current) / 1000);
  const metrics = calculateMetrics(attempts, duration);
  const testCorrect = active && answer !== null && matchesAnswer(answer, active.answer);
  const output=selectedCourses.length===1 ? translateText(course.id,input) : selectedCourses.map(id=>`${languageLabel(id)}: ${translateText(id,input)}`).join('\n');
  const answerOptions = active?.options ?? [];
  const recallWord = recallWords[recallIndex];
  const recallMetrics = calculateRecallMetrics(recallResults);
  const recallLast = recallResults[recallResults.length - 1];
  const a11y = prefs.accessibility;
  const effectiveLength = a11y.untimed ? '10' : length;
  const speak = (message: string) => playMorse(message,a11y.wpm,a11y.volume);
  function updateAccessibility<K extends keyof AccessibilityPreferences>(key: K, value: AccessibilityPreferences[K]) {
    stopMorse();
    if (key === 'untimed' && value === true) { resetTest(); setLength('10'); }
    setPrefs(p => ({...p,accessibility:{...p.accessibility,[key]:value}}));
  }
  const deepLink = formatDeepLink({course:course.id,selectedCourses,mode,filter,card:current?.label,reverse,unit,direction,length:effectiveLength,typeReverse:false,difficulty:recallDifficulty,wordCount:recallCount});

  useEffect(() => { try { localStorage.setItem(storageKey, JSON.stringify(prefs)); } catch { /* private browsing */ } }, [prefs]);
  useEffect(() => () => stopMorse(), []);
  // Course/mode changes are browser history entries; card advancement and
  // configuration changes update the current entry instead of flooding Back.
  useEffect(() => {
    // The one-time Firebase email action parameters must survive until the
    // account dialog completes or rejects the link.
    if(new URLSearchParams(window.location.search).has('oobCode'))return;
    if (window.location.search === deepLink) return;
    const previous = parseDeepLink(window.location.search, course.id);
    const url = window.location.pathname + deepLink;
    if (previous.course !== course.id || previous.mode !== mode) window.history.pushState(null, '', url);
    else replaceModalRoute(null, '', url);
  }, [deepLink, course.id, mode]);
  useEffect(() => {
    const restoreLink = () => {
      const stored=readPreferences();
      const route=parseDeepLink(window.location.search,stored.course,stored.selectedCourses);
      resetTest();
      setPrefs(p => ({...p,course:route.course,selectedCourses:route.selectedCourses}));
      setMode(route.mode); setFilter(route.filter); setReverse(route.reverse);
      setRandomDeck(false); setDeckIndex(cardIndex(route)); setRevealed(false);
      setUnit(route.unit); setDirection(route.direction); setLength(route.length);
      setRecallDifficulty(route.difficulty); setRecallCount(route.wordCount);
      setInput('HELLO WORLD');setShareMessage('');setSettings(false);setProgressOpen(false);setDailyOpen(false);
    };
    window.addEventListener('popstate', restoreLink);
    return () => window.removeEventListener('popstate', restoreLink);
  }, []);
  useEffect(()=>{
    if(import.meta.env.PROD && 'serviceWorker' in navigator)void navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).catch(console.warn);
  },[]);
  useEffect(()=>{
    if(!initial.shared)return;
    let active=true;
    // Reuse the one-use request across StrictMode's development effect replay.
    if(!shareRequest.current)shareRequest.current=consumeShare(initial.shared);
    shareRequest.current.then(text=>{if(active){setInput(old=>old||text);setShareMessage('Shared text received.');}})
      .catch(()=>{if(active)setShareMessage('Shared text is no longer available. Try sharing again.');});
    return()=>{active=false;};
  },[initial.shared]);
  useEffect(()=>{
    if(mode!=='type')return;
    const frame=requestAnimationFrame(()=>{typeRef.current?.focus();typeRef.current?.select();});
    return()=>cancelAnimationFrame(frame);
  },[mode,selectedCourses.join(',')]);

  useEffect(() => {
    if (phase !== 'running' || unit === 'recall' || effectiveLength === '10') return;
    const timer = window.setInterval(() => {
      const left = Math.max(0, Math.ceil((beganAt.current + Number(effectiveLength) * 1000 - Date.now()) / 1000));
      setRemaining(left);
      if (left === 0) finishTest();
    }, 250);
    return () => window.clearInterval(timer);
  }, [phase, unit, effectiveLength]);

  useEffect(() => {
    if (phase !== 'finished' || saveCompleted.current || !beganAt.current) return;
    saveCompleted.current = true;
    stopMorse();
    if (unit === 'recall' && recallResults.length) {
      const summary = calculateRecallMetrics(recallResults);
      const seconds = Math.max(1, (endedAt.current - beganAt.current)/1000);
      const legacyMetrics = calculateMetrics(recallResults.map(item => ({
        correct:item.solved, milliseconds:item.elapsedMs, characters:item.word.length
      })),seconds);
      setPrefs(p => ({...p,sessions:addSession(p.sessions,{
        id:Date.now(),course:p.course,languages:p.selectedCourses,unit:'recall',direction:'decode',length:'10',metrics:legacyMetrics,
        wordRecall:{difficulty:recallDifficulty,count:recallCount,metrics:summary,results:recallResults}
      })}));
    } else if (unit !== 'recall' && attempts.length) {
      const result = calculateMetrics(attempts, Math.max(1, (endedAt.current - beganAt.current) / 1000));
      setPrefs(p => ({...p, sessions: addSession(p.sessions, {
        id: Date.now(), course: p.course, languages:p.selectedCourses, unit, direction, length:effectiveLength, metrics: result
      })}));
    }
  }, [phase, attempts, recallResults, recallDifficulty, recallCount, effectiveLength, unit, direction]);

  useEffect(()=>{
    const dialog=deleteDialogRef.current;
    if(deleteConfirmOpen&&!dialog?.open){showBackDialog(dialog);deleteCancelRef.current?.focus({preventScroll:true});}
    if(!deleteConfirmOpen&&dialog?.open)dialog.close();
  },[deleteConfirmOpen]);
  useEffect(() => {
    if (mode !== 'test' || unit !== 'recall' || phase !== 'running' || recallStage !== 'showing' || !recallWord || settings || progressOpen) return;
    let position = 0;
    setRecallLetter(0);
    if (prefs.audioEnabled) void playMorse(recallWord[0],a11y.wpm,a11y.volume);
    const timer = window.setInterval(() => {
      position += 1;
      if (position >= recallWord.length) {
        window.clearInterval(timer);
        stopMorse();
        setRecallLetter(-1);
        setRecallStage('answering');
      } else {
        setRecallLetter(position);
        if (prefs.audioEnabled) void playMorse(recallWord[position],a11y.wpm,a11y.volume);
      }
    },recallLevels[recallDifficulty].milliseconds);
    return () => {window.clearInterval(timer);stopMorse();};
  }, [mode, unit, phase, recallStage, recallWord, recallPlayToken, recallDifficulty, prefs.audioEnabled, a11y.wpm, a11y.volume, settings, progressOpen]);
  useEffect(() => {
    if (mode === 'test' && unit === 'recall' && phase === 'running' && !settings && !progressOpen) {
      if (recallStage === 'answering') recallInputRef.current?.focus();
      if (recallStage === 'feedback') recallNextRef.current?.focus();
    }
  }, [mode, unit, phase, recallStage, settings, progressOpen]);
  const modalOpen = settings || progressOpen || accountOpen || dailyOpen || deleteConfirmOpen;
  useEffect(() => {
    if (modalOpen) return lockPageScroll();
  }, [modalOpen]);
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (settings && !dialog.open) showBackDialog(dialog);
    if (!settings && dialog.open) { stopMorse(); dialog.close(); settingsTrigger.current?.focus({ preventScroll: true }); }
  }, [settings]);
  useEffect(() => {
    const dialog = progressDialogRef.current;
    if (!dialog) return;
    if (progressOpen && !dialog.open) showBackDialog(dialog);
    if (!progressOpen && dialog.open) { dialog.close(); progressTrigger.current?.focus({ preventScroll: true }); }
  }, [progressOpen]);
  useEffect(()=>{
    const dialog=accountDialogRef.current;
    if(!dialog)return;
    if(accountOpen&&!dialog.open)showBackDialog(dialog);
    if(!accountOpen&&dialog.open){dialog.close();accountTrigger.current?.focus({preventScroll:true});}
  },[accountOpen]);
  useEffect(() => {
    if (mode !== 'test' || settings || accountOpen) return;
    if (phase === 'running' && unit !== 'recall') { if (answer !== null) nextRef.current?.focus(); else promptRef.current?.focus(); }
    if (phase === 'finished') resultRef.current?.focus();
  }, [mode, phase, questionIndex, answer, unit]);
  function finishTest() { if (endedAt.current) return; endedAt.current = Date.now(); setPhase('finished'); }
  function resetTest() {
    stopMorse(); setPhase('ready'); setQuestions([]); setAnswer(null); setTypedAnswer('');
    setAttempts([]); setQuestionIndex(0); beganAt.current = 0; endedAt.current = 0;
    setRecallWords([]); setRecallIndex(0); setRecallStage('showing'); setRecallLetter(0);
    setRecallInput(''); setRecallGuesses(0); setRecallReplays(0);
    setRecallResults([]); setRecallMessage(''); recallStartedAt.current = 0;
  }
  function openSettings() { setSettingsTab('study');setProgressOpen(false);setAccountOpen(false);setSettings(true); }
  function openAccount() {setSettings(false);setProgressOpen(false);setAccountOpen(true);}
  function openProgress() { setSettings(false);setAccountOpen(false);setDeleteNotice('');setProgressOpen(true); }
  function switchSettingsTab(tab:'study'|'audio'|'accessibility') {
    setSettingsTab(tab);
  }
  function switchCourses(next:CourseId[]) {
    if(next.join(',')===selectedCourses.join(','))return;
    resetTest();setPrefs(p=>({...p,course:next[0],selectedCourses:next}));
    setFilter('letters');setDeckIndex(0);setRevealed(false);
  }
  function switchMode(next: Mode) {
    if (mode === 'test' && next !== 'test') resetTest();
    stopMorse();setMode(next);setRevealed(false);
    if(next==='type'&&mode==='type'){typeRef.current?.focus();typeRef.current?.select();}
  }
  function switchFilter(value: DeckFilter) {
    setFilter(value); setDeckIndex(0); setRevealed(false);
  }
  function moveCard(delta: number) {
    setDeckIndex(i => deck.length ? (i + delta + deck.length) % deck.length : 0);
    setRevealed(false);
  }
  function gradeCard(correct: boolean) {
    if (!current) return;
    setPrefs(p=>reviewCards(p,p.selectedCourses.map(id=>`${id}:${current.label}`),correct));
    moveCard(1);
    studyRef.current?.focus();
  }
  function beginTest() {
    if (unit === 'recall') {
      stopMorse();
      const selection=chooseRecallWords(recallDifficulty,recallCount);
      setRecallWords(selection); setRecallIndex(0); setRecallStage('showing');
      setRecallLetter(0); setRecallPlayToken(0); setRecallGuesses(0); setRecallReplays(0);
      setRecallInput(''); setRecallMessage(''); setRecallResults([]);
      setQuestions([]); setAttempts([]); setAnswer(null); setTypedAnswer('');
      const now=Date.now();
      beganAt.current=now; recallStartedAt.current=now; endedAt.current=0;
      saveCompleted.current=false; setPhase('running'); return;
    }
    const generated = generateQuestions(course.id, unit, direction, effectiveLength === '10' ? 10 : 120);
    setQuestions(generated); setQuestionIndex(0); setAnswer(null); setTypedAnswer('');
    setAttempts([]); beganAt.current = Date.now(); questionAt.current = Date.now();
    saveCompleted.current = false; endedAt.current = 0; setRemaining(effectiveLength === '10' ? 0 : Number(effectiveLength)); setPhase('running');
    if (prefs.audioEnabled && generated[0]) void speak(generated[0].answer);
  }
  function replayRecall() {
    if (phase !== 'running' || unit !== 'recall' || recallStage === 'feedback') return;
    stopMorse(); setRecallReplays(n => n+1); setRecallLetter(0);
    setRecallStage('showing'); setRecallPlayToken(n=>n+1);
    setRecallMessage('');
  }
  function submitRecallGuess() {
    if (phase !== 'running' || unit !== 'recall' || recallStage !== 'answering' || !recallWord || !recallInput.trim()) return;
    const guesses = recallGuesses+1;
    setRecallGuesses(guesses);
    if (matchesAnswer(recallInput,recallWord)) {
      const result:RecallResult={word:recallWord,guesses,replays:recallReplays,
        elapsedMs:Date.now()-recallStartedAt.current,solved:true};
      setRecallResults(p=>[...p,result]);
      setRecallStage('feedback'); setRecallMessage('Correct');
      setPrefs(p=>reviewCards(p,p.selectedCourses.flatMap(id=>cardsFor(id,recallWord).map(card=>card.id)),true));
      setNotice('Correct word. Choose Next word.');
    } else {
      setRecallInput(''); setRecallMessage('Not quite. Try again or replay the word.');
      setNotice('Incorrect. Try again or replay the word.');
    }
  }
  function skipRecall() {
    if (phase !== 'running' || unit !== 'recall' || recallStage === 'feedback' || !recallWord) return;
    stopMorse();
    setRecallResults(p=>[...p,{word:recallWord,guesses:recallGuesses,replays:recallReplays,
      elapsedMs:Date.now()-recallStartedAt.current,solved:false}]);
    setRecallStage('feedback'); setRecallMessage('Skipped'); setNotice('Word skipped. Choose Next word.');
  }
  function nextRecall() {
    if (phase !== 'running' || recallStage !== 'feedback') return;
    if (recallIndex + 1 >= recallWords.length) {finishTest();return;}
    stopMorse(); setRecallIndex(i=>i+1); setRecallStage('showing'); setRecallLetter(0);
    setRecallInput(''); setRecallGuesses(0); setRecallReplays(0); setRecallMessage('');
    setRecallPlayToken(0); recallStartedAt.current=Date.now();
  }
  function submitAnswer(choice: string) {
    if (!active || answer !== null || phase !== 'running') return;
    const correct = matchesAnswer(choice, active.answer);
    setAnswer(choice);
    const measured = Math.max(0, Date.now() - questionAt.current);
    setAttempts(a => [...a, {correct, milliseconds: measured, characters: active.answer.length}]);
    setPrefs(p=>reviewCards(p,p.selectedCourses.flatMap(id=>cardsFor(id,active.answer).map(card=>card.id)),correct));
    stopMorse();
  }
  function nextQuestion() {
    if (questionIndex + 1 === questions.length) { finishTest(); return; }
    const next = questions[questionIndex + 1];
    setQuestionIndex(v => v + 1); setAnswer(null); setTypedAnswer('');
    questionAt.current = Date.now();
    if (prefs.audioEnabled) void speak(next.answer);
  }
  const syncedDeletionMessage='Your learning progress is currently synced. Sign out first to delete guest-only progress. Synced deletion across devices requires a separate account-data action.';
  function clearData() {
    if(localStorage.getItem(ACTIVE_ACCOUNT_KEY)){setDeleteNotice(syncedDeletionMessage);return;}
    setDeleteNotice('');
    setDeleteConfirmOpen(true);
  }
  function confirmClearData(){
    setDeleteConfirmOpen(false);
    // The account may have changed while confirmation was open.
    if(localStorage.getItem(ACTIVE_ACCOUNT_KEY)){setDeleteNotice(syncedDeletionMessage);return;}
    try {
      localStorage.removeItem(TRAINING_STORAGE_KEY);
      localStorage.removeItem(guidedStorageKey('asl'));
      localStorage.removeItem(guidedStorageKey('braille'));
    }catch{}
    const cleared={...initialPreferences,course:course.id,selectedCourses,accessibility:a11y};
    try{localStorage.setItem(storageKey,JSON.stringify(cleared));}catch{}
    setPrefs(cleared);
    resetTest();setSettings(false);setProgressOpen(false);
    // Recreate the learning view with freshly loaded progress.
    window.location.reload();
  }
  async function copyOutput() {
    try { await navigator.clipboard.writeText(output); setCopied(true); setNotice('Output copied.'); window.setTimeout(() => setCopied(false), 1200); }
    catch { setCopied(false); }
  }
  useEffect(() => {
    if (!prefs.audioEnabled || mode !== 'study' || !current || guidedVisible) return;
    void speak(current.label);
    return () => stopMorse();
  }, [course.id, current?.id, mode, prefs.audioEnabled, a11y.wpm, a11y.volume, morseTrainingVisible, morseGuided, guidedVisible]);

  return <div className={`app${a11y.contrast ? ' enhanced-contrast' : ''}${a11y.large ? ' large-controls' : ''}${a11y.reduceMotion ? ' reduced-motion' : ''}`}>
    <a className="skip-link" href="#learning-stage">Skip to learning activity</a>
    <span className="sr-only" role="status">{notice}</span>
    <header className="app-header">
      <div className="identity"><img src="/icons/icon-192.png" alt=""/><strong>Speak<em>Easy</em></strong></div>
      <div className="header-actions">
        {cloudEnabled&&<button ref={accountTrigger} className="icon-button" onClick={openAccount}
          aria-label={accountLabel} aria-haspopup="dialog" title={accountLabel}>
          {photoUrl && photoUrl !== failedPhotoUrl ? (
            <img src={photoUrl} alt="" width={28} height={28} referrerPolicy="no-referrer"
              style={{ borderRadius: '50%', objectFit: 'cover' }} onError={() => setFailedPhotoUrl(photoUrl)} />
          ) : accountUser ? <svg width={20} height={20} viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="10" cy="7" r="5" fill="currentColor" />
              <path d="M2 22v-2a8 8 0 0 1 13-6.2l-2.5 2.5 4 4-.8.7H2Z" fill="currentColor" />
              <path d="m16 18 2 2 4-4" fill="none" stroke="currentColor" strokeWidth="2"
                strokeLinecap="round" strokeLinejoin="round" />
            </svg> : <UserRound size={20} aria-hidden="true" />}
        </button>}
        <button ref={progressTrigger} className="icon-button" onClick={openProgress}
          aria-label="Progress" aria-haspopup="dialog" title="Progress"><Trophy size={20}/></button>
        <button ref={settingsTrigger} className="icon-button" onClick={openSettings}
          aria-label="Settings" aria-haspopup="dialog" title="Settings"><Settings size={21}/></button>
      </div>
    </header>
    <nav className="primary-controls" aria-label="Learning controls">
      <CustomSelect label="Languages" multiple value={selectedCourses} onChange={next=>switchCourses(next as CourseId[])}
        allLabel="All languages" options={courses.map(c=>({value:c.id,label:languageLabel(c.id)}))}/>
      <CustomSelect label="Mode" value={mode} onChange={next=>switchMode(next as Mode)}
        options={[{value:'study',label:'Study'},{value:'test',label:'Test'},{value:'type',label:'Type'}]}/>
    </nav>
    <main className="stage" id="learning-stage" tabIndex={-1}>
      <div className="learning-panel" role="tabpanel" id="learning-panel" aria-labelledby={`tab-${mode}`}>
      <div className="stage-head"><h1>{guidedVisible?course.id==='morse'?'Morse training':course.id==='braille'?'Braille training':'Fingerspelling training':mode==='study'?'Study':mode==='test'?(unit==='recall'?'Word Recall':'Test'):'Type'}</h1></div>
      {(mode==='study'||dailyOpen||(phase!=='running'&&reminderDue(prefs.daily,practiceClock)))&&<DailyPractice prefs={prefs} now={practiceClock} open={dailyOpen}
        onOpen={()=>{stopMorse();setDailyOpen(true);}} onClose={()=>{setDailyOpen(false);if(mode!=='study'&&!reminderDue(prefs.daily,new Date()))requestAnimationFrame(()=>document.getElementById('learning-stage')?.focus());}}
        onGrade={(id,correct)=>setPrefs(p=>reviewCards(p,[id],correct))}
        onDismiss={()=>setPrefs(p=>({...p,daily:{...p.daily,dismissedDate:localDay(new Date())}}))} showReminder={!dailyOpen}/>}
      {morseTrainingVisible&&<div className="morse-study-switch" role="group" aria-label="Morse study type">
        <button type="button" aria-pressed={morseGuided} className={morseGuided?'active':''} onClick={()=>setMorseGuided(true)}>Guided training</button>
        <button type="button" aria-pressed={!morseGuided} className={!morseGuided?'active':''} onClick={()=>setMorseGuided(false)}>Flashcards</button>
      </div>}
      {otherTrainingVisible&&<div className="morse-study-switch" role="group" aria-label={course.id==='asl'?'ASL study type':'Braille study type'}>
        <button type="button" aria-pressed={otherGuided} className={otherGuided?'active':''} onClick={()=>setOtherGuided(true)}>Guided training</button>
        <button type="button" aria-pressed={!otherGuided} className={!otherGuided?'active':''} onClick={()=>setOtherGuided(false)}>Flashcards</button>
      </div>}
      {morseTrainingVisible&&morseGuided&&<MorseTraining/>}
      {otherTrainingVisible&&otherGuided&&<GuidedTraining key={course.id} course={course.id as 'asl'|'braille'} volume={a11y.volume}/>}

      {mode === 'study' && !guidedVisible && <>

        {current ? <>
          <div className="progress-line" aria-live="polite"><span>{deckIndex % deck.length + 1} of {deck.length}</span><span>{reverse ? 'Character → symbol' : 'Symbol → character'}</span></div>
          <button ref={studyRef} className="study-card" onClick={() => setRevealed(v => !v)} onKeyDown={e => {if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {e.preventDefault();moveCard(e.key === 'ArrowLeft' ? -1 : 1);}}}>
            <span className="card-caption">{revealed ? 'ANSWER' : 'TAP TO REVEAL'}</span>
            <div className="study-card-content">{(revealed !== reverse)?<span className="large-character">{current.label}</span>:<CombinedSymbols languages={selectedCourses} text={current.label}/>}</div>
            <span className="card-caption bottom">{revealed ? (current.motion || 'Tap to return') : 'What does this represent?'}</span>
          </button>
          <div className="study-actions">
            <button className="square-action" onClick={() => moveCard(-1)} aria-label="Previous"><ArrowLeft size={20}/></button>
            <button className={prefs.starred.includes(current.id) ? 'square-action starred' : 'square-action'} onClick={() => setPrefs(p => ({...p,starred:p.starred.includes(current.id)?p.starred.filter(id => id !== current.id):[...p.starred,current.id]}))} aria-label="Favorite" aria-pressed={prefs.starred.includes(current.id)}><Star size={19} fill={prefs.starred.includes(current.id) ? 'currentColor' : 'none'}/></button>
            {prefs.audioEnabled&&<button className="square-action" aria-label="Replay Morse" onClick={()=>void speak(current.label)}><Volume2 size={18}/></button>}
            {revealed ? <><button className="secondary-action" onClick={() => gradeCard(false)}>Again</button><button className="primary-action" onClick={() => gradeCard(true)}><Check size={17}/> Got it</button></> : <button className="primary-action" onClick={() => {setRevealed(true);studyRef.current?.focus();}}>Reveal</button>}
            <button className="square-action" onClick={() => moveCard(1)} aria-label="Next"><ArrowRight size={20}/></button>
          </div>
        </> : <div className="empty"><Star size={26}/><p>No cards in this set yet.</p><button onClick={() => switchFilter('letters')}>All letters</button></div>}
      </>}

      {mode === 'test' && phase === 'ready' && <>
        <div className="test-config">
          <CustomSelect label="Content" value={unit} onChange={v=>setUnit(v as TestUnit)}
            options={[{value:'letter',label:'Letters'},{value:'word',label:'Words (whole)'},{value:'recall',label:'Word Recall'}]}/>
          {unit==='recall'?<>
            <CustomSelect label="Difficulty" value={recallDifficulty} onChange={v=>setRecallDifficulty(v as RecallDifficulty)}
              options={Object.entries(recallLevels).map(([value,level])=>({value,label:level.label}))}/>
            <CustomSelect label="Words" value={String(recallCount)} onChange={v=>setRecallCount(Number(v) as RecallCount)}
              options={[{value:'5',label:'5 words'},{value:'10',label:'10 words'},{value:'20',label:'20 words'}]}/>
          </>:<>
            <CustomSelect label="Direction" value={direction} onChange={v=>setDirection(v as TestDirection)}
              options={[{value:'decode',label:'Read symbols'},{value:'encode',label:'Pick symbols'}]}/>
            <CustomSelect label="Session" disabled={a11y.untimed} value={effectiveLength} onChange={v=>setLength(v as TestLength)}
              options={[{value:'10',label:'10 questions'},{value:'60',label:'60 seconds'},{value:'180',label:'3 minutes'}]}/>
          </>}
        </div>
        <div className="ready-hero"><Clock3 size={38}/><h2>Ready when you are.</h2>
          {unit === 'recall' ? <p>Watch one symbol at a time, then type the complete word from memory. {recallLevels[recallDifficulty].min}–{recallLevels[recallDifficulty].max} letters, {(recallLevels[recallDifficulty].milliseconds/1000).toFixed(2)} seconds per letter. Replay and retry as needed—no countdown.</p>
          : <p>{unit === 'letter' ? 'Match individual characters.' : 'Read or recognize complete words.'} {direction === 'decode' ? 'Identify what the symbols mean.' : 'Choose the correct symbols.'}</p>}
        </div>
        {latest && <p className="prior-score">Last {latest.unit === 'recall' ? 'Word Recall' : latest.unit} test · {latest.wordRecall ? `${latest.wordRecall.metrics.solved}/${latest.wordRecall.metrics.presented} solved · ${latest.wordRecall.metrics.accuracy}% guess accuracy` : `${latest.metrics.accuracy}% accuracy${a11y.accuracyOnly ? '' : ` · ${latest.metrics.correctPerMinute} correct/min`}`}</p>}
        <button ref={startRef} className="primary-action full" onClick={beginTest}>Start test <ArrowRight size={18}/></button>
      </>}

      {mode === 'test' && unit !== 'recall' && phase === 'running' && active && <>
        <div className="progress-line"><span>{unit === 'letter' ? 'LETTER' : 'WORD'} · Question {questionIndex + 1}</span><span>{effectiveLength === '10' ? `${attempts.length}/10` : `${remaining}s`}</span></div>
        <div className="meter" aria-hidden="true"><span style={{width: `${effectiveLength === '10' ? attempts.length * 10 : (Number(effectiveLength) - remaining)/Number(effectiveLength)*100}%`}}/></div>
        <div className="question-prompt" ref={promptRef} tabIndex={-1} role="group" aria-label={`Question ${questionIndex + 1}: ${direction === 'decode' ? selectedCourses.map(id=>describeSequence(id,active.answer)).join('; ') : active.answer}. ${direction === 'decode' ? 'Identify the symbols' : 'Choose matching symbols'}`}>
          <small>{direction === 'decode' ? 'WHAT DOES THIS SAY?' : 'WHICH SYMBOLS MATCH?'}</small>
          <div className="question-display">{direction === 'decode'
            ? (unit === 'letter' ? <CombinedSymbols languages={selectedCourses} text={active.answer}/> : <CombinedSymbols languages={selectedCourses} text={active.answer}/>)
            : <span className="large-character word">{active.answer}</span>}
          </div>
          {prefs.audioEnabled && <button className="replay" onClick={() => void speak(active.answer)}><Volume2 size={16}/> Replay</button>}
        </div>
        {unit === 'word' && direction === 'decode' ? <form className="word-entry" onSubmit={e => {e.preventDefault(); submitAnswer(typedAnswer);}}>
          <input aria-label="Type the word" placeholder="Type the word…" autoCapitalize="characters" autoComplete="off" spellCheck={false} disabled={answer !== null} value={typedAnswer} onChange={e => setTypedAnswer(e.target.value.toUpperCase().replace(/[^A-Z]/g,''))} maxLength={12}/>
          {answer === null && <button type="submit" className="primary-action" disabled={!typedAnswer.trim()}>Check</button>}
        </form> : <div className={unit === 'letter' ? 'options' : 'options word-options'} role="group" aria-label="Answer choices" onKeyDown={e=>{if(/^[1-4]$/.test(e.key)&&answer===null){e.preventDefault();const choice=answerOptions[Number(e.key)-1];if(choice)submitAnswer(choice);}}}>
          {answerOptions.map((choice,index) => <button key={choice} aria-label={`Option ${index+1}: ${direction === 'encode' ? selectedCourses.map(id=>describeSequence(id,choice)).join('; ') : choice}${answer !== null ? choice === active.answer ? ', correct' : choice === answer ? ', incorrect' : '' : ''}`} disabled={answer !== null} onClick={() => submitAnswer(choice)} className={answer !== null && choice === active.answer ? 'correct' : answer === choice ? 'incorrect' : ''}>
            {direction === 'encode' ? <CombinedSymbols languages={selectedCourses} text={choice} compact={unit === 'word'}/> : choice}
            {answer !== null && choice === active.answer && <Check size={16}/>} {answer === choice && choice !== active.answer && <X size={16}/>}
          </button>)}
        </div>}
        <div className="test-bottom">
          {answer !== null ? <><span aria-live="polite" className={testCorrect ? 'feedback right' : 'feedback wrong'}>{testCorrect ? 'Correct!' : `Answer: ${active.answer}`}</span><button ref={nextRef} className="primary-action" onClick={() => {if (effectiveLength === '10' && questionIndex + 1 >= 10) finishTest(); else nextQuestion();}}>Next <ArrowRight size={17}/></button></>
            : <><span className="subtle">{prefs.audioEnabled ? 'Morse audio is an optional clue.' : 'First answer counts toward your grade.'}</span><button className="text-action" onClick={finishTest}>End test</button></>}
        </div>
      </>}


      {mode === 'test' && unit === 'recall' && phase === 'running' && recallWord && <>
        <div className="progress-line" aria-live="polite">
          <span>WORD {recallIndex+1} OF {recallWords.length}</span>
          <span>{recallMetrics.solved} solved · {recallMetrics.replays+recallReplays} replays</span>
        </div>
        <div className="meter" role="progressbar" aria-label="Word Recall session progress" aria-valuenow={recallResults.length} aria-valuemin={0} aria-valuemax={recallWords.length}>
          <span style={{width:`${recallWords.length ? recallResults.length/recallWords.length*100 : 0}%`}}/>
        </div>
        {recallStage === 'showing' ? <div className="recall-prompt" role="group" aria-label={`Playing word, symbol ${recallLetter+1} of ${recallWord.length}`}>
          <span className="recall-caption">WATCH THE SYMBOLS</span>
          <div className="recall-symbol" key={`${recallWord}-${recallLetter}`}>
            <CombinedSymbols languages={selectedCourses} text={recallWord[recallLetter]}/>
          </div>
          <span className="recall-position">Symbol {recallLetter+1} of {recallWord.length}</span>
        </div> : recallStage === 'answering' ? <div className="recall-prompt recall-answer-prompt">
          <span className="recall-caption">THE SYMBOLS ARE HIDDEN</span>
          <div className="recall-question">What was the word?</div>
          <span className="recall-position">Enter the word from memory. Replay if needed.</span>
        </div> : <div className="recall-prompt recall-feedback-prompt">
          <span className="recall-caption" aria-live="polite">{recallMessage}</span>
          <div className="recall-correct-word">{recallWord}</div>
          <span className="recall-position">{recallLast?.solved ? `${recallLast.guesses} ${recallLast.guesses===1?'attempt':'attempts'} · ${recallLast.replays} ${recallLast.replays===1?'replay':'replays'} · ${(recallLast.elapsedMs/1000).toFixed(1)}s` : 'Word skipped; not counted as solved.'}</span>
        </div>}
        {recallStage === 'answering' && <form className="word-entry recall-entry" onSubmit={e=>{e.preventDefault();submitRecallGuess();}}>
          <label htmlFor="recall-input" className="sr-only">Type the word shown in symbols</label>
          <input ref={recallInputRef} id="recall-input" value={recallInput}
            onChange={e=>{setRecallInput(e.target.value.toUpperCase().replace(/[^A-Z]/g,'').slice(0,9));setRecallMessage('');}}
            autoCapitalize="characters" autoComplete="off" spellCheck={false} maxLength={9} placeholder="Type the word…"/>
          <button type="submit" className="primary-action" disabled={!recallInput.trim()}>Check</button>
        </form>}
        {recallStage === 'answering' && <p className="recall-note" role="status">{recallMessage || `${recallGuesses} ${recallGuesses===1?'attempt':'attempts'} so far`}</p>}
        <div className="recall-actions">
          {recallStage !== 'feedback' ? <>
            <button className="secondary-action" type="button" onClick={replayRecall}><RotateCcw size={17}/> Replay word</button>
            <button className="text-action" onClick={skipRecall}>Skip word</button>
            <button className="text-action" onClick={finishTest}>End test</button>
          </> : <button ref={recallNextRef} className="primary-action full" onClick={nextRecall}>{recallIndex+1===recallWords.length ? 'View results' : 'Next word'} <ArrowRight size={18}/></button>}
        </div>
      </>}

      {mode === 'test' && unit === 'recall' && phase === 'finished' && <>
        <div className="result-hero recall-result" ref={resultRef} tabIndex={-1}
          role="group" aria-label={`Word Recall complete. ${recallMetrics.solved} of ${recallMetrics.presented} words solved. ${recallMetrics.accuracy} percent guess accuracy.`}>
          <Trophy size={34}/><h2>{recallMetrics.solved}/{recallMetrics.presented}</h2><p>Words solved · {recallMetrics.completionRate}% completion</p>
        </div>
        <div className="recall-result-grid">
          <div><strong>{recallMetrics.accuracy}%</strong><small>Guess accuracy</small></div>
          <div><strong>{recallMetrics.firstTryRate}%</strong><small>First try</small></div>
          {!a11y.accuracyOnly && <>
            <div><strong>{recallMetrics.attemptsPerSuccess}</strong><small>Attempts / success</small></div>
            <div><strong>{recallMetrics.averageSeconds}s</strong><small>Avg. time to solve</small></div>
            <div><strong>{recallMetrics.replays}</strong><small>Total replays</small></div>
            <div><strong>{recallMetrics.averageReplays}</strong><small>Replays / word</small></div>
          </>}
        </div>
        <p className="result-note">Guess accuracy = successful answers / all guesses. Skipped words lower completion rate. Timing includes initial playback and replays. Results are saved on this device.</p>
        <div className="result-actions">
          <button className="secondary-action" onClick={()=>{setPhase('ready');requestAnimationFrame(()=>startRef.current?.focus());}}>Change settings</button>
          <button className="primary-action" onClick={beginTest}>Try again <ArrowRight size={17}/></button>
        </div>
      </>}

      {mode === 'test' && unit !== 'recall' && phase === 'finished' && <>
        <div className="result-hero" ref={resultRef} tabIndex={-1} role="group" aria-label={`Test complete. ${metrics.accuracy} percent accuracy. ${metrics.correct} correct of ${metrics.answered}.`}><Trophy size={40}/><h2>{metrics.accuracy}%</h2><p>{metrics.correct} correct out of {metrics.answered}</p></div>
        {!a11y.accuracyOnly && <div className="result-grid"><div><strong>{metrics.averageSeconds}s</strong><small>avg / answer</small></div><div><strong>{metrics.correctPerMinute}</strong><small>correct / min</small></div><div><strong>{metrics.charactersPerMinute}</strong><small>characters / min</small></div></div>}
        <p className="result-note">Results are saved on this device. {a11y.accuracyOnly ? 'Accuracy includes mistakes.' : 'Speed measures correct answers per elapsed minute; accuracy includes mistakes.'}</p>
        <div className="result-actions"><button className="secondary-action" onClick={() => {setPhase('ready');requestAnimationFrame(()=>startRef.current?.focus());}}>Change settings</button><button className="primary-action" onClick={beginTest}>Try again <ArrowRight size={18}/></button></div>
      </>}

      {mode==='type'&&<>
        <label className="type-label" htmlFor="free-input">Your text</label>
        {shareMessage&&<p className="type-hint" role="status">{shareMessage}</p>}
        <textarea ref={typeRef} id="free-input" rows={2} value={input}
          onChange={e=>{setShareMessage('');setInput(e.target.value.slice(0,120));}} maxLength={120}
          placeholder="Start typing…" spellCheck={false}/>
        <div className="type-output">
          <div className="output-header"><strong>OUTPUT</strong><div className="output-buttons">
            {prefs.audioEnabled&&<button onClick={()=>void speak(input)}><Volume2 size={16}/> Play Morse</button>}
            <button onClick={()=>void copyOutput()}><Copy size={16}/>{copied?'Copied':'Copy'}</button>
          </div></div>
          <div className="type-output-content" role="region" aria-label="Translation output" tabIndex={0}>
            {selectedCourses.map(id=><div className="type-language" key={id}>
              {selectedCourses.length>1&&<h2>{languageLabel(id)}</h2>}
              {id==='morse'
                ?<div className="morse-text" role="img" aria-label={describeMorsePattern(translateText(id,input))}>
                  {translateText(id,input).replaceAll('.', '·').replaceAll('-', '−')}
                 </div>
                :id==='braille'?<div className="type-sequence">{brailleTextCells([...input].slice(0,50).join('')).map((cells,i)=>
                  cells===' '?<span key={i} className="word-gap"/>:
                  <span className="type-cell" key={i}>{cells?.map((dots,j)=><BrailleCell key={j} dots={dots}/>)??'·'}</span>)}</div>
                :<div className="type-sequence">{[...input.toUpperCase()].slice(0,50).map((ch,i)=>
                   ch===' '?<span key={i} className="word-gap"/>:
                   /^[A-Z]$/.test(ch)?<SymbolVisual key={i} course="asl" card={courseById.asl.cards.find(c=>c.label===ch)!} compact/>:<span key={i}>·</span>)}</div>}
            </div>)}
          </div>
        </div>
      </>}
      </div>
    </main>
    <footer className="app-footer portfolio-footer">
      <span className="footer-identity">SpeakEasy · <ReleaseVersion /></span>
      <a href="/privacy/">Privacy Policy</a>
      <a href="https://davidlwatsonjr.com/" rel="noopener noreferrer">David Watson</a>
    </footer>
    <UpdateNotice />
    <dialog ref={dialogRef} className="modal settings-dialog" aria-labelledby="settings-title"
      onCancel={e=>{e.preventDefault();setSettings(false);}} {...settingsBackdrop}>
      <div className="modal-top">
        <h2 id="settings-title">Settings</h2>
        <button className="icon-button" onClick={()=>setSettings(false)} aria-label="Close"><X size={18}/></button>
      </div>
      <div className="settings-tabs" role="tablist" aria-label="Settings categories"
        onKeyDown={e=>{
          const tabs:('study'|'audio'|'accessibility')[]=['study','audio','accessibility'];
          const index=tabs.indexOf(settingsTab);
          const next=e.key==='ArrowRight'?(index+1)%tabs.length:e.key==='ArrowLeft'?(index+tabs.length-1)%tabs.length:e.key==='Home'?0:e.key==='End'?tabs.length-1:-1;
          if(next>=0){e.preventDefault();switchSettingsTab(tabs[next]);requestAnimationFrame(()=>document.getElementById('settings-tab-'+tabs[next])?.focus());}
        }}>
        {(['study','audio','accessibility'] as const).map(tab=><button key={tab} type="button"
          id={'settings-tab-'+tab} role="tab" aria-controls={'settings-panel-'+tab}
          aria-selected={settingsTab===tab} tabIndex={settingsTab===tab?0:-1}
          onClick={()=>switchSettingsTab(tab)}>
          {tab==='study'?'Study':tab==='audio'?'Audio':'Accessibility'}
        </button>)}
      </div>
      <div className="modal-scroll" id={'settings-panel-'+settingsTab} role="tabpanel"
        aria-labelledby={'settings-tab-'+settingsTab} tabIndex={0}>
        {settingsTab==='study'&&<div className="settings-section">
          <CustomSelect label="Study set" value={filter} onChange={v=>switchFilter(v as DeckFilter)}
            options={[
              {value:'letters',label:'Letters'},
              ...(selectedCourses.length===1&&course.id!=='asl'?[{value:'numbers',label:'Numbers'}]:[]),
              ...(selectedCourses.length===1&&course.id==='morse'?[{value:'punctuation',label:'Punctuation'}]:[]),
              ...(selectedCourses.length===1?[{value:'all',label:'All symbols'}]:[]),
              {value:'starred',label:'Favorites'},{value:'review',label:'Review'}
            ]}/>
          <label className="setting-check"><input type="checkbox" checked={reverse} onChange={e=>{setReverse(e.target.checked);setRevealed(false);}}/>Reverse flashcards</label>
          <label className="setting-check"><input type="checkbox" checked={randomDeck} onChange={e=>{setRandomDeck(e.target.checked);setDeckIndex(0);setRevealed(false);}}/>Shuffle flashcards</label>
          <DailySettings daily={prefs.daily} now={practiceClock} onChange={daily=>setPrefs(p=>({...p,daily}))}/>
          <nav className="learning-links" aria-label="Learning guides">
            <a href="/learn/asl.html">ASL guide</a>
            <a href="/learn/braille.html">Braille guide</a>
            <a href="/learn/morse.html">Morse guide</a>
          </nav>
        </div>}
        {settingsTab==='audio'&&<div className="settings-section">
          <label className="setting-check"><input type="checkbox" checked={prefs.audioEnabled}
            onChange={e=>{if(!e.target.checked)stopMorse();setPrefs(p=>({...p,audioEnabled:e.target.checked}));}}/>Play Morse audio during practice</label>
          <label htmlFor="morse-wpm">Playback speed: {a11y.wpm} WPM</label>
          <input id="morse-wpm" type="range" min={5} max={30} value={a11y.wpm} onChange={e=>updateAccessibility('wpm',Number(e.target.value))}/>
          <label htmlFor="morse-volume">Volume: {a11y.volume}%</label>
          <input id="morse-volume" type="range" min={0} max={100} value={a11y.volume} onChange={e=>updateAccessibility('volume',Number(e.target.value))}/>
          <button className="secondary-action" onClick={()=>void speak('SOS')}>Preview Morse audio</button>
        </div>}
        {settingsTab==='accessibility'&&<div className="settings-section">
          {([['contrast','Enhanced contrast'],['large','Larger text and controls'],['reduceMotion','Reduce motion'],['untimed','Untimed tests only'],['accuracyOnly','Show accuracy only']] as const).map(([key,label])=>
            <label className="setting-check" key={key}><input type="checkbox" checked={a11y[key]} onChange={e=>updateAccessibility(key,e.target.checked)}/>{label}</label>)}
        </div>}
      </div>
      <div className="modal-actions"><button className="primary-action" type="button" onClick={()=>setSettings(false)}>Done</button></div>
    </dialog>
    <dialog ref={progressDialogRef} className="modal progress-dialog" aria-labelledby="progress-title"
      onCancel={e=>{e.preventDefault();setProgressOpen(false);}} {...progressBackdrop}>
      <div className="modal-top">
        <h2 id="progress-title">Learning progress</h2>
        <button className="icon-button" onClick={()=>setProgressOpen(false)} aria-label="Close progress"><X size={18}/></button>
      </div>
      <div className="modal-scroll progress-content" tabIndex={0}>
        <div className="progress-summary">
          <div><strong>{totalMastered}/{totalCards}</strong><span>Selected letters mastered</span></div>
          <div><strong>{prefs.sessions.length}</strong><span>Saved tests</span></div>
        </div>
        <h3>Daily practice</h3>
        <p className="progress-empty">{Math.min(practiceStatus.count,practiceStatus.goal)}/{practiceStatus.goal} symbols reviewed today · {practiceStatus.streak} day streak</p>
        <h3>By language</h3>
        <div className="progress-courses">
          {progressByLanguage.map(item=><div className="progress-course" key={item.id}>
            <div><strong>{languageLabel(item.id)}</strong><span>{item.mastered}/26 mastered · {item.practiced} practiced</span></div>
            <div className="progress-track" role="progressbar" aria-label={languageLabel(item.id)+' letters mastered'}
              aria-valuenow={item.mastered} aria-valuemin={0} aria-valuemax={26}>
              <span style={{width:(item.mastered/26*100)+'%'}}/>
            </div>
          </div>)}
        </div>
        <h3>Guided lessons</h3>
        {(['asl','braille'] as const).map(id=>{
          const item=readGuided(id);
          const labels=id==='asl'?'ASL fingerspelling':'Visual Braille';
          return <p className="progress-empty" key={id}>{labels}: lesson {item.lessonIndex+1} · {item.history.length} completed sessions.</p>;
        })}
        <h3>Morse listening</h3>
        <p className="progress-empty">Current Koch lesson: {readTrainingProgress().lesson} · {readTrainingProgress().history.length} listening sessions.</p>
        <h3>Recent tests</h3>
        {recentSessions.length ? <ol className="progress-history">
          {recentSessions.map(session=><li key={session.id}>
            <div><strong>{session.wordRecall?'Word Recall':session.unit==='letter'?'Letters':'Words'}</strong>
              <span>{(session.languages||[session.course]).map(languageLabel).join(' + ')}</span></div>
            <span>{session.wordRecall
              ? session.wordRecall.metrics.solved+'/'+session.wordRecall.metrics.presented+' solved · '+session.wordRecall.metrics.accuracy+'% guess accuracy'
              : session.metrics.accuracy+'% accuracy'}</span>
          </li>)}
        </ol> : <p className="progress-empty">No completed tests yet.</p>}
        <button className="danger-button" onClick={clearData}>Delete saved progress</button>
        {deleteNotice&&<p role="alert">{deleteNotice}</p>}
      </div>
      <div className="modal-actions"><button className="primary-action" type="button" onClick={()=>setProgressOpen(false)}>Close</button></div>
    </dialog>
    <dialog ref={deleteDialogRef} className="modal" aria-labelledby="delete-progress-title"
      onCancel={event=>{event.preventDefault();setDeleteConfirmOpen(false);}} {...deleteBackdrop}>
      <div className="modal-top"><h2 id="delete-progress-title">Delete saved progress?</h2><button className="icon-button" type="button" aria-label="Close deletion confirmation" onClick={()=>setDeleteConfirmOpen(false)}><X size={20}/></button></div>
      <div className="modal-scroll"><p>Delete local study progress, favorites, guided lessons, and test history on this device?</p></div>
      <div className="modal-actions"><button type="button" className="secondary-action" ref={deleteCancelRef} onClick={()=>setDeleteConfirmOpen(false)}>Cancel</button>
        <button type="button" className="danger-button" onClick={confirmClearData}>Delete progress</button></div>
    </dialog>
    {cloudEnabled&&<dialog ref={accountDialogRef} className="modal account-dialog" aria-labelledby="account-title"
      onCancel={e=>{e.preventDefault();closeAccount();}} {...accountBackdrop}>
      <div className="modal-top">
        <h2 id="account-title">Account and sync</h2>
        <button className="icon-button" onClick={closeAccount} disabled={accountBusy} aria-label="Close account"><X size={18}/></button>
      </div>
      <AccountPanel onClose={closeAccount} onUserChange={setAccountUser} onBusyChange={setAccountBusy}/>
      <div className="modal-actions"><button className="primary-action" type="button" disabled={accountBusy} onClick={closeAccount}>Close</button></div>
    </dialog>}
  </div>;
}
createRoot(document.getElementById('root')!).render(<React.StrictMode><App/></React.StrictMode>);

