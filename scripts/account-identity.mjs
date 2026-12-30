// Only resolved by the isolated account build. Never contact Firebase.
const user={uid:'fixture',email:'person@example.com',providerData:[],getIdToken:async()=>'fixture'};
const signedIn=()=>sessionStorage.getItem('fixture:signed-out')===null;
export const getApps=()=>[];
export const initializeApp=()=>({});
export const getAuth=()=>({currentUser:signedIn()?user:null});
export const isSignInWithEmailLink=()=>false;
export const onAuthStateChanged=(_,callback)=>{callback(signedIn()?user:null);return()=>{};};
export const signOut=async()=>sessionStorage.setItem('fixture:signed-out','1');
export class GoogleAuthProvider{}
export const EmailAuthProvider={};
const unavailable=()=>{throw Error('Unavailable in fixture');};
export {unavailable as linkWithCredential,unavailable as sendSignInLinkToEmail,
  unavailable as signInWithEmailLink,unavailable as signInWithPopup};
