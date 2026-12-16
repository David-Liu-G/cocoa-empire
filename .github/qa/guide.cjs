// Playwright touch regression. Only the isolated page has a test clock. No external requests.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),fs=require('fs')
;(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH,args:['--enable-unsafe-swiftshader']})
 try{
 const p=await b.newPage({viewport:{width:+(process.env.W||393),height:+(process.env.H||852)},isMobile:true,hasTouch:true,serviceWorkers:'block'})
 p.setDefaultTimeout(45000)
 const src=fs.readFileSync(process.argv.slice(2).find(f=>f.endsWith('.html'))||require('path').resolve(__dirname,'../../index.html'),'utf8')
 const errors=[]
 p.on('pageerror',e=>{console.log(e.stack?.slice(0,360));errors.push(e.message)})
 const live=process.argv.includes('--real')
 const url='https://game.test/'
 let html=src.replace('renderer.setAnimationLoop(render)',`
 function frame(t=0){advance(t,1);hud();refreshBuildings();updateCamera(.08,0);cam.updateMatrixWorld();pinPositions();save()}
 window.testing={frame,get s(){return S},visit,closePanel,focus,openPanel,openBook}
 setTimeout(()=>frame(),0)
 `+(live?'renderer.setAnimationLoop(render)':''))
 await p.route('**/*',r=>r.request().url()===url?r.fulfill({contentType:'text/html',body:html}):r.abort())
 await p.goto(url)
 const tap=async sel=>p.locator(sel).first().tap()
 const act=(a,n)=>tap('#panel [data-action="'+a+'"]'+(n===undefined?'':'[data-n="'+n+'"]'))
 const tick=(n=0)=>p.evaluate(t=>testing.frame(t),n)
 const shot=async name=>process.env.SHOTS&&p.screenshot({path:process.env.SHOTS+'/'+name+'.png'})
 if(src.includes('function launchIsland()'))await tap('#board')
 await p.waitForFunction(()=>window.testing&&document.getElementById('stepHint').textContent)
 if(live){await p.waitForTimeout(2400);await shot('actual');assert.deepEqual(errors,[]);console.log('PASS 3D startup');return}
 await shot('start')
 await tap('#hideGuide')
 assert((await sSafe()).guideHidden)
 async function sSafe(){return p.evaluate(()=>testing.s)}
 if(!await p.locator('#openBook').isVisible()){await tap('nav [data-open="4"]');await act('book',0)}
 else await tap('#openBook')
 await act('guideToggle')
 await tick();assert(await p.locator('#coach').isVisible())
 if(!await p.locator('#openBook').isVisible()){await tap('nav [data-open="4"]');await act('book',0)}
 else await tap('#openBook')
 await shot('guide')
 await act('book',1);await shot('crops')
 await act('book',2);await shot('chocs')
 await act('inspect',10);await shot('recipe')
 await act('inspect',1);await shot('cane')
 await act('close')
 if(await p.locator("#home").isVisible())await tap("#home")
 await tick()
 const chop=async n=>{for(let i=0;i<n;i++){await tap('#pins .woodPin:not([hidden])');await tick()}}
 const s=()=>p.evaluate(()=>testing.s)
 const go=async()=>{await tap('#coach [data-action=guideNext]');await tick()}
 const home=async()=>{if(await p.locator('#roomBack').isVisible())await tap('#roomBack');else {await act('close');await tap('#home')};await tick()}
 const move=async name=>{await tap('[data-move="'+name+'"]');await tick()}
 await chop(2);await go();await shot('build');await act('up',0);await shot('garden');await home()
 await chop(3);await go();await act('up',2);await home()
 await tick(24);await shot('farm')
 await move('pickBeans');await move('toPier')
 await tick(24);await move('pickBeans');await move('toPier');await tick(50)
 await chop(3);await go();await act('up',1);await home()
 await move('pickBeans');await move('toMill');await tick(12);await move('pickBoxes');await move('toPier')
 assert.equal((await s()).quay[0],3)
 assert.equal(+(await p.locator('#s2').textContent()),3)
 await tick(10)
 assert.equal((await s()).cargo[0],3)
 assert.equal(+(await p.locator('#s2').textContent()),6)
 await tick(55)
 assert((await s()).sold>0)
 await chop(2);await go();await act('buildDepot',1);await home()
 assert.equal((await s()).logistics,1)
 assert(await p.locator('#coach').isHidden())
 console.log('PASS guided island through automatic logistics')
 await p.evaluate(()=>{const a=testing.s;a.cash=500000;a.wood=500;a.level=[3,3,3];a.ports.fill(true);a.plots.forEach(q=>q.level=3);a.estates.forEach(e=>e.level=2);a.fleet.forEach(f=>f.owned=true);a.productSales.fill(6);testing.frame(47)})
 for(const [w,h] of [[393,852],[320,568],[852,393],[1280,800]]){
 await p.setViewportSize({width:w,height:h})
 const errs=await p.evaluate(()=>{
 const fails=[],p=document.getElementById('panel')
 function inspect(n){
 testing.frame(2)
 if(p.scrollWidth>p.clientWidth+3)fails.push(n+' overflow '+(p.scrollWidth-p.clientWidth))
 if(p.scrollHeight>p.clientHeight+3&&document.querySelector('#panelScroll').hidden)fails.push(n+' scroll')
 }
 for(let i=0;i<=14;i++){testing.openPanel(i,false);inspect('panel '+i)}
 for(let t=0;t<3;t++){testing.openBook(t);inspect('index '+t)}
 for(let i=0;i<13;i++){testing.openBook(i<5?1:2,i);inspect('detail '+i)}
 return fails})
 console.log(w,errs);assert.deepEqual(errs,[])
 await p.evaluate(()=>testing.openBook(2))
 assert.equal(await p.locator('.plate.found').count(),8)
 await shot('done'+w)
 }
 await act('inspect',12);await act('selectRecipe',7);assert.equal((await s()).recipe,7)
 await p.evaluate(()=>testing.openBook(1))
 await act('inspect',3);await act('overseas',0)
 await tick()
 console.log('PASS recipe and estate jumps')
 assert.deepEqual(errors,[])
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
