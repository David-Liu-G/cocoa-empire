// Run with Node and Playwright Chromium. All requests are intercepted and no real account is used.
const {chromium}=require('playwright')
const assert=require('node:assert/strict')
;(async()=>{
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH || undefined,args:['--enable-unsafe-swiftshader']})
const fs=require('node:fs')
try{
const url='https://david-liu-g.github.io/cocoa-empire/',file=fs.readFileSync(require('node:path').resolve(__dirname,'../../index.html'),'utf8').replace('renderer.setAnimationLoop(render)','/* no continuous GPU work in account tests */')
const err=[]
async function page(fake=false,w=393,h=852){
 const p=await browser.newPage({viewport:{width:w,height:h},isMobile:true,hasTouch:true,serviceWorkers:'block'})
 p.setDefaultTimeout(80000)
 p.on('pageerror',e=>{console.log(e.message);err.push(e.message)})
 await p.route('**/*',route=>route.request().url()===url?route.fulfill({contentType:'text/html',body:fake?file.replace('const useFirebase=enabled','const useFirebase=false'):file.replace(/const clientToken='[^']*'/,"const clientToken=''")}):route.request().url().endsWith('cloudkit.js')?route.fulfill({contentType:'application/javascript',body:'window.CloudKit=window.mockKit'}):route.abort())
 return p
}
const p=await page()
await p.goto(url)
await p.locator('#board').waitFor()
assert.equal(await p.evaluate(()=>localStorage.length),0)
assert.equal(await p.locator('#stage').getAttribute('data-engine'),null)
await p.locator('#board').tap()
await p.locator('nav button').first().waitFor()
const fresh=await p.evaluate(()=>JSON.parse(localStorage.getItem('cocoa.bahia.island')))
assert.deepEqual(fresh.level,[-1,-1,-1])
console.log('PASS fresh entry, no pre-game save')
await p.locator('nav [data-open="4"]').click()
await p.locator('[data-action="webAccount"]').click()
await p.locator('#board').click()
await p.locator('#harbour').waitFor({state:'hidden'})
await p.close()
const active={...fresh,time:789,wood:17,sold:76,level:[0,0,0],logistics:1}
// Exercise the same-tab round trip without sending a request to Apple.
const login=await page(true)
const callback=fs.readFileSync(require('node:path').resolve(__dirname,'../../icloud.html'),'utf8')
await login.route(url+'?login=*',r=>r.fulfill({contentType:'text/html',body:file.replace('const useFirebase=enabled','const useFirebase=false')}))
await login.route(url+'icloud.html*',r=>r.fulfill({contentType:'text/html',body:callback}))
await login.route('https://api.apple-cloudkit.com/**',r=>r.fulfill({status:421,headers:{'access-control-allow-origin':'*'},json:{serverErrorCode:'AUTHENTICATION_REQUIRED',redirectURL:'https://idmsa.apple.com/test'}}))
let denied=true
await login.route('https://idmsa.apple.com/test',r=>r.fulfill({contentType:'text/html',body:'<script>location.replace("'+url+'icloud.html?'+(denied?'error=denied':'ckWebAuthToken=test%2Bticket')+'")</script>'}))
await login.addInitScript(state=>{
 let token
 window.mockKit={
  configure(config){token=config.containers[0].apiTokenAuth.ckWebAuthToken},
  getDefaultContainer:()=>({
   setUpAuth:async()=>token==='test+ticket'?{userRecordName:'mock-owner'}:null,
   whenUserSignsIn:async()=>{if(location.search===''&&!sessionStorage.popupFailed){sessionStorage.popupFailed='1';throw Error('popup')}return new Promise(()=>{})},
   whenUserSignsOut:()=>new Promise(()=>{}),
   fetchCurrentUserIdentity:async()=>({userRecordName:'mock-owner'}),
   privateCloudDatabase:{performQuery:async()=>({records:[{recordName:'saved',recordChangeTag:'tag',fields:{revision:{value:'1'},payload:{value:JSON.stringify(state)}}}]})}
  })
 }
},active)
await login.goto(url)
await login.getByText(/弹窗未完成授权/).waitFor()
await login.locator('#directLogin').click()
await login.getByText(/没有返回有效授权/).waitFor()
assert.equal(await login.evaluate(()=>localStorage.length),0)
await login.goto(url+'icloud.html?ckWebAuthToken=test%2Bticket',{waitUntil:'commit'})
await login.getByText(/本次登录已过期/).waitFor()
denied=false
await login.locator('#directLogin').click()
await login.locator('nav button').first().waitFor()
// Keep the old provider selected across reloads while removing all ticket parameters.
assert.equal(login.url(),url+'?storage=icloud')
assert.equal(await login.evaluate(()=>Object.keys(sessionStorage).some(k=>k.startsWith('cocoa.bahia.auth.'))),false)
assert.equal(await login.evaluate(()=>JSON.parse(localStorage[Object.keys(localStorage).find(k=>/^cocoa\.bahia\.icloud\.[a-f0-9]{64}$/.test(k))]).wood),17)
await login.close()
console.log('PASS popup failure, denied return, unrequested ticket, same-tab restore')
const q=await page(false,320,568)
await q.addInitScript(state=>localStorage.setItem('cocoa.bahia.island',JSON.stringify(state)),active)
await q.goto(url)
assert.match(await q.locator('#voyageStatus').innerText(),/76 箱/)
await q.locator('#board').tap()
await q.locator('nav button').first().waitFor()
assert.equal(await q.evaluate(()=>JSON.parse(localStorage['cocoa.bahia.island']).sold),76)
await q.close()
console.log('PASS old local progress, return to game')
for(const [w,h] of [[844,390],[1440,900]]){
 const r=await page(false,w,h)
 await r.goto(url)
 assert(await r.evaluate(()=>document.querySelector('#board').getBoundingClientRect().bottom<=innerHeight))
 await r.close()
}
console.log('PASS landscape and desktop')
for(const [name,local,remote,expected] of [['new',null,active,76],['empty',fresh,active,76],['local',active,null,76],['conflict',{...active,sold:45},active,76],['offline',null,null,-1],['multi',null,active,-1]]){
 const t=await page(true)
 await t.addInitScript(({local,remote,name})=>{
  if(local)localStorage.setItem('cocoa.bahia.island',JSON.stringify(local))
  window.uploads=[]
  const changed=localStorage.getItem('mockRemote')
  if(changed)remote=JSON.parse(changed).state
  const row={recordType:'IslandSave',recordName:'island-abc',recordChangeTag:'change1',fields:{revision:{value:'r1'},payload:{value:JSON.stringify(remote)}}}
  if(changed)row.fields.revision.value=JSON.parse(changed).rev
  window.mockKit={configure(){},getDefaultContainer:()=>({
   setUpAuth:async()=>({userRecordName:'fake-icloud-account'}),
   fetchCurrentUserIdentity:async()=>({userRecordName:'fake-icloud-account'}),
   whenUserSignsOut:()=>new Promise(()=>{}),
   privateCloudDatabase:{
    performQuery:async()=>{if(name==='offline')throw Error('offline');return {records:!remote?[]:name==='multi'?[row,row]:[row]}},
    fetchRecords:async()=>({records:[row]}),
    saveRecords:async r=>{
     uploads.push(r)
     if(name==='new'){
      if(r.recordChangeTag!=='change1')throw Error('missing conditional version')
      localStorage.setItem('mockRemote',JSON.stringify({state:JSON.parse(r.fields.payload.value),rev:r.fields.revision.value}))
     }
     return {records:[r]}
    }
   }
  })}
 },{local,remote,name})
 await t.goto(url)
 if(expected<0){
  await t.locator('#tryCloud').waitFor()
  assert.equal(await t.evaluate(()=>uploads.length),0)
  assert.equal(await t.locator('#stage').getAttribute('data-engine'),null)
 }else{
  if(name==='conflict'){
   t.on('dialog',async d=>d.accept())
   await t.locator('#fromCloud').waitFor()
   assert.equal(await t.evaluate(()=>uploads.length),0)
   await t.locator('#fromCloud').click()
  }
  await t.locator('nav button').first().waitFor()
  const found=await t.evaluate(()=>JSON.parse(localStorage[Object.keys(localStorage).find(k=>/^cocoa\.bahia\.icloud\.[a-f0-9]{64}$/.test(k))]))
  assert.equal(found.sold,expected)
  assert.equal(await t.evaluate(()=>uploads.length),name==='local'?1:0)
  if(name==='new'){
   await t.locator('#mute').tap()
   await t.locator('#resetIsland').tap()
   assert.match(await t.innerText('#resetScope'),/iCloud/)
   await Promise.all([t.waitForEvent('framenavigated'),t.locator('#confirmReset').tap()])
   await t.locator('nav button').first().waitFor()
   const fresh=await t.evaluate(()=>JSON.parse(localStorage.mockRemote).state)
   assert.equal(fresh.sold,0)
   assert.equal(fresh.wood,0)
   assert.deepEqual(fresh.level,[-1,-1,-1])
   assert(fresh.resetID)
   console.log('PASS settings to fresh island with a conditional iCloud write')
  }
 }
 console.log('PASS simulated iCloud',name);await t.close()
}
assert.deepEqual(err,[])
}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exit(1)})
