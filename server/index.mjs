import {initializeApp,applicationDefault} from 'firebase-admin/app';
import {getAuth} from 'firebase-admin/auth';
import {getFirestore} from 'firebase-admin/firestore';
import {createHandler,serve} from './api.mjs';

const projectId=process.env.FIREBASE_PROJECT_ID;
if(!projectId)throw new Error('FIREBASE_PROJECT_ID is required.');
initializeApp({credential:applicationDefault(),projectId});
const db=getFirestore();
const auth=getAuth();
const collection=db.collection('speakeasyUsers');
const location=(uid,key)=>collection.doc(uid).collection('progress').doc(key);
const store={
  async readAll(uid,keys){
    const docs=await db.getAll(...keys.map(key=>location(uid,key)));
    return Object.fromEntries(keys.map((key,index)=>[key,docs[index].exists?docs[index].data():null]));
  },
  async read(uid,key){
    const doc=await location(uid,key).get();
    return doc.exists?doc.data():null;
  },
  async compareAndSwap(uid,key,baseRevision,value){
    const ref=location(uid,key);
    return db.runTransaction(async tx=>{
      const snap=await tx.get(ref);
      const current=snap.exists?snap.data():null;
      const revision=current?.revision??0;
      if(baseRevision!==revision)return {conflict:true,revision};
      const next={
        revision:revision+1,
        updatedAt:new Date().toISOString(),
        deleted:value===null,
        ...(value!==null?{value}: {})
      };
      // Always overwrite the previous payload so tombstones remove old history.
      tx.set(ref,next);
      return next;
    });
  }
};
serve(createHandler({
  verify:async token=>(await auth.verifyIdToken(token,true)).uid,
  store
}));
