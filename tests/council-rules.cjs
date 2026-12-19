const fs=require('fs'),vm=require('vm'),assert=require('assert');
const source=fs.readFileSync(require('path').join(__dirname,'../app.js'),'utf8').split('let season = null;')[0];
const context=vm.createContext({console,assert});vm.runInContext(source,context);
vm.runInContext(`
const ids=['red','blue','green','yellow','purple','orange'];
const b=(voter,target)=>({voter,target});
function fixture({immune=null,departed=[],safe=[],weights={},ballots=[],next=[]}){
 const rounds=[{label:'Votes',ballots,order:ballots.map(x=>x.target)}],plays=[];
 const actualWeights=Object.fromEntries(ids.map(id=>[id,weights[id]??0]));
 return resolveExpandedCouncil({ids,immune,departed:new Set(departed),
  safe:new Set([...safe,...departed,...(immune?[immune]:[])]),weights:actualWeights,
  ballots,rounds,plays,random:()=>0,cast:(targets,excluded=[])=>{
   assert(next.length,'Unexpected restart or revote');
   const result=next.shift();
   for(const x of result)assert(targets.includes(x.target)&&!excluded.includes(x.voter)&&x.target!==x.voter);
   return result;
  },addRound:(label,ballots)=>rounds.push({label,ballots,order:ballots.map(b=>b.target)})});
}
let e=fixture({immune:'red',departed:['blue'],safe:['green','yellow','purple','orange'],
 weights:{red:1,green:1},ballots:[b('red','green'),b('green','yellow')]});
assert.equal(e.method,'challenge');assert.equal(e.resolution,'all-immune');
assert.deepEqual(e.participants,['green','yellow','purple','orange']);assert.equal(e.rounds[0].ballots.length,2);
e=fixture({immune:'red',departed:['blue'],safe:['green']});
assert.equal(e.method,'rocks');assert.equal(e.resolution,'no-voters');
assert.deepEqual(e.participants,['yellow','purple','orange']);assert.equal(e.rounds[0].order.length,0);
e=fixture({immune:'red',safe:['blue','green','yellow','purple'],
 weights:{red:1},ballots:[b('red','green')]});
assert.equal(e.eliminated,'orange');assert.equal(e.resolution,'sole-vulnerable');assert.equal(e.rounds.length,1);
e=fixture({immune:'red',safe:['blue','green','yellow'],weights:{purple:1,orange:1},
 ballots:[b('purple','orange'),b('orange','purple')],next:[[b('purple','orange'),b('orange','purple')]]});
assert.equal(e.method,'fire');assert.equal(e.rounds.length,2);
e=fixture({immune:'red',safe:['blue','green','yellow'],weights:{red:2},
 ballots:[b('red','purple'),b('red','orange')],next:[[b('red','purple'),b('red','orange')]]});
assert.equal(e.method,'rocks');assert.equal(e.resolution,'no-eligible-rocks');
assert.deepEqual(e.participants,['purple','orange']);assert.equal(e.rounds.length,2);
e=fixture({immune:'red',safe:['blue','green','yellow'],weights:{red:1,blue:1},
 ballots:[b('red','blue'),b('blue','green')],next:[[b('red','orange'),b('blue','orange')]]});
assert.equal(e.eliminated,'orange');assert.equal(e.rounds[1].label,'Restarted vote');
e=fixture({immune:'red',weights:{red:2,blue:1,green:1},
 ballots:[b('red','blue'),b('red','green'),b('blue','green'),b('green','blue')],
 next:[[b('red','blue'),b('red','green')]]});
assert.equal(e.method,'rocks');assert.deepEqual(e.participants,['yellow','purple','orange']);
e=fixture({immune:'red',weights:{red:1,blue:1,green:1},ballots:[b('red','blue'),b('blue','green'),b('green','blue')]});
assert.equal(e.eliminated,'blue');
// Test actual advantage interactions with fixed inventories and an AI/human
// action script. At F6, all eligible powers are used at their expiry.
function actual(finds,seed=1,human=null){
 const s=createTestSeason(seededRandom(123));s.round=43;s.merged=true;s.tribes=[{id:'merged',members:ids.map(byId)}];
 s.history=[{type:'events',round:43,finds:finds.map(([id,type])=>({id,type,tribe:'merged'}))}];
 return councilWithAdvantages(s,s.tribes[0].members,'red',seed===null?()=>0:seededRandom(seed),[],human);
}
e=actual(ids.slice(1).map(id=>[id,'idol']),null);
assert.equal(e.method,'challenge');assert.equal(e.plays.length,5);assert.equal(e.rounds[0].ballots.length,6);
// Each voter blocks another original vote, including actors previously blocked.
const blockers=ids.flatMap(id=>Array.from({length:3},()=>[id,'block']));
let zero=null;
for(let seed=1;seed<=100&&!zero;seed++){
 const r=actual(blockers,seed);if(r.resolution==='no-voters')zero=r;
}
assert(zero);assert.equal(zero.plays.length,6);assert.equal(zero.rounds[0].ballots.length,0);
e=actual([['blue','extra'],['blue','extra'],['green','steal'],['yellow','block']],null);
assert.equal(e.plays.filter(p=>p.id==='blue'&&p.type==='extra').length,2);
const affected=e.plays.filter(p=>['steal','block'].includes(p.type));
assert.equal(new Set(affected.map(p=>p.target)).size,affected.length);
for(const id of ids){
 const weight=1+e.plays.filter(p=>p.id===id&&['extra','steal'].includes(p.type)).length-affected.filter(p=>p.target===id).length;
 assert.equal(e.rounds[0].ballots.filter(x=>x.voter===id).length,weight);
 for(const r of e.rounds.slice(1)){
  const n=r.ballots.filter(x=>x.voter===id).length;assert(n===0||n===weight);
 }
}

// SWP remains exempt even when everyone remaining is protected.
e=actual([['blue','swp'],...ids.slice(2).map(id=>[id,'idol'])],null);
assert.equal(e.method,'challenge');assert(!e.participants.includes('blue'));assert(!e.participants.includes('red'));
// Historical council in progress preserves all prior choices.
const rng=seededRandom(1),old=createTestSeason(rng,'red');delete old.councilRulesRound;
while(!old.voteSession){const p=pageVotePrompt(old);stepPage(old,rng,p?pick(p.options,rng):null);}
const before=JSON.stringify(partialCouncil(old));const migrated=decodeSave(encodeSave(old));
assert(migrated&&migrated.councilRulesRound===old.round+1);assert.equal(JSON.stringify(partialCouncil(migrated)),before);
console.log('Targeted council outcomes, actual advantages and v0.49 migration passed.');
`,context);
