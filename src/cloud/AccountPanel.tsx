import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {cloudApi} from './api';
import {ConfirmDialog} from '../components/ConfirmDialog';
import {
  authErrorMessage,cloudUrl,magicLinkEnabled,emailLinkPending,finishEmailLink,loginGoogle,logout,pendingEmail,
  requestEmailLink,subscribeAuth,type User
} from './auth';
import {
  ACTIVE_ACCOUNT_KEY,activateAccount,activatedAccount,cacheAccountData,canRestoreAccount,restoreAccountData,localCopyExists,replaceCloud,
  replaceLocal,restoreGuest,syncAccount,syncErrorMessage
} from './sync';
import {withoutLanguages} from '../lib/deepLink';
import './account.css';

interface Question {title:string;message:string;confirmLabel:string;destructive?:boolean;uid:string;run:()=>void}

/** The address names this device's previous languages and wins over saved ones on
 * load. Left in place, it would undo a downloaded choice and upload the old one,
 * so two devices would overwrite each other and reload forever. */
function reloadWithSavedLanguages(){
  window.history.replaceState(window.history.state,'',window.location.pathname+withoutLanguages(window.location.search)+window.location.hash);
  window.location.reload();
}

export function AccountPanel({onClose,onUserChange,onBusyChange}:{onClose:()=>void;onUserChange?:(user:User|null)=>void;onBusyChange?:(busy:boolean)=>void}){
  const [user,setUser]=useState<User|null>(null);
  const [authLoaded,setAuthLoaded]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  const [email,setEmail]=useState(pendingEmail);
  const [hasLink,setHasLink]=useState(emailLinkPending);
  const [active,setActive]=useState(false);
  const [syncState,setSyncState]=useState<'synced'|'offline'|'conflict'|'idle'>('idle');
  const [lookupFailed,setLookupFailed]=useState(false);
  const [lookupAttempt,retryLookup]=useState(0);
  const [hasRemote,setHasRemote]=useState<boolean|null>(null);
  const [question,setQuestion]=useState<Question|null>(null);
  const questionOpen=useRef(false);
  const sending=useRef(false);
  const syncBusy=useRef(false);
  const account=useMemo(()=>user&&cloudUrl?cloudApi(cloudUrl,()=>user.getIdToken()):null,[user]);
  useEffect(()=>subscribeAuth(u=>{
    onUserChange?.(u);
    // Firebase may revoke/expire a persisted session. Account data must never
    // remain in the public guest namespace after the identity disappears.
    if(!u&&localStorage.getItem(ACTIVE_ACCOUNT_KEY)){
      restoreGuest();
      window.location.reload();
      return;
    }
    setUser(u);setAuthLoaded(true);
    setActive(Boolean(u&&activatedAccount(u.uid)));
    setHasRemote(null);setLookupFailed(false);
  }),[onUserChange]);
  useEffect(()=>{if(emailLinkPending())setHasLink(true)},[]);
  const remoteData=useCallback(async()=>{
    if(!account)return null;
    const remote=await account.readAll();
    return Object.values(remote).some(v=>v.json!==null);
  },[account]);
  useEffect(()=>{
    if(!user||active||hasLink||hasRemote!==null||!account)return;
    let cancelled=false;
    setLookupFailed(false);
    void remoteData().then(v=>{if(!cancelled)setHasRemote(v)})
      .catch(()=>{if(!cancelled){setSyncState('offline');setLookupFailed(true)}});
    return()=>{cancelled=true};
  },[user,active,account,hasRemote,hasLink,remoteData,lookupAttempt]);
  // Background sync waits while a question is open, so the copies being compared
  // cannot change underneath the person answering.
  questionOpen.current=question!==null;
  // A question asked about one account or sync state must never act on another.
  useEffect(()=>setQuestion(null),[user,syncState]);
  const syncNow=useCallback(async()=>{
    if(!user||!account||!activatedAccount(user.uid)||syncBusy.current||questionOpen.current)return;
    syncBusy.current=true;
    try{
      const status=await syncAccount(user.uid,account);
      setSyncState(status.status);
      if(status.message.startsWith('Newer cloud progress downloaded'))reloadWithSavedLanguages();
    }catch(e){
      const result=syncErrorMessage(e);
      setSyncState(result.status);
    }finally{syncBusy.current=false;}
  },[user,account]);
  useEffect(()=>{
    if(!user||!active||hasLink)return;
    void syncNow();
    const interval=window.setInterval(()=>{if(navigator.onLine)void syncNow()},2000);
    const refresh=()=>void syncNow();
    window.addEventListener('online',refresh);
    document.addEventListener('visibilitychange',refresh);
    return()=>{clearInterval(interval);window.removeEventListener('online',refresh);document.removeEventListener('visibilitychange',refresh)};
  },[user,active,syncNow,hasLink]);
  async function perform(action:()=>Promise<void>){
    if(busy)return;
    setBusy(true);onBusyChange?.(true);setError('');setNotice('');
    try{await action()}
    catch(e){setError(e instanceof Error&&/valid email|Open this link|not been configured|invalid or has expired/.test(e.message)
      ?e.message:authErrorMessage(e))}
    finally{setBusy(false);onBusyChange?.(false)}
  }
  function ask(next:Omit<Question,'uid'>){
    if(busy||!user)return;
    setError('');setNotice('');
    setQuestion({...next,uid:user.uid});
  }
  function chooseProgress(choice:'upload'|'download'){
    if(choice==='upload'&&hasRemote)ask({title:'Replace cloud progress?',
      message:'This will replace any cloud progress with this device’s progress.',
      confirmLabel:'Replace cloud progress',run:()=>void activate(choice)});
    else if(choice==='download'&&localCopyExists())ask({title:'Load saved account progress?',
      message:'This device’s guest progress will be backed up locally.',
      confirmLabel:'Load account progress',destructive:false,run:()=>void activate(choice)});
    else void activate(choice);
  }
  async function activate(choice:'upload'|'download'){
    if(!account||!user)return;
    await perform(async()=>{
      await activateAccount(user.uid,account,choice);
      setActive(true);setSyncState('synced');
      // The app's React learning state must be rehydrated from the selected data.
      if(choice==='download')reloadWithSavedLanguages();
      else window.location.reload();
    });
  }
  function requestExit(){
    if(syncState==='conflict')ask({title:'Sign out with an unresolved conflict?',
      message:'Both copies have changes and neither has been chosen yet.',
      confirmLabel:'Sign out anyway',run:()=>void exitAccount()});
    else void exitAccount();
  }
  async function exitAccount(){
    await perform(async()=>{
      // Keep the signed-in copy in its account baseline until the next sign-in.
      if(active)cacheAccountData(user!.uid);
      await logout();
      restoreGuest();
      setUser(null);setActive(false);
      window.location.reload();
    });
  }
  async function completeLink(){
    await perform(async()=>{
      const u=await finishEmailLink(email);
      setHasLink(false);setUser(u);
      setEmail('');setNotice('Email sign-in completed.');
    });
  }
  async function sendLink(){
    if(sending.current)return;
    sending.current=true;
    await perform(async()=>{
      await requestEmailLink(email,user?.uid??null);
      setNotice('Check your email for a one-time sign-in link. You can also open it on another device.');
    });
    sending.current=false;
  }
  function chooseCopy(choice:'local'|'cloud'){
    ask(choice==='local'
      ?{title:'Replace all cloud progress?',message:'This device’s copy will replace it. Other devices will receive it.',
        confirmLabel:'Replace cloud progress',run:()=>void resolveConflict(choice)}
      :{title:'Replace this device’s progress?',message:'The cloud copy will replace it. A local backup will be kept.',
        confirmLabel:'Replace this device',run:()=>void resolveConflict(choice)});
  }
  async function resolveConflict(choice:'local'|'cloud'){
    if(!account||!user)return;
    await perform(async()=>{
      if(choice==='local')await replaceCloud(user.uid,account);
      else await replaceLocal(user.uid,account);
      setSyncState('synced');setNotice('Sync conflict resolved.');
      if(choice==='cloud')reloadWithSavedLanguages();
    });
  }
  return <><div className="account-panel">
    {!authLoaded&&<p>Checking account…</p>}
    {hasLink&&<form onSubmit={e=>{e.preventDefault();void completeLink();}}>
      <h3>Finish email sign-in</h3>
      <p>Enter the address that received the link. The address is not included in the link itself.</p>
      <label htmlFor="account-email-complete">Email address</label>
      <input id="account-email-complete" value={email} onChange={e=>setEmail(e.target.value)}
        type="email" autoComplete="email" required/>
      <button className="primary-action" type="submit" disabled={busy}>Complete sign-in</button>
    </form>}
    {authLoaded&&!user&&!hasLink&&<>
      <p>Keep learning without an account, or sign in to continue on another device.</p>
      <button type="button" className="primary-action" disabled={busy} onClick={()=>void perform(async()=>{await loginGoogle()})}>
        Sign in with Google
      </button>
      {magicLinkEnabled&&<form onSubmit={e=>{e.preventDefault();void sendLink();}}>
        <label htmlFor="account-email">Email address</label>
        <input id="account-email" type="email" autoComplete="email" required value={email}
          onKeyDown={event => {
          if (event.key !== 'Enter' || event.nativeEvent.isComposing) return;
          event.preventDefault();
          event.stopPropagation();
          if (!busy) event.currentTarget.form?.requestSubmit();
        }}
          onChange={e=>setEmail(e.target.value)} placeholder="you@example.com"/>
        <button className="secondary-action" disabled={busy} type="submit">Email me a sign-in link</button>
      </form>}
      <button className="account-quiet" disabled={busy} onClick={onClose}>Continue as guest</button>
    </>}
    {authLoaded&&user&&!hasLink&&<>
      <p><strong>Signed in</strong>{user.email?' · '+user.email:''}</p>
      {active?(syncState==='conflict'&&<div className="account-conflict-actions">
        <p role="status">Sync conflict. Both copies have changes. Choose which version to retain.</p>
        <button disabled={busy} onClick={()=>chooseCopy('local')}>Keep this device</button>
        <button disabled={busy} onClick={()=>chooseCopy('cloud')}>Keep cloud copy</button>
      </div>):<div className="account-choose">
        <strong>Choose which learning progress to use</strong>
        {lookupFailed?<>
          <p role="alert">Cloud unavailable. Guest progress is still on this device.</p>
          <button type="button" className="secondary-action" disabled={busy}
            onClick={()=>retryLookup(attempt=>attempt+1)}>Retry cloud connection</button>
        </>:hasRemote===null?<p role="status">Checking account data…</p>:<>
          <p>{hasRemote?'This account already has saved progress.':'No cloud progress found for this account.'}</p>
          <button className="primary-action" disabled={busy} onClick={()=>chooseProgress('download')}>
            {hasRemote?'Continue with cloud progress':'Start with empty cloud progress'}
          </button>
          <button className="secondary-action" disabled={busy} onClick={()=>chooseProgress('upload')}>
            Use this device’s progress
          </button>
          {canRestoreAccount(user.uid)&&<button className="secondary-action" disabled={busy}
            onClick={()=>{
              restoreAccountData(user.uid);
              reloadWithSavedLanguages();
            }}>Resume my previous session on this device</button>}
          <small>We’ll preserve a local guest backup before switching.</small>
        </>}
      </div>}
      {magicLinkEnabled&&<form onSubmit={e=>{e.preventDefault();void sendLink();}}>
        <h3>Add email sign-in to this account</h3>
        <p>Link an email address without creating a separate account. Open the email link on this signed-in browser.</p>
        <label htmlFor="account-link-email">Email address</label>
        <input id="account-link-email" type="email" autoComplete="email" value={email} required
          onChange={e=>setEmail(e.target.value)}/>
        <button className="secondary-action" disabled={busy} type="submit">Send linking email</button>
      </form>}
      <button className="account-quiet" disabled={busy} onClick={requestExit}>Sign out</button>
    </>}
    {error&&<p className="account-error" role="alert">{error}</p>}
    {notice&&<p className="account-notice" role="status">{notice}</p>}
    <p className="account-footnote">Guest learning works offline. Cloud sync uses your account and requires an internet connection. <a className="account-privacy" href="/privacy/">Privacy Policy</a></p>
  </div>
    {/* Outside the panel, whose button and text styles must not reach the dialog. */}
    {question&&question.uid===user?.uid&&<ConfirmDialog
      title={question.title} message={question.message} confirmLabel={question.confirmLabel} destructive={question.destructive}
      onCancel={()=>setQuestion(null)} onConfirm={()=>{setQuestion(null);question.run();}}/>}
  </>;
}
