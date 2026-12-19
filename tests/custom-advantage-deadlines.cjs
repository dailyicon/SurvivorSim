const fs=require('fs'),vm=require('vm'),assert=require('assert');
const source=fs.readFileSync(require('path').join(__dirname,'../app.js'),'utf8').split('let season = null;')[0];
const context=vm.createContext({console,assert});vm.runInContext(source,context);
vm.runInContext(`
const base=defaultCustomRules();
const late={...base,castSize:12,tribeSizes:[6,6],mergeAt:5,finalists:2,juryStartsAt:9,swaps:[]};
const finale={...base,castSize:10,tribeSizes:[10],mergeAt:10,finalists:6,juryStartsAt:10,swaps:[],advantages:{idol:4,extra:3,steal:3,block:3,coin:3,swp:3,bank:20}};
function finish(s,rng){
 while(s.next!=='complete'){
  const e=advanceEvent(s,rng);
  if(e.type==='council'||e.type==='final')e.revealed=revealTotal(e);
 }
 assert(validateSeason(s));assert(decodeSave(encodeSave(s)));
}
const rng=seededRandom(8),s=createTestSeason(rng,null,late);finish(s,rng);
const mergeEvent=s.history.find(e=>e.type==='events'&&e.round===8);
assert.equal(mergeEvent.finds.length,6);assert(mergeEvent.finds.every(x=>x.type==='idol'));
assert.equal(customDistribution(late,5).length,6);
assert.equal(customDistribution(late,6).filter(x=>x==='bank').length,0);
const s6=createTestSeason(seededRandom(2),null,finale);
assert.equal(customDeadline(finale,'idol'),7);assert.equal(customDeadline(finale,'extra'),7);assert.equal(customDeadline(finale,'bank'),8);
s6.round=4;
for(const type of ['idol','extra','steal','block','coin','swp'])assert.equal(strategicUsage(s6,7,type,.2,1),1);
assert(strategicUsage(s6,8,'idol',.2,1)<1);
assert(!customDistribution(finale,7).includes('bank'));
let plays=0,banked=0,councils=0;
for(let seed=1;seed<=150;seed++){
 const r=seededRandom(seed),s=createTestSeason(r,null,finale);finish(s,r);
 for(const e of s.history.filter(x=>x.type==='council')){
  councils++;
  const n=finale.castSize-e.round+1;
  for(const p of e.plays){
   plays++;assert(n>=customDeadline(finale,p.type));
   if(p.type==='bank'){banked++;assert(n>finale.finalists+1);}
  }
 }
}
assert(banked>0&&plays>0);
// Fixed-count randomization must never silently reduce tribe counts.
const incompatible={...base,castSize:10,tribeSizes:[5,5],mergeAt:6,finalists:2,juryStartsAt:7,swaps:[]};
assert.deepEqual(randomSwapSchedule(incompatible,3,seededRandom(5),6),[]);
const compatible={...base,castSize:16,tribeSizes:[8,8],mergeAt:6,finalists:2,juryStartsAt:9,swaps:[]};
assert.deepEqual(randomSwapRounds(compatible,6),[12,13,14,15]);
for(let i=0;i<100;i++){
 const schedule=randomSwapSchedule(compatible,10,seededRandom(i),6);
 assert.equal(schedule.length,4);assert(schedule.every(x=>x.tribes===6&&x.at>=12));
 assert(validCustomRules({...compatible,swaps:schedule}));
}
// Actual old custom save with already recorded late-merge expired finds.
const oldR=seededRandom(8),old=createTestSeason(oldR,null,late);
delete old.advantageExpiryRound;delete old.advantageEndgameRound;
while(!(old.round===8&&old.next==='challenge')){
 const e=advanceEvent(old,oldR);if(e.type==='council')e.revealed=revealTotal(e);
}
assert.equal(old.history.at(-1).finds.length,24);
let migrated=decodeSave(encodeSave(old));assert(migrated);
assert.equal(migrated.advantageExpiryRound,9);assert.equal(migrated.advantageEndgameRound,8);
assert.equal(migrated.history.at(-1).finds.length,24);assert(validateSeason(migrated));finish(migrated,oldR);
// Preserve committed interactive council choices and reveal order on migration.
const hR=seededRandom(1),human=createTestSeason(hR,'red',finale);
delete human.advantageExpiryRound;delete human.advantageEndgameRound;
while(!human.voteSession){const p=pageVotePrompt(human);stepPage(human,hR,p?pick(p.options,hR):null);}
const snapshot=JSON.stringify(partialCouncil(human));
migrated=decodeSave(encodeSave(human));assert(migrated);
assert.equal(migrated.advantageEndgameRound,human.round+1);
assert.equal(JSON.stringify(partialCouncil(migrated)),snapshot);assert(validateSeason(migrated));
while(frontierOf(migrated)<lastPage(migrated)){const p=pageVotePrompt(migrated);stepPage(migrated,hR,p?pick(p.options,hR):null);}
assert(validateSeason(migrated));
console.log({seasons:150,councils,plays,banked,lateMergeFinds:6,oldSaveMigration:true,fixedSwaps:true});
`,context);
