// Probe the deployed game with a new, anonymous browser. Never fill or submit Apple's form.
const {chromium,webkit}=require('playwright')
const assert=require('node:assert/strict')
const game='https://david-liu-g.github.io/cocoa-empire/'
const engine=process.argv.includes('--webkit')?webkit:chromium
async function probe(){
 const browser=await engine.launch(engine===webkit?{executablePath:process.env.WEBKIT_PATH}:{})
 try{
  const ctx=await browser.newContext({viewport:{width:393,height:852},hasTouch:true,isMobile:true})
  const p=await ctx.newPage()
  p.setDefaultTimeout(25000)
  const errors=[]
  p.on('pageerror',e=>errors.push(e.name))
  // Refuse production account / save traffic even if the welcome screen regresses.
  let blocked=0
  await ctx.route('**/*',route=>{
   const u=new URL(route.request().url())
   if(['firestore.googleapis.com','identitytoolkit.googleapis.com','securetoken.googleapis.com','api.apple-cloudkit.com'].includes(u.hostname)){
    blocked++;return route.abort()
   }
   return route.continue()
  })
  const response=await p.goto(game,{waitUntil:'domcontentloaded'})
  assert(response.ok()&&p.url()===game,'Game unavailable or redirected')
  if(await p.locator('meta[name="cocoa-web"][content="paused"]').count()){
   // While Pages serves /docs, test the public notice instead of starting Apple login.
   for(const name of ['', 'en.html']){
    if(name) assert((await p.goto(game+name)).ok())
    assert.equal(await p.locator('meta[name="cocoa-web"][content="paused"]').count(),1)
    assert.equal(await p.locator('script, canvas, #localOnly, #appleLogin').count(),0)
    assert.equal(await p.locator('a.store').getAttribute('href'),'https://apps.apple.com/us/app/cocoa-empire/id6847019725')
    for(const kind of ['support','privacy']){
     const href=await p.locator('a[href*="'+kind+'"]').getAttribute('href')
     const target=new URL(href,game)
     assert.equal(target.href.split('#')[0],game+kind+(name?'-en':'')+'.html')
     assert((await ctx.request.get(target.href)).ok())
    }
   }
   assert.equal(blocked,0)
   assert.deepEqual(errors,[])
   console.log('PASS',engine.name(),'web paused, both store links, support and privacy. Apple login intentionally unavailable.')
   return
  }
  await p.locator('#localOnly').waitFor()
  const apple=p.locator('#appleLogin:enabled')
  await apple.waitFor()
  assert(await p.evaluate(()=>typeof window.AppleID?.auth?.signIn==='function'),'Apple JS unavailable')
  console.log('PASS',engine.name(),'live game, Firebase JS initialization and Apple SDK')
  const [popup]=await Promise.all([p.waitForEvent('popup'),apple.click()])
  await popup.waitForURL(u=>u.origin==='https://appleid.apple.com'&&u.pathname==='/auth/authorize',{waitUntil:'commit',timeout:25000})
  const params=new URL(popup.url()).searchParams
  assert.equal(params.get('client_id'),'com.geliu.cocoaempire.web')
  assert.equal(params.get('redirect_uri'),game)
  for(const k of ['state','nonce'])assert(/^[0-9a-f]{64}$/.test(params.get(k)||''),'missing '+k)
  console.log('PASS Apple authorization request, client ID, callback, state and nonce')
  await popup.waitForLoadState('domcontentloaded')
  // The Apple ID field can be in an Apple-hosted iframe.
  const deadline=Date.now()+25000
  let ready=false
  do{
   for(const frame of popup.frames()){
    if(!/^https:\/\/(appleid|idmsa|account)\.apple\.com\//.test(frame.url()))continue
    const state=await frame.evaluate(()=>({
     error:/invalid_client|invalid_request|authentication error|unable to process request|验证错误/i.test(document.body?.innerText||''),
     form:[...document.querySelectorAll('input:not([type=hidden]):not([type=checkbox])')].some(e=>e.getBoundingClientRect().width>0)
    })).catch(()=>null)
    if(state?.error)throw Error('Apple returned an authorization error')
    if(state?.form)ready=true
   }
   if(!ready)await new Promise(resolve=>setTimeout(resolve,500))
  }while(!ready&&!popup.isClosed()&&Date.now()<deadline)
  assert(ready,'Apple sign-in form not detected. Check Apple availability or runner restrictions.')
  assert.equal(blocked,0,'Unexpected request to production account or cloud data')
  assert.deepEqual(errors,[])
  console.log('PASS',engine.name(),'live Apple form displayed. Stopped before entering credentials.')
 }finally{await browser.close()}
}
// Never print the popup URL, state or nonce in public logs.
probe().catch(e=>{console.error(e.name,String(e.message).split('\n')[0].replace(/https?:\S+/g,'[URL]'));process.exitCode=1})
