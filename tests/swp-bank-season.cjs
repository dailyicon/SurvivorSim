const fs=require('fs'),vm=require('vm'),assert=require('assert');
const source=fs.readFileSync(require('path').join(__dirname,'../app.js'),'utf8').split('let season = null;')[0];
const context=vm.createContext({console,assert});vm.runInContext(source,context);
vm.runInContext(`
let stats={seasons:0,swp:0,bank:0,bankedUsed:0,bankedExpired:0,bankedLost:0};
for(let seed=1;seed<=150;seed++){
 const rng=seededRandom(seed),s=createTestSeason(rng);
 let steps=0;
 const inventory=[];
 while(s.next!=='complete'){
  const e=advanceEvent(s,rng);
  if(e.type==='events')inventory.push(...e.finds.map(f=>({...f})));
  if(e.type==='council'){
   e.revealed=revealTotal(e);
   for(const p of e.plays){
    const i=inventory.findIndex(f=>f.id===p.id&&f.type===p.type&&(p.type!=='extra'||p.banked===undefined||!!f.banked===p.banked));
    assert(i>=0,JSON.stringify(p));const taken=inventory.splice(i,1)[0];
    assert(49-e.round>=expiration(p.type));
    if(taken.banked)stats.bankedUsed++;
    if(p.type==='swp'){stats.swp++;assert(p.id===p.target&&p.id!==e.eliminated);assert(e.rounds.every(r=>r.ballots.every(b=>b.voter!==p.id&&b.target!==p.id)));assert(e.plays.filter(x=>x.id===p.id).length===1);}
    if(p.type==='bank'){stats.bank++;assert(p.id===p.target);assert(e.rounds.every(r=>r.ballots.every(b=>b.voter!==p.id)));inventory.push({id:p.id,type:'extra',banked:true});}
    if(protectionPlay(p)&&e.resolution!=='all-immune')assert(e.eliminated!==p.target);
   }
  }
  if(e.type==='elimination')for(let i=inventory.length-1;i>=0;i--){
   if(inventory[i].id===e.id||e.place===expiration(inventory[i].type)){
    if(inventory[i].banked)stats[inventory[i].id===e.id?'bankedLost':'bankedExpired']++;
    inventory.splice(i,1);
   }
  }
  if(e.type==='final')e.revealed=revealTotal(e);
  if(++steps>400)throw Error('loop');
 }
 assert(!inventory.length);
 assert(s.winner&&s.jury.length===7&&s.eliminated.length===46);
 assert(s.history.flatMap(e=>e.finds||[]).length===240);
 if(seed%10===0)assert(validateSeason(s),'save invalid '+seed);
 stats.seasons++;
}
assert(stats.bank===stats.bankedUsed+stats.bankedLost+stats.bankedExpired);
console.log(stats);

`,context);
