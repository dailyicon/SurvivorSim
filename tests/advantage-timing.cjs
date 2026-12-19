const fs=require('fs'),vm=require('vm'),assert=require('assert');
const context=vm.createContext({console,assert});vm.runInContext(fs.readFileSync(require('path').join(__dirname,'../app.js'),'utf8').split('let season = null;')[0],context);
vm.runInContext(`
for(const profile of ['v0.42','v0.43']){
 const m={seasons:0,plays:0,idols:0,idolsWithVotes:0,idolsChangedLeader:0,extra:0,steal:0,block:0,premerge:0,first19:0,merge:0,lostHolding:0,expired:0,revotes:0,rocks:0,zero:0};
 for(let seed=1;seed<=50;seed++){
  const random=seededRandom(seed),s=createTestSeason(random);delete s.advantageExpansionRound;delete s.advantageRotationRound;delete s.advantageQuantityRound;delete s.advantageStrategyRound;delete s.councilRulesRound;if(profile==='v0.42')delete s.advantageUpdateRound;let steps=0;
  while(s.next!=='complete'){
   const held=s.advantageTest?inventoryAt(s):[];
   const e=advanceEvent(s,random);
   if(e.type==='council'){
    e.revealed=revealTotal(e);
    const plays=e.plays;
    if(profile==='v0.43')for(const r of e.rounds){
     const invalid=new Set(plays.filter(p=>p.type==='idol').map(p=>p.target));
     let validSeen=false;
     for(const target of r.order){if(!invalid.has(target))validSeen=true;else assert(!validSeen,'Nullified vote after valid vote');}
    }
    for(const p of plays){
     m.plays++;if(s.round<=33)m.premerge++;else m.merge++;if(s.round<=19)m.first19++;
     if(p.type==='idol'){
      m.idols++;const raw=e.rounds[0].ballots;
      if(raw.some(b=>b.target===p.target))m.idolsWithVotes++;
      if(topTargets(raw).includes(p.target)&&e.eliminated!==p.target)m.idolsChangedLeader++;
     }else m[p.type]++;
    }
    if(e.method==='revote')m.revotes++;if(e.method==='rocks')m.rocks++;
    if(e.rounds.every(r=>r.ballots.every(b=>plays.some(p=>p.type==='idol'&&p.target===b.target))))m.zero++;
   }
   if(e.type==='final')e.revealed=revealTotal(e);
   if(e.type==='elimination'){
    const prior=s.history.find(x=>x.round===e.round&&x.type==='council');
    const left=held.map(x=>({...x}));for(const p of prior.plays){const i=left.findIndex(x=>x.type===p.type&&x.id===p.id);assert(i>=0);left.splice(i,1);}
    m.lostHolding+=left.filter(x=>x.id===e.id).length;
    m.expired+=left.filter(x=>x.id!==e.id&&e.place===expiration(x.type)).length;
   }
   if(++steps>400)throw Error('loop');
  }
  assert(s.jury.length===7&&s.eliminated.length===46&&s.winner);
  assert(s.history.flatMap(e=>e.finds||[]).length===76);
  assert.equal(m.plays+m.lostHolding+m.expired,(seed)*76);
  if(seed%10===0)assert(validateSeason(s));
  m.seasons++;
 }
 console.log(profile,JSON.stringify(m));
}
`,context);
