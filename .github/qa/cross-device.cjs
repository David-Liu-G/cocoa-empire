// Only the Apple confirmation is simulated. Exercise browser persistence, the Firebase
// SDK, the game's REST adapter and Auth + Firestore emulators with the project's rules.
const assert=require('node:assert/strict')
const fs=require('node:fs')
const {chromium}=require('playwright')
const project='demo-cocoa-empire'
const site='https://david-liu-g.github.io/cocoa-empire/'
const auth='127.0.0.1:9099',db='127.0.0.1:8851'
assert.equal(process.env.FIREBASE_AUTH_EMULATOR_HOST,auth)
assert.equal(process.env.FIRESTORE_EMULATOR_HOST,db)
assert.equal(process.env.GCLOUD_PROJECT,project)
const sdk=require('path').dirname(require.resolve('firebase/package.json'))
const version=require('firebase/package.json').version
const adapter=fs.readFileSync('../../account.js','utf8')
 .replace(/const config=.*/, `const config={apiKey:'demo-key',projectId:'${project}',appId:'demo-app',authDomain:'localhost'}`)
 .replace('const provider=',`import {connectAuthEmulator} from 'https://www.gstatic.com/firebasejs/${version}/firebase-auth.js'
connectAuthEmulator(auth,'http://${auth}',{disableWarnings:true})
const provider=`)
assert(!adapter.includes('cocoa-empire-geliu')&&adapter.includes('connectAuthEmulator(auth'))
const html=fs.readFileSync('../../index.html','utf8').replace('renderer.setAnimationLoop(render)',`
 window.device={harvest(){if(!harvest(1))throw Error('harvest');save();return S.wood},account:webIsland.account,
 wood:()=>S.wood,more(){if(!harvest(2))throw Error('second harvest');save();return S.wood},extra(){harvest(3)}}`)
assert(html.includes('window.device='))
const appleFixture=`window.AppleID={auth:{
 init(options){this.options=options},
 async signIn(){
  const {nonce,state,clientId}=this.options
  const claims={iss:'https://appleid.apple.com',aud:clientId,sub:'cocoa-qa',nonce}
  return {authorization:{state,id_token:JSON.stringify(claims)}}
 }
}}`
const errors=[],writes=[]
async function signIn(browser){
 const page=await browser.newPage({viewport:{width:393,height:852},serviceWorkers:'block'})
 page.setDefaultTimeout(35000)
 page.on('pageerror',e=>errors.push(e.name))
 page.on('dialog',dialog=>dialog.accept())
 // Deny by default. No browser requests go to real Apple, Firebase or GitHub.
 await page.route('**/*',async route=>{
  const req=route.request(),u=new URL(req.url())
  if(req.url()===site)return route.fulfill({contentType:'text/html',body:html})
  if(req.url().startsWith(site+'account.js'))return route.fulfill({contentType:'text/javascript',body:adapter})
  if(u.hostname==='appleid.cdn-apple.com'&&u.pathname.endsWith('/appleid.auth.js'))
   return route.fulfill({contentType:'text/javascript',body:appleFixture})
  if(u.hostname==='www.gstatic.com'&&['firebase-auth.js','firebase-app.js'].some(f=>u.pathname==='/firebasejs/'+version+'/'+f))
   return route.fulfill({path:sdk+'/'+u.pathname.split('/').pop(),headers:{'Access-Control-Allow-Origin':'*'}})
  if(u.origin==='http://'+auth||u.origin==='https://firestore.googleapis.com'){
   const firestore=u.hostname==='firestore.googleapis.com'
   if(firestore)assert(u.pathname.startsWith('/v1/projects/'+project+'/databases/(default)/documents/islands/'))
   const target='http://'+(firestore?db:auth)+u.pathname+u.search
   let response=await route.fetch({headers:req.headers(),url:target,maxRedirects:0})
   // Emulator 1.22.0 evaluates PATCH with updateTime as a create. If and only if
   // that exact bug is seen, apply the identical conditional write via :commit.
   // Never drop the timestamp, owner token, parent revision or security rules.
   if(firestore&&req.method()==='PATCH'&&response.status()===403&&
      u.searchParams.has('currentDocument.updateTime')&&/false for 'create'/.test(await response.text())){
    const currentDocument={updateTime:u.searchParams.get('currentDocument.updateTime')}
    assert(currentDocument.updateTime)
    const update={name:u.pathname.slice('/v1/'.length),fields:req.postDataJSON().fields}
    const endpoint=target.split('/islands/')[0]+':commit'
    const result=await route.fetch({url:endpoint,method:'POST',headers:req.headers(),maxRedirects:0,
     postData:JSON.stringify({writes:[{update,currentDocument}]})})
    assert.equal(result.status(),200,'emulated conditional commit was rejected')
    response=await route.fetch({url:target.split('?')[0],method:'GET',headers:req.headers(),postData:'',maxRedirects:0})
    assert.deepEqual((await response.json()).fields,update.fields)
    console.log('Emulator 1.22 compatibility path: PATCH updateTime evaluated as create, verified equivalent conditional commit and readback')
   }
   if(firestore&&req.method()==='PATCH'&&response.ok())writes.push(JSON.parse(req.postDataJSON().fields.payload.stringValue).wood)
   if(!response.ok()&&response.status()!==404)console.log('Emulator response',req.method(),response.status())
   return route.fulfill({response,headers:{'Access-Control-Allow-Origin':'*','Content-Type':'application/json'}})
  }
  return route.abort()
 })
 await page.goto(site)
 await page.locator('#appleLogin').click()
 await playing(page)
 return page
}
async function playing(p){
 await p.waitForFunction(()=>!!window.device||!document.querySelector('#tryCloud').hidden)
 if(!await p.evaluate(()=>!!window.device))throw Error(await p.locator('#voyageStatus').innerText())
}
async function sync(p){
 await p.evaluate(()=>device.account())
 await p.locator('#tryCloud').click()
 await p.locator('#voyageStatus').filter({hasText:/已同步|暂未同步|已过期|不同/}).waitFor()
 assert.match(await p.locator('#voyageStatus').innerText(),/已同步/)
 await p.locator('#board').click()
}
;(async()=>{
 const browser=await chromium.launch({args:['--enable-unsafe-swiftshader']})
 try{
  const a=await signIn(browser)
  await a.waitForFunction(()=>Object.keys(localStorage).some(k=>k.startsWith('cocoa.bahia.firebase.')&&k.endsWith('.base')))
  assert.deepEqual(writes,[0])
  const first=await a.evaluate(()=>device.harvest())
  assert(first>0)
  await sync(a)
  assert.equal(writes.at(-1),first)
  const b=await signIn(browser)
  assert.equal(await b.evaluate(()=>device.wood()),first)
  const second=await b.evaluate(()=>device.more())
  assert(second>first)
  await sync(b)
  assert.equal(writes.at(-1),second)
  const count=writes.length
  // A's dashboard is stale. Its own change must not silently overwrite B.
  await a.evaluate(()=>{device.more();device.extra()})
  await a.reload()
  await a.locator('#fromCloud').waitFor()
  assert.equal(writes.length,count)
  await a.locator('#fromCloud').click()
  await playing(a)
  assert.equal(await a.evaluate(()=>device.wood()),second)
  assert.deepEqual(errors,[])
  console.log('PASS Firebase Auth emulator, new island, two browser sessions, game saves, conflict protection and recovery')
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
