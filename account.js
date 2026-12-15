// Public Firebase client configuration. Firestore rules require the signed-in owner's UID.
import {initializeApp} from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-app.js'
import {getAuth, OAuthProvider, signInWithPopup, signOut, onAuthStateChanged, deleteUser, reauthenticateWithPopup}
 from 'https://www.gstatic.com/firebasejs/13.5.1/firebase-auth.js'
const config={"projectId": "cocoa-empire-geliu", "appId": "1:573312480049:web:b28d05d191226152fbb610", "authDomain": "cocoa-empire-geliu.firebaseapp.com", "apiKey": "AIzaSyCQBtZxcK1syNfvxCUFCS0W5IwuZMSMYC4", "messagingSenderId": "573312480049"}
const auth=getAuth(initializeApp(config))
const provider=new OAuthProvider('apple.com')
provider.setCustomParameters({locale:'zh_CN'})
export const ready=async()=>{await auth.authStateReady();return auth.currentUser?.uid}
export const login=async()=>(await signInWithPopup(auth,provider)).user.uid
export const logout=()=>signOut(auth)
export function watch(uid,changed){
 return onAuthStateChanged(auth,u=>{if(u?.uid!==uid)changed()})
}
export function check(uid){
 const user=auth.currentUser
 if(!user||user.uid!==uid||!user.providerData.some(p=>p.providerId==='apple.com'))throw Error('账户已更换')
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
 await reauthenticateWithPopup(user,provider)
 const prior=await load(uid)
 if(prior)await request(uid,'DELETE',prior)
 await deleteUser(check(uid))
}
