const fs=require('fs'),vm=require('vm'),assert=require('assert');
const source=fs.readFileSync(require('path').join(__dirname,'../app.js'),'utf8').split('let season = null;')[0];
const context=vm.createContext({console,assert});vm.runInContext(source,context);
vm.runInContext(`
let coins=0,successes=0,canceled=0,played=0;
for(let seed=1;seed<=50;seed++){
 const rng=seededRandom(seed),s=createTestSeason(rng);let steps=0;
 while(s.next!=='complete'){
  const e=advanceEvent(s,rng);
  if(e.type==='council'){
   e.revealed=revealTotal(e);
   for(const p of e.plays){
    played++;
    if(p.type==='coin'){
     coins++;assert.equal(p.id,p.target);assert(49-e.round>=6);
     if(p.success){successes++;assert(e.eliminated!==p.id);canceled+=e.rounds[0].ballots.filter(b=>b.target===p.id).length;}
    }
   }
   const safe=new Set(e.plays.filter(protectionPlay).map(p=>p.target));
   for(const r of e.rounds){let counted=false;for(const id of r.order){if(!safe.has(id))counted=true;else assert(!counted);}}
  }
  if(e.type==='final')e.revealed=revealTotal(e);
  if(++steps>400)throw Error('loop');
 }
 assert(s.winner&&s.jury.length===7&&s.eliminated.length===46);
 const finds=s.history.flatMap(e=>e.finds||[]);
 assert.equal(finds.length,240);
 for(const type of Object.keys(ADVANTAGES))assert.equal(finds.filter(f=>f.type===type).length,type==='idol'?60:['extra','steal','block'].includes(type)?40:20);
 if(seed%10===0)assert(validateSeason(s));
}
assert(coins>0&&successes>0&&coins>successes&&canceled>0);
console.log({seasons:50,coins,successes,canceled,played});
// Only the player qualifies at .41, so an alliance cannot form from just one.
// Add a controllable random value for at least one other member.
const fresh=createTestSeason(seededRandom(55),'red');
const tribe=fresh.tribes.find(t=>t.members.some(p=>p.id==='red'));
const order=fresh.tribes.flatMap(t=>t.members),other=tribe.members.find(p=>p.id!=='red').id;
let i=0;const e=advanceEvent(fresh,()=>{const id=order[i++]?.id;return id===other?0.3:0.41;});
const alliance=e.alliances.find(x=>x.tribe===tribe.id);
assert(alliance&&alliance.members.includes('red')&&alliance.members.includes(other));
assert.equal(alliance.members.length,2);
const rejected=createTestSeason(seededRandom(55),'red');
const order2=rejected.tribes.flatMap(t=>t.members);
let j=0;const excluded=advanceEvent(rejected,()=>order2[j++]?.id===other?0.3:0.42);
assert(!excluded.alliances.some(a=>a.members.includes('red')));
console.log('42% interactive alliance boundary passed');
`,context);
