const fs=require('fs'),vm=require('vm'),assert=require('assert');
const source=fs.readFileSync(require('path').join(__dirname,'../app.js'),'utf8').split('let season = null;')[0];
const context=vm.createContext({console,assert});vm.runInContext(source,context);
vm.runInContext(`
const ballots=['red','blue','green','red','blue','yellow','red','green'].map(target=>({target}));
for(let seed=1;seed<=50;seed++){
 for(const protectedIds of [[],['red'],['red','blue'],['red','blue','green','yellow']]){
  const safe=new Set(protectedIds),ordered=idolFirstOrder(ballots,safe,seededRandom(seed));
  assert.deepEqual([...ordered].sort(),ballots.map(b=>b.target).sort());
  let counted=false;
  for(const id of ordered){if(!safe.has(id))counted=true;else assert(!counted);}
 }
}
const rng=seededRandom(1),s=createTestSeason(rng,'red');
delete s.advantageUpdateRound;delete s.advantageExpansionRound;delete s.advantageRotationRound;delete s.advantageQuantityRound;delete s.advantageStrategyRound;delete s.councilRulesRound; // Original v0.42 save.
while(!s.voteSession){
 const prompt=pageVotePrompt(s);
 stepPage(s,rng,prompt?pick(prompt.options,rng):null);
}
const oldPartial=JSON.stringify(partialCouncil(s));
const migrated=decodeSave(encodeSave(s));
assert(migrated&&migrated.advantageUpdateRound===s.round+1);
assert.equal(JSON.stringify(partialCouncil(migrated)),oldPartial);
assert(validateSeason(migrated));
while(frontierOf(migrated)<lastPage(migrated)){
 const prompt=pageVotePrompt(migrated);
 if(prompt?.previous.length)assert.equal(migrated.voteSession.revealed,revealTotal(partialCouncil(migrated)));
 stepPage(migrated,rng,prompt?pick(prompt.options,rng):null);
}
assert(validateSeason(migrated));assert(migrated.winner&&migrated.jury.length===7);
for(const e of migrated.history.filter(e=>e.type==='council'&&e.round>=migrated.advantageUpdateRound)){
 const canceled=new Set(e.plays.filter(protectionPlay).map(p=>p.target));
 for(const r of e.rounds){let counted=false;for(const id of r.order){if(!canceled.has(id))counted=true;else assert(!counted);}}
}
console.log('Idol-first ordering, multiple idols, all-nullified ballots, mid-vote migration and full season passed.');
`,context);
