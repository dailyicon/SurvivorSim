const fs=require('fs'),vm=require('vm'),assert=require('assert');
const source=fs.readFileSync(require('path').join(__dirname,'../app.js'),'utf8').split('let season = null;')[0];
const context=vm.createContext({console,assert});vm.runInContext(source,context);
vm.runInContext(`
const defaults=defaultCustomRules();
const none=Object.fromEntries(Object.keys(ADVANTAGE_DEFAULTS).map(k=>[k,0]));
const configs=[defaults,
 {...defaultCustomRules(),castSize:17,tribeSizes:[5,7,5],mergeAt:8,finalists:3,juryStartsAt:11,swaps:[{at:14,tribes:2},{at:11,tribes:3}]},
 {...defaultCustomRules(),castSize:60,tribeSizes:[10,10,10,10,10,10],mergeAt:12,finalists:6,juryStartsAt:15,swaps:[{at:54,tribes:4},{at:41,tribes:5},{at:27,tribes:6},{at:18,tribes:2}]},
 {...defaultCustomRules(),castSize:6,tribeSizes:[6],mergeAt:6,finalists:3,juryStartsAt:5,swaps:[]},
 {...defaultCustomRules(),castSize:8,tribeSizes:[2,2,4],mergeAt:5,finalists:2,juryStartsAt:7,swaps:[],advantages:none,social:{ai:0,player:0,abandon:0,expand:0}},
 {...defaultCustomRules(),castSize:12,tribeSizes:[2,10],mergeAt:5,finalists:4,juryStartsAt:8,swaps:[],social:{ai:100,player:100,abandon:100,expand:100}}];
const random=seededRandom(381);
for(let i=0;i<30;i++){
 const cast=8+Math.floor(random()*53),k=1+Math.floor(random()*Math.min(6,Math.floor(cast/2)));
 const finalists=2+Math.floor(random()*Math.min(5,cast-3));
 const merge=k===1?cast:Math.max(5,finalists+1,k)+Math.floor(random()*(cast-Math.max(5,finalists+1,k)));
 const c={...defaultCustomRules(),castSize:cast,tribeSizes:balancedSizes(cast,k),mergeAt:merge,finalists,juryStartsAt:finalists+1+Math.floor(random()*(cast-finalists)),mergeMultiplier:1+Math.floor(random()*3),advantages:Object.fromEntries(Object.keys(ADVANTAGE_DEFAULTS).map(type=>[type,Math.floor(random()*4)]))};
 c.swaps=randomSwapSchedule(c,Math.floor(random()*8),random);configs.push(c);
}
let seasons=0,councils=0,ties=0;
for(const [index,cfg] of configs.entries()){
 assert(validCustomRules(cfg),JSON.stringify(cfg));
 const rng=seededRandom(index+17),s=createTestSeason(rng,[1,3,4,5].includes(index)?'red':null,cfg);
 let steps=0;
 if(s.player){
  while(frontierOf(s)<lastPage(s)){
   const p=pageVotePrompt(s);stepPage(s,rng,p?pick(p.options,rng):null);
   if(steps++%40===0||s.next==='complete')assert(decodeSave(encodeSave(s)),'save round '+s.round+' '+s.next);
   if(steps>6000)throw Error('loop');
  }
 }else{
  while(s.next!=='complete'){
   const e=advanceEvent(s,rng);
   if(e.type==='council'||e.type==='final')e.revealed=revealTotal(e);
   if(steps++>600)throw Error('loop');
  }
  assert(decodeSave(encodeSave(s)));
 }
 const events=s.history.filter(e=>e.type==='events'),swaps=s.history.filter(e=>e.type==='swap');
 assert.equal(s.eliminated.length,cfg.castSize-cfg.finalists);
 assert.equal(s.jury.length,cfg.juryStartsAt-cfg.finalists);
 assert.equal(active(s).length,cfg.finalists);assert(s.winner);
 assert.deepEqual(swaps.map(e=>({at:cfg.castSize-e.round+1,tribes:e.tribes.length})),cfg.swaps);
 for(const e of events){
   const n=cfg.castSize-e.round+1,tribes=tribesAt(s,e.round),mult=n===cfg.mergeAt&&cfg.tribeSizes.length>1?cfg.mergeMultiplier:1;
   const phase=n===cfg.castSize||n===cfg.mergeAt||cfg.swaps.some(x=>x.at===n);
   for(const t of tribes)for(const [type,count] of Object.entries(cfg.advantages))
     assert.equal(e.finds.filter(x=>x.tribe===t.id&&x.type===type).length,phase&&n>=customDeadline(cfg,type)?count*mult:0);
 }
 for(const council of s.history.filter(e=>e.type==='council'))for(const play of council.plays)assert(cfg.castSize-council.round+1>=customDeadline(cfg,play.type));
 if(cfg.social.ai===0&&cfg.social.player===0)assert(events.every(e=>!e.alliances.length));
 if(s.history.find(e=>e.type==='winner').tieBreak)ties++;
 const altered=JSON.parse(encodeSave(s));altered.season.customRules.tribeSizes[0]++;
 assert(!decodeSave(JSON.stringify(altered)));
 seasons++;councils+=s.eliminated.length;
}
// Identical default seeds maintain the existing test format and semantics.
const aR=seededRandom(123),bR=seededRandom(123),a=createTestSeason(aR),b=createTestSeason(bR,null,defaults);
while(a.next!=='complete'){
 const x=advanceEvent(a,aR),y=advanceEvent(b,bR);assert.equal(JSON.stringify(x),JSON.stringify(y));
 if(x.type==='council'||x.type==='final'){x.revealed=revealTotal(x);y.revealed=revealTotal(y);}
}
// Force a real interactive jury tiebreak after original votes have been read.
const tieConfig={...defaults,castSize:6,tribeSizes:[6],mergeAt:6,finalists:2,juryStartsAt:4,swaps:[],advantages:none};
let humanTie=false;
for(let seed=1;seed<=100&&!humanTie;seed++){
 const rng=seededRandom(seed),s=createTestSeason(rng,'red',tieConfig);
 while(s.next!=='final'){const p=pageVotePrompt(s);stepPage(s,rng,p?pick(p.options,rng):null);}
 if(s.jury.at(-1)!=='red')continue;
 while(!pageVotePrompt(s))stepPage(s,rng);
 const finalists=active(s).map(p=>p.id);
 stepPage(s,()=>0,finalists[1]);
 assert(s.pending.tieBreakPending);assert(!pageVotePrompt(s));
 while(!pageVotePrompt(s)){stepPage(s,rng);assert(decodeSave(encodeSave(s)));}
 assert(pageVotePrompt(s).tieBreak);
 assert.equal(s.history.at(-1).revealed,revealTotal(s.history.at(-1)));
 stepPage(s,rng,finalists[0]);
 assert.equal(s.winner,finalists[0]);assert(validateSeason(s));humanTie=true;
}
assert(humanTie);
console.log({seasons,councils,ties,humanTie});
`,context);
