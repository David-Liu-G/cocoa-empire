// Public Firebase client configuration. Firestore rules require the signed-in owner's UID.
import {initializeApp} from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js'
import {initializeAuth, indexedDBLocalPersistence, browserLocalPersistence, inMemoryPersistence,
 OAuthProvider, signInWithCredential, signOut, onAuthStateChanged, deleteUser, reauthenticateWithCredential}
 from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js'
const config={"projectId": "cocoa-empire-geliu", "appId": "1:573312480049:web:b28d05d191226152fbb610", "authDomain": "cocoa-empire-geliu.firebaseapp.com", "apiKey": "AIzaSyCQBtZxcK1syNfvxCUFCS0W5IwuZMSMYC4", "messagingSenderId": "573312480049"}
// Keep Firebase persistence on the game origin. No cross-origin popup resolver or auth iframe.
const auth=initializeAuth(initializeApp(config),{
 persistence:[indexedDBLocalPersistence,browserLocalPersistence,inMemoryPersistence]
})
const provider=new OAuthProvider('apple.com')
const redirectURI='https://david-liu-g.github.io/cocoa-empire/'
const hex=bytes=>Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('')
const random=()=>hex(crypto.getRandomValues(new Uint8Array(32)))
const loginError=code=>Object.assign(Error(code),{code})
function timeout(promise,ms,code){
 let timer
 const limit=new Promise((_,reject)=>{timer=setTimeout(()=>reject(loginError(code)),ms)})
 return Promise.race([promise,limit]).finally(()=>clearTimeout(timer))
}
let nextAttempt
async function prepare(){
 if(location.origin!==new URL(redirectURI).origin)throw loginError('auth/unauthorized-domain')
 const state=random(),rawNonce=random()
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(rawNonce))
 if(!window.AppleID?.auth){
  const script=document.createElement('script')
  script.src='https://appleid.cdn-apple.com/appleauth/static/jsapi/appleid/1/'+(document.documentElement.lang==='en-US'?'en_US':'zh_CN')+'/appleid.auth.js'
  await timeout(new Promise((resolve,reject)=>{
   script.onload=resolve
   script.onerror=()=>reject(loginError('apple/sdk'))
   document.head.appendChild(script)
  }),15000,'apple/sdk').finally(()=>script.remove())
 }
 if(!window.AppleID?.auth)throw loginError('apple/sdk')
 nextAttempt={state,rawNonce,nonce:hex(new Uint8Array(digest))}
}
async function credential(){
 // The popup must open synchronously on the tap, including on iPhone Safari.
 if(!nextAttempt)throw loginError('apple/sdk')
 const {state,rawNonce,nonce}=nextAttempt
 nextAttempt=null
 try{
  const apple=window.AppleID.auth
  apple.init({clientId:'com.geliu.cocoaempire.web',redirectURI,usePopup:true,state,nonce})
  const {authorization}=await timeout(apple.signIn(),300000,'apple/timeout')
  if(authorization?.state!==state||!authorization.id_token)throw loginError('apple/invalid-response')
  return provider.credential({idToken:authorization.id_token,rawNonce})
 }catch(e){
  if(e?.error==='popup_blocked_by_browser')throw loginError('auth/popup-blocked')
  if(['popup_closed_by_user','user_cancelled_authorize','access_denied'].includes(e?.error))throw loginError('auth/popup-closed-by-user')
  throw e
 }finally{
  await prepare()
 }
}
export async function ready(){
 await auth.authStateReady()
 const uid=auth.currentUser?.uid
 // Restoring an existing session and syncing does not require Apple to be online.
 if(uid)prepare().catch(()=>{})
 else await prepare()
 return uid
}
export async function login(isCurrent=()=>true){
 const proof=await credential()
 if(!isCurrent())throw loginError('auth/cancelled-popup-request')
 return (await signInWithCredential(auth,proof)).user.uid
}
export const logout=()=>signOut(auth)
export function watch(uid,changed){
 return onAuthStateChanged(auth,u=>{if(u?.uid!==uid)changed()})
}
export function check(uid){
 const user=auth.currentUser
 if(!user||user.uid!==uid||!user.providerData.some(p=>p.providerId==='apple.com'))throw Object.assign(Error('账户已更换'),{code:'account-changed'})
 return user
}
function failure(code){return Object.assign(Error(code),{ckErrorCode:code})}
async function request(uid,method,previous,body){
 const token=await check(uid).getIdToken()
 check(uid)
 const url=new URL('https://firestore.googleapis.com/v1/projects/'+config.projectId+'/databases/(default)/documents/islands/'+encodeURIComponent(uid))
 if(method!=='GET'){
  if(previous)url.searchParams.set('currentDocument.updateTime',previous.recordChangeTag)
  else url.searchParams.set('currentDocument.exists','false')
 }
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),18000)
 try{
  const r=await fetch(url,{method,body:body&&JSON.stringify(body),credentials:'omit',redirect:'error',cache:'no-store',
   headers:{'Content-Type':'application/json','Authorization':'Bearer '+token},signal:controller.signal})
  check(uid)
  const doc=await r.json()
  if(method==='GET'&&r.status===404&&doc.error?.status==='NOT_FOUND')return null
  if(r.status===401)throw failure('AUTHENTICATION_REQUIRED')
  if([409,412].includes(r.status)||['FAILED_PRECONDITION','ALREADY_EXISTS','ABORTED'].includes(doc.error?.status))throw failure('CONFLICT')
  if(!r.ok)throw failure('UNAVAILABLE')
  if(method==='DELETE')return
  const text=doc.fields?.payload?.stringValue,revision=doc.fields?.revision?.stringValue
  if(!doc.updateTime||!revision||!text||!doc.name.endsWith('/islands/'+uid))throw Error('存档异常')
  return {recordName:uid,recordChangeTag:doc.updateTime,fields:{payload:{value:text},revision:{value:revision}}}
 }finally{clearTimeout(timer)}
}
export const load=uid=>request(uid,'GET')
export const save=(uid,row,text,revision)=>request(uid,'PATCH',row,{fields:{
 payload:{stringValue:text},revision:{stringValue:revision},parent:{stringValue:row?.fields.revision.value||''}
}})
export async function erase(uid){
 const user=check(uid)
 await reauthenticateWithCredential(user,await credential())
 const prior=await load(uid)
 if(prior)await request(uid,'DELETE',prior)
 await deleteUser(check(uid))
}
