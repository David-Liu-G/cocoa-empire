// Offline production & trade invariants, using the unmodified simulation shared with the web game.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const html=fs.readFileSync(path.resolve(__dirname,'../../index.html'),'utf8')
const game=html.slice(html.indexOf('// One deterministic second'),html.indexOf('// Cocoa Empire · Costa do Cacau'))
const core='cocoa.bahia.island'
function run(data,checks){
 const store=new Map([[core,data]])
 const localStorage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)}
 new Function('localStorage','assert','webIsland',game+'\n'+checks)(localStorage,assert,{key:null,store:(k,s)=>localStorage.setItem(k,JSON.stringify(s))})
 return store.get(core)
}
for(const bad of ['{','{"v":3,"level":[2,0,0]}'])assert.equal(run(bad,'save();assert(saveBlocked)'),bad)
run(JSON.stringify({v:2,level:[1,0,0],productSales:[5,2],marketSales:[7],sold:7,ports:[false]}),`
assert.equal(S.productSales.length,8)
assert.equal(S.ports[0],true)
assert.equal(sum(S.marketSales),7)
assert.equal(sum(S.productSales),7)
S.exchange.active=null
recordDelivery(2,[0,0,0,0,0,0,1,3],100)
assert.equal(S.sold,11);assert.equal(sum(S.productSales),11);assert.equal(sum(S.marketSales),11)
`)
run(null,`
assert(!trainReady())
assert(!buy('up',1)&&!buy('up',2)&&!buildDepot())
assert(harvest(1)&&!harvest(1)&&harvest(2)&&buy('up',0))
advance(8);assert(handMove('pickBeans'));assert(!handMove('toPier'))
assert(harvest(3)&&harvest(4)&&harvest(5)&&buy('up',2))
assert(handMove('toPier'));assert.equal(S.raw,5);advance(24);assert.equal(S.income,30)
for(const j of products.keys()){
 S=fresh();part=0
 S.level=[3,3,3];S.ports.fill(true);S.wood=500;S.cash=5000000
 assert(!trainReady());assert(buildDepot());assert(trainReady());assert(buildDepot());assert(buildDepot())
 for(let k=0;k<2;k++){
 assert(plantPlot(k)&&buyHull(k)&&developEstate(k)&&orderShip(k,3+k))
 }
 assert(buy('make',j))
 S.exchange.seed=1000+j
 for(const i of routes.keys()){
 assert(buy('route',i))
 let n=S.sold
 advance(28800,1,true)
 assert(S.sold>n&&S.marketSales[i]>0)
 assert.equal(S.sold,S.productSales[j]);assert.equal(sum(S.marketSales),S.sold)
 assert.equal(sum(S.productSales),S.sold)
 for(const q of [...S.plots,...S.estates])for(const num of Object.values(q))assert(Number.isSafeInteger(num)&&num>=0)
 assert(Number.isSafeInteger(S.cash)&&S.beans>=0&&S.farm>=0)
 assert(S.exchange.invoices.length<=30&&S.logs.length<=12)
 save();let old=S;loadIsland();assert.deepEqual(S,old)
 }
}
`)
console.log('PASS protected saves, sales migration, opening, train unlock, all 24 recipe/route combinations × 8 simulated hours')
