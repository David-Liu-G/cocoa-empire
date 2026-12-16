// Same origin, separate HTML pages, one real localStorage. Never access an account.
const {chromium}=require('playwright')
const fs=require('node:fs'),assert=require('node:assert/strict')
const origin='https://island.test/'
;(async()=>{
 let first=true
 const b=await chromium.launch({args:['--enable-unsafe-swiftshader']})
 try{
  const p=await b.newPage({viewport:{width:320,height:568},deviceScaleFactor:2,isMobile:true,hasTouch:true,serviceWorkers:'block'})
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  await p.route('**/*',r=>{
   const file=new Map([[origin,'index.html'],[origin+'en.html','en.html']]).get(r.request().url().split('?')[0])
   if(!file)return r.abort()
   const html=fs.readFileSync(__dirname+'/../../'+file,'utf8').replace('renderer.setAnimationLoop(render)',`
    window.checkpoint=()=>{
      if(!built(0)&&window.firstIsland){harvest(1);harvest(2);buy('up',0);harvest(3);save()}
      hud()
      return [S.wood,S.level[0],S.sold]
    }
    window.checkGPU=()=>{
      let original=renderer.getPixelRatio()
      for(let i=0;i<110;i++)trackFrames(0.065)
      return [original,renderer.getPixelRatio(),S.wood,S.time]
    }`)
   return r.fulfill({body:html,contentType:'text/html'})
  })
  const shot=async name=>process.env.SHOTS&&p.screenshot({path:process.env.SHOTS+'/'+name+'.png'})
  await p.goto(origin)
  for(const lang of ['zh-CN','en-US','zh-CN']){
   if(await p.locator('html').getAttribute('lang')!==lang){
    await p.locator('#localeChoice').tap()
    await p.locator('html[lang="'+lang+'"]').waitFor({state:'attached'})
   }
   if(lang==='en-US')await shot('english-welcome')
   await p.locator('#board').tap()
   await p.waitForFunction(()=>typeof window.checkpoint==='function')
   const before=await p.evaluate(()=>JSON.parse(localStorage['cocoa.bahia.island']||'null'))
   if(!first){assert.equal(before?.wood,4);assert.equal(before.level[0],0)}
   await p.evaluate(flag=>window.firstIsland=flag,first);first=false
   assert.deepEqual(await p.evaluate(()=>checkpoint()),[4,0,0])
   if(lang==='en-US'){
    for(const width of [320,375,393,430]){
     await p.setViewportSize({width,height:width<350?568:844})
     const bad=await p.evaluate(()=>Array.from(document.querySelectorAll('#stock button')).filter(b=>{
       const label=b.querySelector('small').getBoundingClientRect()
       const icon=b.nextElementSibling?.querySelector('svg').getBoundingClientRect()
       return label.right>(icon?.left??document.querySelector('#stock').getBoundingClientRect().right)+1
     }).map(b=>b.textContent))
     assert.deepEqual(bad,[],'overlapping header at '+width+' '+bad)
    }
    const t=await p.evaluate(()=>JSON.parse(localStorage['cocoa.bahia.island']).time)
    const [from,to,wood,time]=await p.evaluate(()=>checkGPU())
    assert(from>to&&to>=1)
    assert.equal(wood,4);assert.equal(time,t)
    console.log('PASS slow-frame response',from,to,'simulation and inventory unchanged')
   }
   await p.goto(origin)
   await p.locator('#board').filter({hasText:lang==='en-US'?'Continue':'继续'}).waitFor()
  }
  await p.locator('#board').tap()
  await p.waitForFunction(()=>typeof window.checkpoint==='function')
  await p.setViewportSize({width:320,height:568})
  await p.locator('#mute').tap()
  await p.locator('#music').fill('24')
  await p.locator('#surf').fill('61')
  await shot('settings-zh')
  await p.locator('#langEn').tap()
  await p.waitForURL('**/en.html?play=local')
  await p.waitForFunction(()=>typeof window.checkpoint==='function')
  assert.deepEqual(await p.evaluate(()=>checkpoint()),[4,0,0])
  await p.locator('#mute').tap()
  assert.equal(await p.inputValue('#music'),'24')
  assert.equal(await p.inputValue('#surf'),'61')
  await shot('settings-en')
  await p.locator('#resetIsland').tap()
  assert.match(await p.innerText('#resetScope'),/local/)
  await shot('reset-en')
  await p.locator('#cancelReset').tap()
  assert.deepEqual(await p.evaluate(()=>checkpoint()),[4,0,0])
  await p.locator('#resetIsland').tap()
  await Promise.all([p.waitForEvent('framenavigated'),p.locator('#confirmReset').tap()])
  await p.waitForFunction(()=>typeof window.checkpoint==='function')
  assert.deepEqual(await p.evaluate(()=>checkpoint()),[0,-1,0])
  assert.equal(await p.inputValue('#music'),'24')
  assert.equal(await p.inputValue('#surf'),'61')
  assert.equal(await p.evaluate(()=>document.documentElement.lang),'en-US')
  console.log('PASS guest reset, cancellation, language and volume retained')
  assert.deepEqual(errors,[])
  console.log('PASS language choice, saved farm and inventory, narrow HUD')
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
