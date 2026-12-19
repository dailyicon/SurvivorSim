const fs=require('fs'),assert=require('assert');
const source=fs.readFileSync(require('path').join(__dirname,'../app.js'),'utf8').split('let season = null;')[0];
eval(source+'\n'+`
const defaults=defaultCustomRules();
const config=(extra,steal,block,other=0)=>({...defaults,castSize:60,tribeSizes:[10,10,10,10,10,10],mergeAt:15,
 swaps:Array.from({length:44},(_,i)=>({at:59-i,tribes:6})),
 advantages:{extra,steal,block,idol:other,coin:other,swp:other,bank:other}});
const extreme=config(15,10,5);
assert(validCustomRules(extreme));
const summarize=(c,seeds,adaptive)=>{
 const stats={councils:0,pre:0,prePlays:0,low:0,finds:0,extra:0,steal:0,block:0,maxBallots:0,maxStock:0,largeHoldings:0,largeSpent:0};
 for(let seed=1;seed<=seeds;seed++){
  const rng=seededRandom(seed),s=createTestSeason(rng,null,c);
  if(!adaptive)delete s.advantagePressureRound;
  while(s.next!=='complete'){
   if(s.next==='council'){
    const tribe=councilTribe(s),n=active(s).length,inventory=inventoryAt(s);
    const stock=Object.fromEntries(tribe.members.map(p=>[p.id,inventory.filter(x=>x.id===p.id&&x.type==='extra').length]));
    const e=advanceEvent(s,rng);e.revealed=revealTotal(e);
    stats.councils++;if(n>c.mergeAt){stats.pre++;stats.prePlays+=e.plays.length;if(e.plays.length<=2)stats.low++;}
    for(const p of e.plays)if(p.type in stats)stats[p.type]++;
    stats.maxBallots=Math.max(stats.maxBallots,...e.rounds.map(r=>r.ballots.length));
    stats.maxStock=Math.max(stats.maxStock,...Object.values(stock));
    for(const [id,count] of Object.entries(stock))if(count>=20){stats.largeHoldings++;stats.largeSpent+=e.plays.filter(p=>p.id===id&&p.type==='extra').length;}
    const removed=e.plays.filter(p=>p.type==='steal'||p.type==='block'||p.type==='bank'||p.type==='swp').map(p=>p.target);
    assert.equal(new Set(removed).size,removed.length);
    for(const p of e.plays)assert(n>=customDeadline(c,p.type));
   }else{
    const e=advanceEvent(s,rng);if(e.type==='events')stats.finds+=e.finds.length;if(e.type==='final')e.revealed=revealTotal(e);
   }
  }
  assert(validateSeason(s),'season '+seed);assert(decodeSave(encodeSave(s)));
 }
 return stats;
};
const old=summarize(extreme,4,false),updated=summarize(extreme,4,true);
assert.equal(old.finds,updated.finds);assert(updated.prePlays>old.prePlays*3);assert(updated.low<old.low/2);
assert(updated.largeSpent>0);
console.log('Extreme 4 seasons each:',{old,updated});
const moderate=summarize(config(5,4,3),2,true),max=summarize(config(20,20,20,20),2,true);
console.log('Moderate and all-type maximum:',{moderate,max});
// Screenshot-like fixture: a 3-person tribe at F19, with 90 extras,
// 64 steals and 22 blocks. No arbitrary one-play ceiling; target removal
// still obeys the single-original-vote rule.
const rng=seededRandom(23),s=createTestSeason(rng,null,extreme);
s.round=42;s.tribes=Array.from({length:6},(_,i)=>({...tribeInfo(s,i),members:TEST_CAST.slice(i*3,i*3+3)}));
s.tribes[5].members.push(TEST_CAST[18]);
const members=s.tribes[0].members,id=members[0].id;
s.history=[{type:'events',round:42,finds:[...Array(90).fill('extra'),...Array(64).fill('steal'),...Array(22).fill('block')].map(type=>({id,type,tribe:s.tribes[0].id}))}];
const result=councilWithAdvantages(s,members,null,rng,[]);
const extra=result.plays.filter(p=>p.type==='extra').length,steal=result.plays.filter(p=>p.type==='steal').length;
const block=result.plays.filter(p=>p.type==='block').length;
assert(extra>=30&&extra<=90);assert.equal(steal+block,2);
assert.equal(result.rounds[0].ballots.length,extra+1+steal);
assert.equal(new Set(result.rounds[0].ballots.filter(p=>p.voter===id).map(p=>p.target)).size,1);
console.log('Screenshot fixture:',{extra,steal,block,ballots:result.rounds[0].ballots.length});
// Existing saves activate the policy only at an uncommitted council.
const hr=seededRandom(2),h=createTestSeason(hr,'red',extreme);delete h.advantagePressureRound;
assert.equal(decodeSave(encodeSave(h)).advantagePressureRound,1);
while(!h.voteSession){const p=pageVotePrompt(h);stepPage(h,hr,p?pick(p.options,hr):null);}
const before=JSON.stringify(partialCouncil(h)),migrated=decodeSave(encodeSave(h));
assert(migrated);assert.equal(migrated.advantagePressureRound,h.round+1);
assert.equal(JSON.stringify(partialCouncil(migrated)),before);assert(validateSeason(migrated));
console.log('Migration and fixture passed');
`);
