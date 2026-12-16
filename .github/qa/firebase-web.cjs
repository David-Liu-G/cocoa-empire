// Run against the actual web adapter and isolated Apple/Firebase fixtures. No network calls.
const {chromium,webkit}=require('playwright'), assert=require('node:assert/strict')
const fs=require('node:fs'), dir=require('node:path').resolve(__dirname,'../..')
const game='https://david-liu-g.github.io/cocoa-empire/'
// Stub only the renderer. The account controller, persistence, version checks and REST adapter are real.
const en=process.argv.includes('--en')
const gameHtml=fs.readFileSync(dir+(en?'/en.html':'/index.html'),'utf8').replace(/function launchIsland\(\)\{[\s\S]*?\/\* WEB-ONLY \*\/\}\n\/\/ The native project/, `function launchIsland(){
 const key=webIsland.key||'cocoa.bahia.island'
 const v=JSON.parse(localStorage.getItem(key))||{v:2,level:[-1,-1,-1],time:1,sold:0,income:0,wood:0,chapter:0,choc:[],cargo:[],forest:[],logs:[],plots:[],estates:[],fleet:[]}
 v.stamp=Date.now();webIsland.store(key,v,()=>{})
 window.testReset=()=>webIsland.restart(key,JSON.stringify({...v,time:0,wood:0,resetID:crypto.randomUUID()}),'Firebase')
 const btn=document.createElement('button')
 btn.id='testOpen';btn.textContent='Account';btn.onclick=webIsland.account;btn.style='position:fixed;top:2px;z-index:1000'
 document.body.appendChild(btn)
}
// The native project`)
assert(gameHtml.includes('testOpen'))
const appleStub=`
window.attempts=[]
window.AppleID={auth:{
 init(config){window.attempts.push(config)},
 async signIn(){
  const c=window.attempts.at(-1)
  if(!c.usePopup||c.scope||c.clientId!=='com.geliu.cocoaempire.web'||c.redirectURI!=='${game}')throw Error('bad config')
  if(window.scenario==='cancel')throw {error:'popup_closed_by_user'}
  if(window.scenario==='block')throw {error:'popup_blocked_by_browser'}
  if(window.scenario==='incomplete')return {authorization:{state:c.state}}
  return {authorization:{id_token:'test-apple-proof',state:window.scenario==='stale'?window.attempts[0].state:c.state}}
 }
}}
`
const firebaseStub=`
const user={uid:"test-user",providerData:[{providerId:"apple.com"}],getIdToken:async()=>"test-only"}
export const indexedDBLocalPersistence={},browserLocalPersistence={},inMemoryPersistence={}
export const initializeAuth=()=>({currentUser:localStorage.logged?user:null,authStateReady:async()=>{}})
export class OAuthProvider{constructor(id){if(id!=='apple.com')throw Error('wrong provider')} credential(c){return c}}
export const signInWithCredential=async (a,c)=>{
 window.signIns=(window.signIns||0)+1
 const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(c.rawNonce))
 const hex=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('')
 if(c.idToken!=='test-apple-proof'||hex!==window.attempts.at(-1).nonce)throw Error('invalid proof')
 if(window.scenario==='rejected')throw Object.assign(Error('rejected'),{code:'auth/invalid-credential'})
 localStorage.logged='1';a.currentUser=user;return {user}
}
export function onAuthStateChanged(a,fn){fn(a.currentUser);return ()=>{}}
export async function signOut(a){a.currentUser=null;localStorage.removeItem('logged')}
export async function deleteUser(){localStorage.removeItem('logged')}
export async function reauthenticateWithCredential(){return {user}}
`
;(async()=>{
 const engine=process.argv.includes('--webkit')?webkit:chromium
 const browser=await engine.launch(engine===webkit?{executablePath:process.env.WEBKIT_PATH||undefined}:{executablePath:process.env.CHROMIUM_PATH||undefined,args:['--enable-unsafe-swiftshader']})
 try{
 const p=await browser.newPage({viewport:{width:393,height:852},serviceWorkers:'block'})
 // Reproduce unavailable session storage without disabling local island storage.
 await p.addInitScript(()=>Object.defineProperty(window,'sessionStorage',{
  get(){throw new DOMException('partitioned','SecurityError')}
 }))
 const errors=[], writes=[]
 let cloud=null,version=0,failReset=false
 p.setDefaultTimeout(26000)
 p.on('pageerror',e=>errors.push(e.message))
 await p.route('**/*',async route=>{
  const req=route.request(), url=new URL(req.url())
  if(req.url()===game)return route.fulfill({contentType:'text/html',body:gameHtml})
  if(req.url().startsWith(game+'account.js'))return route.fulfill({path:dir+'/account.js'})
  if(url.hostname==='appleid.cdn-apple.com'&&url.pathname.endsWith('/appleid.auth.js'))return route.fulfill({contentType:'text/javascript',body:appleStub})
  if(url.hostname==='www.gstatic.com')return route.fulfill({contentType:'text/javascript',body:url.pathname.endsWith('/firebase-app.js')?'export const initializeApp=c=>c':firebaseStub,headers:{'Access-Control-Allow-Origin':'*'}})
  if(url.hostname!=='firestore.googleapis.com')return route.abort()
  const reply=(status,json)=>route.fulfill({status,json,headers:{'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'Authorization, Content-Type','Access-Control-Allow-Methods':'GET, PATCH, DELETE, OPTIONS'}})
  if(req.method()==='OPTIONS')return reply(200,{})
  assert.equal(req.headers().authorization,'Bearer test-only')
  assert.equal(url.pathname,'/v1/projects/cocoa-empire-geliu/databases/(default)/documents/islands/test-user')
  if(req.method()==='GET')return cloud?reply(200,cloud):reply(404,{error:{status:'NOT_FOUND'}})
  if(cloud)assert.equal(url.searchParams.get('currentDocument.updateTime'),cloud.updateTime)
  else assert.equal(url.searchParams.get('currentDocument.exists'),'false')
  if(req.method()==='DELETE'){cloud=null;return reply(200,{})}
  assert.equal(req.method(),'PATCH')
  if(failReset)return reply(503,{error:{status:'UNAVAILABLE'}})
  const doc=req.postDataJSON()
  assert.equal(doc.fields.parent.stringValue,cloud?.fields.revision.stringValue||'')
  cloud={...doc,name:url.pathname,updateTime:'v'+(++version)}
  writes.push(cloud)
  return reply(200,cloud)
 })
 const play=()=>p.locator('#testOpen').waitFor()
 const saved=()=>p.evaluate(()=>JSON.parse(localStorage[Object.keys(localStorage).find(k=>/^cocoa\.bahia\.firebase\.[a-f0-9]{64}$/.test(k))]))
 await p.goto(game)
 await p.locator('#localOnly').click()
 await play()
 await p.evaluate(()=>{const k='cocoa.bahia.island';const island=JSON.parse(localStorage[k]);island.wood=27;localStorage.fixture=JSON.stringify(island)})
 await p.reload()
 await p.evaluate(()=>localStorage['cocoa.bahia.island']=localStorage.fixture)
 await p.reload()
 let questions=[]
 p.on('dialog',async d=>{questions.push(d.message());await d.accept()})
 for(const [scenario,msg] of [['block','请允许'],['cancel','已取消'],['stale','不匹配'],['incomplete','不匹配']]){
  await p.evaluate(s=>window.scenario=s,scenario)
  await p.locator('#appleLogin').click()
  await p.locator('#voyageStatus').filter({hasText:en?{block:"Allow this site",cancel:"Sign-in canceled",stale:"Authorization mismatch",incomplete:"Authorization mismatch"}[scenario]:msg}).waitFor()
  assert.equal(await p.evaluate(()=>window.signIns||0),0)
  assert.equal(writes.length,0)
 }
 // Even with matching state and nonce, the Firebase exchange can fail after Apple returns.
 await p.evaluate(()=>window.scenario='rejected')
 await p.locator('#appleLogin').click()
 await p.locator('#voyageStatus').filter({hasText:'auth/invalid-credential'}).waitFor()
 assert.equal(await p.evaluate(()=>window.signIns),1)
 assert.equal(writes.length,0)
 assert.equal(await p.evaluate(()=>!localStorage.logged&&localStorage['cocoa.bahia.island']===localStorage.fixture),true)
 assert(await p.locator('#appleLogin').isEnabled())
 console.log('PASS',engine.name(),'missing Apple proof and rejected Firebase exchange preserve the guest save and allow retry')
 await p.evaluate(()=>window.scenario='ok')
 await p.locator('#appleLogin').click()
 await play()
 assert.deepEqual(await p.evaluate(()=>['nonce','state'].map(k=>new Set(window.attempts.map(a=>a[k])).size)),[6,6])
 assert.equal(writes.length,1)
 assert.equal((await saved()).wood,27)
 assert.match(questions[0],/Firebase/)
 const remote=JSON.parse(cloud.fields.payload.stringValue)
 remote.wood=88
 cloud.fields.payload.stringValue=JSON.stringify(remote)
 cloud.fields.revision.stringValue=crypto.randomUUID()
 cloud.updateTime='changed'
 await p.reload()
 await p.locator('#fromCloud').waitFor()
 assert.equal(writes.length,1)
 await p.locator('#fromCloud').click()
 await play()
 assert.equal((await saved()).wood,88)
 await p.locator('#testOpen').click()
 await p.locator('#tryCloud').click()
 await p.waitForFunction(()=>/已同步|Synced to/.test(document.getElementById('voyageStatus').innerText))
 assert(writes.length>=2)
 const oldCount=writes.length, prior=cloud.fields.revision.stringValue
 cloud.fields.revision.stringValue=crypto.randomUUID()
 assert(await p.evaluate(()=>window.testReset().then(()=>false,()=>true)))
 assert.equal(writes.length,oldCount)
 assert.equal((await saved()).wood,88)
 cloud.fields.revision.stringValue=prior
 failReset=true
 assert(await p.evaluate(()=>window.testReset().then(()=>false,()=>true)))
 assert.equal((await saved()).wood,88)
 failReset=false
 await Promise.all([p.waitForEvent('framenavigated'),p.evaluate(()=>{void window.testReset()})])
 await play()
 assert.equal((await saved()).wood,0)
 assert.equal(JSON.parse(cloud.fields.payload.stringValue).wood,0)
 assert.equal(await p.evaluate(()=>localStorage.logged),'1')
 assert.equal(await p.evaluate(()=>Object.keys(localStorage).some(k=>k.endsWith('.previous'))),false)
 console.log('PASS cloud restart, changed revision and write failure, same Apple identity')
 await p.locator('#testOpen').click()
 await p.locator('#exitApple').click()
 await p.locator('#appleLogin').waitFor()
 assert.equal(await p.evaluate(()=>localStorage['cocoa.bahia.island']===localStorage.fixture),true)
 assert.deepEqual(errors,[])
 console.log('PASS',engine.name(),'no sessionStorage, blocked, cancel, stale response, fresh proof, Apple import, auth restore, conflict, conditional sync, sign out, guest intact')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)})
