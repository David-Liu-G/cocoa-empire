const {initializeTestEnvironment,assertFails,assertSucceeds}=require('@firebase/rules-unit-testing')
const {doc,getDoc,setDoc,deleteDoc,getDocs,collection}=require('firebase/firestore')
const {randomUUID}=require('node:crypto')
const assert=require('node:assert/strict')
;(async()=>{
 const env=await initializeTestEnvironment({projectId:'demo-cocoa-empire',firestore:{rules:require('fs').readFileSync(__dirname+'/firestore.rules','utf8')}})
 try {
  await env.clearFirestore()
  const client=(uid,provider='apple.com')=>env.authenticatedContext(uid,{firebase:{sign_in_provider:provider,identities:{}}}).firestore()
  const a=client('userA'), b=client('userB'),ref=db=>doc(db,'islands','userA')
  const data={payload:JSON.stringify({v:2,wood:17,time:222}),revision:randomUUID(),parent:''}
  await assertSucceeds(setDoc(ref(a),data))
  for (const db of [b,client('userA','password'),env.unauthenticatedContext().firestore()]){
   await assertFails(getDoc(ref(db)));await assertFails(setDoc(ref(db),{...data,parent:data.revision,revision:randomUUID()}));await assertFails(deleteDoc(ref(db)))
  }
  await assertFails(getDocs(collection(a,'islands')))
  const next={...data,parent:data.revision,revision:randomUUID()}
  await assertFails(setDoc(ref(a),{...next,secret:'unexpected'}))
  await assertFails(setDoc(ref(a),{...next,payload:'x'.repeat(500000)}))
  await assertSucceeds(setDoc(ref(a),next))
  await assertFails(setDoc(ref(a),{...next,revision:randomUUID()}))
  assert.equal((await getDoc(ref(a))).data().revision,next.revision)
  await assertSucceeds(deleteDoc(ref(a)))
  await assertFails(setDoc(ref(a),next))
  console.log('PASS ownership, Apple provider, single reads, schema, conflicts, deletes')
 }finally{await env.cleanup()}
})().catch(e=>{console.error(e);process.exitCode=1})
