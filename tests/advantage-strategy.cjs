const fs=require('fs'),vm=require('vm'),assert=require('assert');
const source=fs.readFileSync(require('path').join(__dirname,'../app.js'),'utf8').split('let season = null;')[0];
const context=vm.createContext({console,assert});vm.runInContext(source,context);
vm.runInContext(`
function compareStrategy(revised){
 const stats={pre:0,post:0,late:0,mid:0,postSteal:0,postBlock:0,bank:0,redeemed:0,idols:0,selfIdols:0};
 for(let seed=1;seed<=100;seed++){
  const rng=seededRandom(seed),s=createTestSeason(rng);
  delete s.councilRulesRound;
  if(!revised)delete s.advantageStrategyRound;
  while(s.next!=='complete'){
   const e=advanceEvent(s,rng);
   if(e.type==='council'){
    const n=49-e.round;
    const inv=inventoryAt(s);
    for(const p of e.plays){
     const i=inv.findIndex(x=>x.id===p.id&&x.type===p.type&&(p.banked===undefined||!!x.banked===p.banked));
     assert(i>=0);const item=inv.splice(i,1)[0];
     if(n>15)stats.pre++;else stats.post++;
     if(n<=6)stats.late++;if(n>=10&&n<=14)stats.mid++;
     if(p.type==='steal'&&n<=15)stats.postSteal++;
     if(p.type==='block'&&n<=15)stats.postBlock++;
     if(p.type==='bank')stats.bank++;
     if(item.banked)stats.redeemed++;
     if(p.type==='idol'){stats.idols++;if(p.id===p.target)stats.selfIdols++;}
     if(protectionPlay(p))assert.notEqual(e.eliminated,p.target);
    }
    e.revealed=revealTotal(e);
   }
   if(e.type==='final')e.revealed=revealTotal(e);
  }
  assert(s.winner&&s.jury.length===7&&s.eliminated.length===46);
  assert.equal(s.history.flatMap(e=>e.finds||[]).length,240);
  if(seed%20===0)assert(validateSeason(s));
 }
 return stats;
}
const old=compareStrategy(false),current=compareStrategy(true);
assert(current.postSteal>old.postSteal&&current.postBlock>old.postBlock);
assert(current.late<old.late&&current.mid>old.mid);
assert(current.pre<old.pre*1.2);
assert(current.redeemed/current.bank>old.redeemed/old.bank);
assert(current.selfIdols/current.idols>old.selfIdols/old.idols);
console.log({old,current});
`,context);
