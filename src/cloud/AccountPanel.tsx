import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {cloudApi} from './api';
import {
  authErrorMessage,cloudUrl,magicLinkEnabled,emailLinkPending,finishEmailLink,loginGoogle,logout,pendingEmail,
  requestEmailLink,subscribeAuth,type User
} from './auth';
import {
  ACTIVE_ACCOUNT_KEY,activateAccount,activatedAccount,cacheAccountData,canRestoreAccount,restoreAccountData,localCopyExists,replaceCloud,
  replaceLocal,restoreGuest,syncAccount,syncErrorMessage
} from './sync';
import './account.css';

export function AccountPanel({onClose}:{onClose:()=>void}){
  const [user,setUser]=useState<User|null>(null);
  const [authLoaded,setAuthLoaded]=useState(false);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  const [email,setEmail]=useState(pendingEmail);
  const [hasLink,setHasLink]=useState(emailLinkPending);
  const [active,setActive]=useState(false);
  const [syncState,setSyncState]=useState<'synced'|'offline'|'conflict'|'idle'>('idle');
  const [lastSync,setLastSync]=useState('');
  const [syncing,setSyncing]=useState(false);
  const [lookupFailed,setLookupFailed]=useState(false);
  const [lookupAttempt,retryLookup]=useState(0);
  const [hasRemote,setHasRemote]=useState<boolean|null>(null);
  const sending=useRef(false);
  const syncBusy=useRef(false);
  const account=useMemo(()=>user&&cloudUrl?cloudApi(cloudUrl,()=>user.getIdToken()):null,[user]);
  useEffect(()=>subscribeAuth(u=>{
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
  }),[]);
  useEffect(()=>{if(emailLinkPending())setHasLink(true)},[]);
  const remoteData=useCallback(async()=>{
    if(!account)return null;
    const keys=['profile','morse-training','morse-timing','guided-asl','guided-braille'] as const;
    const remote=await Promise.all(keys.map(key=>account.read(key)));
    return remote.some(v=>v.json!==null);
  },[account]);
  useEffect(()=>{
    if(!user||active||hasLink||hasRemote!==null||!account)return;
    let cancelled=false;
    setLookupFailed(false);
    void remoteData().then(v=>{if(!cancelled)setHasRemote(v)})
      .catch(()=>{if(!cancelled){setSyncState('offline');setLookupFailed(true)}});
    return()=>{cancelled=true};
  },[user,active,account,hasRemote,hasLink,remoteData,lookupAttempt]);
  const syncNow=useCallback(async()=>{
    if(!user||!account||!activatedAccount(user.uid)||syncBusy.current)return;
    syncBusy.current=true;setSyncing(true);
    try{
      const status=await syncAccount(user.uid,account);
      setSyncState(status.status);
      setNotice(status.message);
      if(status.lastSync)setLastSync(status.lastSync);
      if(status.message.startsWith('Newer cloud progress downloaded'))window.location.reload();
    }catch(e){
      const result=syncErrorMessage(e);
      setSyncState(result.status);setNotice(result.message);
    }finally{syncBusy.current=false;setSyncing(false);}
  },[user,account]);
  useEffect(()=>{
    if(!user||!active||hasLink)return;
    void syncNow();
    const interval=window.setInterval(()=>{if(navigator.onLine)void syncNow()},15000);
    const refresh=()=>void syncNow();
    window.addEventListener('online',refresh);
    document.addEventListener('visibilitychange',refresh);
    return()=>{clearInterval(interval);window.removeEventListener('online',refresh);document.removeEventListener('visibilitychange',refresh)};
  },[user,active,syncNow,hasLink]);
  async function perform(action:()=>Promise<void>){
    if(busy)return;
    setBusy(true);setError('');setNotice('');
    try{await action()}
    catch(e){setError(e instanceof Error&&/valid email|Open this link|not been configured|invalid or has expired/.test(e.message)
      ?e.message:authErrorMessage(e))}
    finally{setBusy(false)}
  }
  async function activate(choice:'upload'|'download'){
    if(!account||!user)return;
    await perform(async()=>{
      if(choice==='upload'&&hasRemote){
        if(!window.confirm('This will replace any cloud progress with this device’s progress. Continue?'))return;
      }else if(choice==='download'&&localCopyExists()){
        if(!window.confirm('Load saved account progress? This device’s guest progress will be backed up locally.'))return;
      }
      await activateAccount(user.uid,account,choice);
      setActive(true);setSyncState('synced');
      // The app's React learning state must be rehydrated from the selected data.
      window.location.reload();
    });
  }
  async function exitAccount(){
    await perform(async()=>{
      // Keep the signed-in copy in its account baseline until the next sign-in.
      if(syncState==='conflict'&&!window.confirm('There is an unresolved sync conflict. Sign out anyway?'))return;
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
  async function resolveConflict(choice:'local'|'cloud'){
    if(!account||!user)return;
    if(!window.confirm(choice==='local'
      ?'Replace all cloud progress with this device’s copy? Other devices will receive it.'
      :'Replace this device’s progress with the cloud copy? A local backup will be kept.'))return;
    await perform(async()=>{
      if(choice==='local')await replaceCloud(user.uid,account);
      else await replaceLocal(user.uid,account);
      setSyncState('synced');setNotice('Sync conflict resolved.');
      if(choice==='cloud')window.location.reload();
    });
  }
  return <div className="account-panel">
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
      <button className="primary-action" disabled={busy} onClick={()=>void perform(async()=>{await loginGoogle()})}>
        Sign in with Google
      </button>
      {magicLinkEnabled&&<form onSubmit={e=>{e.preventDefault();void sendLink();}}>
        <label htmlFor="account-email">Email address</label>
        <input id="account-email" type="email" autoComplete="email" required value={email}
          onChange={e=>setEmail(e.target.value)} placeholder="you@example.com"/>
        <button className="secondary-action" disabled={busy} type="submit">Email me a sign-in link</button>
      </form>}
      <button className="account-quiet" onClick={onClose}>Continue as guest</button>
    </>}
    {authLoaded&&user&&!hasLink&&<>
      <p><strong>Signed in</strong>{user.email?' · '+user.email:''}</p>
      {active?<div className="account-sync-state" role="status">
        <strong>{syncing?'Syncing progress…':syncState==='conflict'?'Sync conflict':syncState==='offline'?'Saving locally':
          syncState==='synced'?'Cloud sync connected':'Checking sync…'}</strong>
        {lastSync&&<small>Last synced: {new Date(lastSync).toLocaleString()}</small>}
        <button type="button" className="secondary-action" disabled={busy||syncing}
          onClick={()=>void syncNow()}>{syncing?'Syncing…':'Sync now'}</button>
        {syncState==='conflict'&&<div className="account-conflict-actions">
          <p>Both copies have changes. Choose which version to retain.</p>
          <button disabled={busy} onClick={()=>void resolveConflict('local')}>Keep this device</button>
          <button disabled={busy} onClick={()=>void resolveConflict('cloud')}>Keep cloud copy</button>
        </div>}
      </div>:<div className="account-choose">
        <strong>Choose which learning progress to use</strong>
        {lookupFailed?<>
          <p role="alert">Cloud unavailable. Guest progress is still on this device.</p>
          <button type="button" className="secondary-action" disabled={busy}
            onClick={()=>retryLookup(attempt=>attempt+1)}>Retry cloud connection</button>
        </>:hasRemote===null?<p role="status">Checking account data…</p>:<>
          <p>{hasRemote?'This account already has saved progress.':'No cloud progress found for this account.'}</p>
          <button className="primary-action" disabled={busy} onClick={()=>void activate('download')}>
            {hasRemote?'Continue with cloud progress':'Start with empty cloud progress'}
          </button>
          <button className="secondary-action" disabled={busy} onClick={()=>void activate('upload')}>
            Use this device’s progress
          </button>
          {canRestoreAccount(user.uid)&&<button className="secondary-action" disabled={busy}
            onClick={()=>{
              restoreAccountData(user.uid);
              window.location.reload();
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
      <button className="account-quiet" disabled={busy} onClick={()=>void exitAccount()}>Sign out</button>
    </>}
    {error&&<p className="account-error" role="alert">{error}</p>}
    {notice&&<p className="account-notice" role="status">{notice}</p>}
    <p className="account-footnote">Guest learning works offline. Cloud sync uses your account and requires an internet connection.</p>
  </div>;
}
