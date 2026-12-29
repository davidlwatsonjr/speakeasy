import { replaceModalRoute } from '../modal-history.js';
import {getApps,initializeApp} from 'firebase/app';
import {
  EmailAuthProvider,GoogleAuthProvider,getAuth,isSignInWithEmailLink,
  linkWithCredential,onAuthStateChanged,sendSignInLinkToEmail,
  signInWithEmailLink,signInWithPopup,signOut,type User
} from 'firebase/auth';
const apiKey=import.meta.env.VITE_SPEAKEASY_FIREBASE_API_KEY;
const authDomain=import.meta.env.VITE_SPEAKEASY_FIREBASE_AUTH_DOMAIN;
const appId=import.meta.env.VITE_SPEAKEASY_FIREBASE_APP_ID;
const apiUrl=import.meta.env.VITE_SPEAKEASY_API_URL;
export const cloudEnabled=Boolean(apiKey&&authDomain&&appId&&apiUrl);
export const magicLinkEnabled=import.meta.env.VITE_SPEAKEASY_MAGIC_LINKS==='true';
export const cloudUrl:string|undefined=apiUrl;
const pendingEmailKey='speakeasy:auth:email';
const pendingLinkKey='speakeasy:auth:link-uid';
function auth(){
  if(!cloudEnabled)throw new Error('Account sync has not been configured.');
  const name='speakeasy-cloud';
  const app=getApps().find(a=>a.name===name)??initializeApp({
    apiKey,authDomain,projectId:'davidlwatsonjr-speakeasy',appId
  },name);
  return getAuth(app);
}
export function subscribeAuth(callback:(user:User|null)=>void){return onAuthStateChanged(auth(),callback);}
export function emailLinkPending(){
  try{return cloudEnabled&&isSignInWithEmailLink(auth(),window.location.href)}
  catch{return false;}
}
export async function loginGoogle(){return signInWithPopup(auth(),new GoogleAuthProvider());}
export async function logout(){await signOut(auth());}
export async function requestEmailLink(email:string,linkUid:string|null){
  const address=email.trim().toLowerCase();
  if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address))throw new Error('Enter a valid email address.');
  const url=new URL(window.location.origin+'/');
  url.searchParams.set('auth','finish');
  await sendSignInLinkToEmail(auth(),address,{url:url.toString(),handleCodeInApp:true});
  localStorage.setItem(pendingEmailKey,address);
  if(linkUid)localStorage.setItem(pendingLinkKey,linkUid);
  else localStorage.removeItem(pendingLinkKey);
}
export function pendingEmail(){return localStorage.getItem(pendingEmailKey)||''}
export async function finishEmailLink(email:string){
  if(!emailLinkPending())throw new Error('This sign-in link is invalid or has expired.');
  const address=email.trim().toLowerCase();
  const user=auth().currentUser;
  const linkUid=localStorage.getItem(pendingLinkKey);
  const url=window.location.href;
  // Provider linking must happen on the original signed-in account. Never
  // merge two accounts solely because their email address strings match.
  let result:User;
  if(linkUid&&user?.uid===linkUid){
    const credential=EmailAuthProvider.credentialWithLink(address,url);
    result=(await linkWithCredential(user,credential)).user;
  }else if(linkUid){
    throw new Error('Open this link in the browser where you started account linking.');
  }else result=(await signInWithEmailLink(auth(),address,url)).user;
  localStorage.removeItem(pendingEmailKey);
  localStorage.removeItem(pendingLinkKey);
  const clean=new URL(window.location.origin+window.location.pathname);
  replaceModalRoute(null,'',clean.pathname+clean.search+clean.hash);
  return result;
}
export type {User};
export function authErrorMessage(error:unknown):string{
  const code=error&&typeof error==='object'&&'code' in error?error.code:null;
  switch(code){
    case 'auth/unauthorized-domain':
    case 'auth/unauthorized-continue-uri':
      return 'This site is not authorized for sign-in in Firebase.';
    case 'auth/operation-not-allowed':
      return 'This sign-in method is disabled in Firebase.';
    case 'auth/popup-blocked':
      return 'Allow pop-ups for SpeakEasy, then try again.';
    case 'auth/popup-closed-by-user':
      return 'The Google sign-in window closed before sign-in completed.';
    case 'auth/invalid-action-code':
    case 'auth/expired-action-code':
      return 'This sign-in link is invalid or has expired. Request a new link.';
    case 'auth/network-request-failed':
      return 'Could not reach Firebase. Check your connection and try again.';
    case 'auth/too-many-requests':
      return 'Too many sign-in attempts. Try again later.';
    default:
      return typeof code==='string'&&code.startsWith('auth/')
        ?'Sign-in failed ('+code+'). Please try again.'
        :'Unable to complete that request. Please try again.';
  }
}
