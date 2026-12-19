// Survivor Simulator v0.53: adaptive advantage spending for custom seasons.
'use strict';

const TEST_CAST = Object.freeze([
  ['Red', '#D94444'], ['Blue', '#3975D0'], ['Green', '#449954'],
  ['Yellow', '#E4C63E'], ['Orange', '#E68B37'], ['Purple', '#9051B7'],
  ['Pink', '#E27FA8'], ['Cyan', '#43BFCB'], ['Lime', '#A2CC42'],
  ['Brown', '#885A3D'], ['Black', '#292929'], ['White', '#EEEEEE'],
  ['Teal','#008B80'], ['Navy','#203D79'], ['Maroon','#842F48'],
  ['Gray','#84888C'], ['Magenta','#C72A91'], ['Peach','#F3B194'],
  ['Coral','#F06455'], ['Salmon','#FA8072'], ['Crimson','#B91D47'],
  ['Scarlet','#FF351F'], ['Burgundy','#641D38'], ['Rose','#C94F78'],
  ['Fuchsia','#E42CD0'], ['Lavender','#B9A0DF'], ['Lilac','#CD8BC5'],
  ['Violet','#7434DE'], ['Indigo','#483092'], ['Plum','#693E75'],
  ['Sky','#77B7EF'], ['Azure','#0085F5'], ['Turquoise','#36D5AE'],
  ['Mint','#A8EAC4'], ['Emerald','#008E52'], ['Forest','#245C35'],
  ['Olive','#798A38'], ['Chartreuse','#BDEB18'], ['Gold','#D5A400'],
  ['Amber','#FFBF25'], ['Mustard','#AB861E'], ['Cream','#FFF0B4'],
  ['Tan','#C8A77D'], ['Beige','#DCD4B6'], ['Copper','#B56C39'],
  ['Chocolate','#573729'], ['Slate','#536778'], ['Silver','#B9C4CC'],
  ['Aqua','#00E5D4'], ['Apricot','#FFC58A'], ['Brick','#A83D32'], ['Cerise','#D62975'],
  ['Cobalt','#234FC4'], ['Grape','#69409C'], ['Ivory','#FFFDF2'], ['Jade','#47B58B'],
  ['Khaki','#C4B57A'], ['Mauve','#B6819D'], ['Ochre','#B87318'], ['Sage','#91A88C']
].map(([name, color]) => Object.freeze({ id: name.toLowerCase(), name, color })));


const LEGACY_RULES=Object.freeze({castSize:12,tribes:2,mergeAt:8,swapAt:Object.freeze([]),swapTribes:2,finalists:2,juryStartsAt:9});
const PREVIOUS_RULES=Object.freeze({castSize:18,tribes:3,mergeAt:11,swapAt:Object.freeze([14]),swapTribes:2,finalists:2,juryStartsAt:9});
const RULES=Object.freeze({castSize:48,tribes:3,mergeAt:15,swapAt:Object.freeze([42,36,30,24,18]),swapTribes:3,finalists:2,juryStartsAt:9});
const rulesFor=s=>s.customRules?{...s.customRules,tribes:s.customRules.tribeSizes.length,swapAt:s.customRules.swaps.map(x=>x.at)}:s.format===3?RULES:s.format===2?PREVIOUS_RULES:LEGACY_RULES;
const SWAP_MAX=6;
const balancedSizes=(n,k)=>Array.from({length:k},(_,i)=>Math.floor(n/k)+Number(i<n%k));
const startingSizes=s=>s.customRules?.tribeSizes||Array(rulesFor(s).tribes).fill(rulesFor(s).castSize/rulesFor(s).tribes);
const swapCount=(s,n)=>s.customRules?s.customRules.swaps.find(x=>x.at===n)?.tribes:rulesFor(s).swapTribes;
const initialMerged=s=>!!s.customRules&&s.customRules.tribeSizes.length===1;
const ADVANTAGE_DEFAULTS=Object.freeze({idol:3,extra:2,steal:2,block:2,coin:1,swp:1,bank:1});
const SOCIAL_DEFAULTS=Object.freeze({ai:40,player:42,abandon:10,expand:10});
function defaultCustomRules(){
  return {castSize:48,tribeSizes:[16,16,16],mergeAt:15,finalists:2,juryStartsAt:9,
    swaps:[42,36,30,24,18].map(at=>({at,tribes:3})),advantages:{...ADVANTAGE_DEFAULTS},mergeMultiplier:2,social:{...SOCIAL_DEFAULTS}};
}
function validCustomRules(c){
  const integer=(n,min,max)=>Number.isInteger(n)&&n>=min&&n<=max;
  if(!c||!integer(c.castSize,6,TEST_CAST.length)||!integer(c.finalists,2,Math.min(6,c.castSize-2))||
    !integer(c.juryStartsAt,c.finalists+1,c.castSize)||!Array.isArray(c.tribeSizes)||!integer(c.tribeSizes.length,1,SWAP_MAX)||
    !c.tribeSizes.every(n=>integer(n,2,c.castSize))||c.tribeSizes.reduce((a,b)=>a+b,0)!==c.castSize||
    !Array.isArray(c.swaps)||!integer(c.mergeMultiplier,1,3))return false;
  if(c.tribeSizes.length===1){if(c.mergeAt!==c.castSize||c.swaps.length)return false;}
  else if(!integer(c.mergeAt,Math.max(5,c.finalists+1,c.tribeSizes.length),c.castSize-1))return false;
  if(!c.swaps.every((x,i)=>x&&integer(x.at,c.mergeAt+1,c.castSize-1)&&integer(x.tribes,2,Math.min(SWAP_MAX,c.mergeAt,Math.floor(x.at/2)))&&(!i||c.swaps[i-1].at>x.at)))return false;
  return Object.keys(ADVANTAGE_DEFAULTS).every(k=>integer(c.advantages?.[k],0,20))&&Object.keys(SOCIAL_DEFAULTS).every(k=>integer(c.social?.[k],0,100));
}
function randomSwapRounds(c,tribes=null){
  if(c.tribeSizes.length===1)return [];
  return Array.from({length:Math.max(0,c.castSize-c.mergeAt-1)},(_,i)=>c.mergeAt+1+i)
    .filter(at=>tribes===null||Number.isInteger(tribes)&&tribes>=2&&tribes<=Math.min(SWAP_MAX,c.mergeAt,Math.floor(at/2)));
}
function randomSwapSchedule(c,count,random=Math.random,tribes=null){
  const rounds=randomSwapRounds(c,tribes);
  return shuffle(rounds,random).slice(0,Math.max(0,Math.min(count,rounds.length))).sort((a,b)=>b-a)
    .map(at=>{const max=Math.min(SWAP_MAX,c.mergeAt,Math.floor(at/2));return {at,tribes:tribes===null?2+Math.floor(random()*(max-1)):tribes};});
}
const jurySize=s=>rulesFor(s).juryStartsAt-rulesFor(s).finalists;
const socialOdds=(s,key)=>(s.customRules?.social[key]??SOCIAL_DEFAULTS[key])/100;
const seasonal=s=>s.format===2||s.format===3;
const hasAlliancePage=s=>s.targetTest===true||s.reviewTest===true;
const usesTargets=(s,round=s.round)=>s.targetTest===true&&(s.targetEndRound===undefined||round<=s.targetEndRound);
const castFor=s=>TEST_CAST.slice(0,rulesFor(s).castSize);
const SEASONAL=[['Spring','#449954'],['Summer','#D5A400'],['Fall','#E68B37'],['Winter','#69B8E6']];
const EXTRA_TRIBES=[['Rain','#8655AD'],['Dawn','#D66179'],['Dusk','#317A99']];
function mergedTribeInfo(s){return {id:'merged',name:seasonal(s)?'Winter':'Merged Tribe',...(seasonal(s)?{color:SEASONAL[3][1]}:{})};}
function tribeInfo(s,i) {
  if(i===3&&!s.customRules)return mergedTribeInfo(s);
  const info=i<3?SEASONAL[i]:EXTRA_TRIBES[i-3];
  return {id:'tribe-'+(i+1),name:seasonal(s)?info[0]:'Tribe '+(i+1),...(seasonal(s)?{color:info[1]}:{})};
}
const startingTribeInfo=(s,i)=>initialMerged(s)?mergedTribeInfo(s):tribeInfo(s,i);
function nextPhase(s,remaining,merged) {
  const r=rulesFor(s);
  return remaining===r.finalists?'final':!merged&&remaining===r.mergeAt?'merge':!merged&&r.swapAt.includes(remaining)?'swap':s.allianceTest?'events':'challenge';
}
const pick = (items, random) => {
  if (!items.length) throw new Error('Empty choice');
  return items[Math.floor(random() * items.length)];
};
const shuffle = (items, random) => {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
};
const active = s => s.tribes.flatMap(t => t.members);
const byId = id => TEST_CAST.find(p => p.id === id);
function createTestSeason(random=Math.random,player=null,config=null) {
  const s={format:3,allianceTest:true,reviewTest:true,advantageTest:true,advantageUpdateRound:1,advantageExpansionRound:1,advantageRotationRound:1,advantageQuantityRound:1,advantageStrategyRound:1,councilRulesRound:1,tribes:[],initialTribes:[],merged:false,eliminated:[],jury:[],history:[],
    next:'events',round:1,immunity:null,pending:null,winner:null};
  if(config!==null){if(!validCustomRules(config))throw Error('Invalid season configuration');s.customRules=JSON.parse(JSON.stringify(config));s.advantageExpiryRound=1;s.advantageEndgameRound=1;s.advantagePressureRound=1;}
  s.merged=initialMerged(s);
  const cast=shuffle(castFor(s),random).map(p=>({...p}));
  let offset=0;s.tribes=startingSizes(s).map((size,i)=>{const members=cast.slice(offset,offset+size);offset+=size;return {...startingTribeInfo(s,i),members};});
  s.initialTribes=s.tribes.map(t=>t.members.map(p=>p.id));
  if(player!==null){if(!castFor(s).some(p=>p.id===player))throw Error('Invalid player');s.player=player;}
  return s;
}
function tally(ballots) {
  const counts = new Map();
  for (const b of ballots) counts.set(b.target, (counts.get(b.target) || 0) + 1);
  return [...counts].map(([id, votes]) => ({id, votes})).sort((a,b) => b.votes-a.votes);
}
function juryTieBreak(jury,ballots,leaders,random){
  const voter=jury.at(-1),preference=ballots.find(b=>b.voter===voter)?.target;
  return {voter,target:leaders.includes(preference)?preference:pick(leaders,random)};
}
function finalistRanking(ids,ballots,winner){
  const counts=new Map(tally(ballots).map(x=>[x.id,x.votes]));
  return [winner,...ids.filter(id=>id!==winner).sort((a,b)=>(counts.get(b)||0)-(counts.get(a)||0))];
}
function topTargets(ballots) {
  const counts = tally(ballots);
  return counts.filter(c => c.votes === counts[0]?.votes).map(c => c.id);
}
// Delay the decisive vote, without starting a contested urn with half
// (rounded up for odd urns) of its ballots all naming the same person.
function orderVotes(ballots, random = Math.random) {
  const counts = tally(ballots);
  if (!counts.length) return [];
  const winner = counts[0].id;
  const margin = counts[0].votes - (counts[1]?.votes || 0);
  const tailSize = margin > 0 ? Math.ceil(margin / 2) : 0;
  let reserved = 0;
  const prefix = [];
  for (const b of ballots) {
    if (b.target === winner && reserved < tailSize) reserved++;
    else prefix.push(b.target);
  }
  const tail = Array(reserved).fill(winner);
  const half = Math.ceil(ballots.length / 2);
  const validOpening = order => counts.length === 1 || half < 2 ||
    order.slice(0,half).some(id => id !== order[0]);
  let order;
  for (let attempt = 0; attempt < 128; attempt++) {
    order = [...shuffle(prefix,random), ...tail];
    if (validOpening(order)) return order;
  }
  // Guaranteed fallback even if a supplied random generator repeats itself.
  const opposing = order.findIndex((id,i)=>i>=half && i<prefix.length && id!==order[0]);
  if (opposing>=0) {
    const slot=Math.floor(random()*half);
    [order[slot],order[opposing]]=[order[opposing],order[slot]];
  }
  return order;
}
function makeRevealRound(label, ballots, random) {
  return {label, ballots, order:orderVotes(ballots,random)};
}
function allianceEventsAt(s,round=s.round) {
  return s.history.filter(e=>e.type==='events'&&e.round<=round);
}
function applyAllianceMembership(alliances,event) {
  for(const change of event.abandoned||[]) {
    const a=alliances.find(a=>a.number===change.number);
    a.members=a.members.filter(id=>id!==change.id);
  }
  for(const change of event.expanded||[]) {
    const a=alliances.find(a=>a.number===change.number);
    a.members.push(change.id);
  }
}
function alliancesAt(s,round=s.round) {
  const alliances=[], dissolved=new Set();
  for(const e of allianceEventsAt(s,round)) {
    for(const number of e.dissolved||[])dissolved.add(number);
    applyAllianceMembership(alliances,e);
    for(const a of e.alliances)alliances.push({...a,members:[...a.members]});
  }
  return alliances.filter(a=>!dissolved.has(a.number));
}
// Recruitment follows current tribe contact, even when an alliance spans a swap.
function allianceChangeNotices(s,round) {
  const e=eventOf(s,round,'events');if(!e)return [];
  const prior=new Map(alliancesAt(s,round-1).map(a=>[a.number,a]));
  const after=new Map(alliancesAt(s,round).map(a=>[a.number,a]));
  const present=new Set(tribesAt(s,round).flatMap(t=>t.members));
  const visible=number=>!s.player||(present.has(s.player)&&(
    prior.get(number)?.members.includes(s.player)||after.get(number)?.members.includes(s.player)));
  const name=id=>byId(id).name;
  const notes=[];
  for(const n of e.dissolved||[])if(visible(n))notes.push('Alliance '+n+' disbanded.');
  for(const c of e.abandoned||[])if(visible(c.number))notes.push((c.id===s.player?'You left':name(c.id)+' left')+' Alliance '+c.number+'.');
  for(const c of e.expanded||[])if(visible(c.number))notes.push((c.id===s.player?'You joined':name(c.id)+' joined')+' Alliance '+c.number+'.');
  // An alliance can also cease to be active after losing its penultimate member.
  const departed=s.history.find(x=>x.type==='elimination'&&x.round===round-1)?.id;
  if(departed)for(const [n,a] of prior) {
    if(!visible(n)||!after.has(n)||!a.members.includes(departed)||a.members.filter(id=>present.has(id)||id===departed).length<2)continue;
    if(a.members.filter(id=>present.has(id)).length<2)notes.push('Alliance '+n+' is no longer active after '+name(departed)+' was eliminated.');
    else notes.push(name(departed)+' was eliminated from Alliance '+n+'.');
  }
  return notes;
}
function recruitmentChoices(alliance,tribes,left) {
  return tribes.filter(t=>t.members.some(id=>alliance.members.includes(id)))
    .flatMap(t=>t.members).filter(id=>!alliance.members.includes(id)&&id!==left);
}
function sharedAlliances(voter,target,alliances) {
  return alliances.reduce((n,a)=>n+Number(a.members.includes(voter)&&a.members.includes(target)),0);
}
function voteChoices(voter,eligible,alliances) {
  const candidates=eligible.filter(id=>id!==voter);
  if(!alliances.length)return candidates;
  const min=Math.min(...candidates.map(id=>sharedAlliances(voter,id,alliances)));
  return candidates.filter(id=>sharedAlliances(voter,id,alliances)===min);
}
const ALLIANCE_LOYALTY=0.8;
// Only alliances with at least two members at this Tribal Council can coordinate.
function allianceTargetOptions(ids,immune,alliances) {
  return alliances.filter(a=>a.members.filter(id=>ids.includes(id)).length>=2)
    .map(a=>({number:a.number,members:a.members.filter(id=>ids.includes(id)),
      candidates:ids.filter(id=>id!==immune&&!a.members.includes(id))}))
    .filter(a=>a.candidates.length);
}
function planTargets(ids,immune,alliances,random) {
  return allianceTargetOptions(ids,immune,alliances)
    .map(a=>({number:a.number,members:a.members,target:pick(a.candidates,random)}));
}
function targetChoices(voter,eligible,alliances,plans) {
  const legal=new Set(eligible.filter(id=>id!==voter));
  const pool=[...new Set(plans.filter(p=>legal.has(p.target)).map(p=>p.target))];
  if(!pool.length)return {own:[],other:voteChoices(voter,eligible,alliances)};
  const own=[...new Set(plans.filter(p=>legal.has(p.target)&&p.members.includes(voter)).map(p=>p.target))];
  return {own,other:pool.filter(id=>!own.includes(id))};
}
function possibleVotes(voter,eligible,alliances,plans) {
  if(plans===null)return voteChoices(voter,eligible,alliances);
  const {own,other}=targetChoices(voter,eligible,alliances,plans);
  return [...own,...other];
}
function chooseVote(voter,eligible,alliances,plans,random) {
  if(plans===null)return pick(voteChoices(voter,eligible,alliances),random);
  const {own,other}=targetChoices(voter,eligible,alliances,plans);
  if(!own.length)return pick(other,random);
  if(!other.length)return pick(own,random);
  return pick(random()<ALLIANCE_LOYALTY?own:other,random);
}
function council(members, immune, random, alliances=[], plans=null, human=null) {
  const ids = members.map(p => p.id);
  const eligible = ids.filter(id => id !== immune);
  const rounds = [];
  const ballot=(voter,targets,a,p)=>human?.voter===voter
    ?human.choose(targets.filter(id=>id!==voter),rounds):chooseVote(voter,targets,a,p,random);
  const finish = (ballots,revotes,eliminated,method,tied=[]) =>
    ({ballots,revotes,eliminated,method,tied,rounds});
  if (ids.length === 3 && ids.includes(immune)) {
    const target = ballot(immune,eligible,alliances,plans);
    const ballots=[{voter:immune,target}];
    rounds.push(makeRevealRound('Votes',ballots,random));
    return finish(ballots,[],target,'vote');
  }
  let ballots, tied;
  const forced=ids.every(voter=>human?.voter===voter?eligible.filter(id=>id!==voter).length===1:possibleVotes(voter,eligible,alliances,plans).length===1);
  do {
    // Relax only after a forced all-way tie or 12 consecutive full ties.
    const relaxed=alliances.length>0&&rounds.length>0&&(forced||rounds.length>=12);
    ballots=ids.map(voter=>({voter,target:ballot(voter,eligible,relaxed?[]:alliances,relaxed?null:plans)}));
    const r=makeRevealRound(rounds.length?'Restarted vote':'Votes',ballots,random);
    if(relaxed)r.relaxed=true;
    rounds.push(r);
    tied=topTargets(ballots);
  } while(tied.length===eligible.length);
  if(tied.length===1) return finish(ballots,[],tied[0],'vote');
  let revotes=[], revoteNumber=0;
  while(tied.length>1) {
    const previous=tied;
    revotes=ids.filter(id=>!previous.includes(id)).map(voter=>({voter,target:ballot(voter,previous,alliances,plans)}));
    if(!revotes.length) break;
    revoteNumber++;
    rounds.push(makeRevealRound(revoteNumber===1?'Revote':'Revote '+revoteNumber,revotes,random));
    tied=topTargets(revotes);
    if(tied.length===1) return finish(ballots,revotes,tied[0],'revote');
    // A narrowed tie gets another revote. Formerly tied players can vote
    // again and draw rocks if this smaller tie stays deadlocked.
    if(tied.length===previous.length) break;
  }
  if(ids.length===4 && ids.includes(immune) && tied.length===2)
    return finish(ballots,revotes,pick(tied,random),'fire',tied);
  const rocks=eligible.filter(id=>!tied.includes(id));
  if(!rocks.length) throw new Error('No eligible rock draw participants');
  return finish(ballots,revotes,pick(rocks,random),'rocks',tied);
}
// Advantage inventories are reconstructed from recorded finds and plays; old saves
// keep their original rules. All four finds are independent, including duplicates.
const ADVANTAGES={idol:'Immunity Idol',extra:'Extra Vote',steal:'Vote Steal',block:'Vote Block',coin:'50/50 Coin',swp:'Safety Without Power',bank:'Bank Your Vote'};
const protectionPlay=p=>p.type==='idol'||p.type==='coin'&&p.success===true;
const expiration=type=>type==='idol'?5:type==='bank'?7:6;
// A custom finale ends ordinary voting earlier than the standard expiration.
// Banking requires another ordinary council after the current one.
const customDeadline=(c,type)=>Math.max(expiration(type),c.finalists+(type==='bank'?2:1));
const effectiveExpiration=(s,type,round=s.round)=>s.customRules&&s.advantageEndgameRound!==undefined&&round>=s.advantageEndgameRound?customDeadline(s.customRules,type):expiration(type);
function customDistribution(c,n,filterExpired=true){
  const multiplier=n===c.mergeAt&&c.tribeSizes.length>1?c.mergeMultiplier:1;
  const pool=Object.keys(ADVANTAGE_DEFAULTS).filter(type=>!filterExpired||n>=customDeadline(c,type)).flatMap(type=>Array(c.advantages[type]).fill(type));
  return Array.from({length:multiplier},()=>pool).flat();
}
const advantageTypesFor=(s,round=s.round)=>{
  if(s.customRules){
    const n=rulesFor(s).castSize-round+1,c=s.customRules;
    return customDistribution(c,n,s.advantageExpiryRound!==undefined&&round>=s.advantageExpiryRound);
  }
  if(s.advantageQuantityRound!==undefined&&round>=s.advantageQuantityRound){
    const pool=['idol','idol','idol','extra','extra','steal','steal','block','block','coin','swp','bank'];
    return rulesFor(s).castSize-round+1===rulesFor(s).mergeAt?[...pool,...pool]:pool;
  }
  return s.advantageRotationRound!==undefined&&round>=s.advantageRotationRound?['idol','idol','extra','steal','block','coin','swp','bank']:s.advantageExpansionRound!==undefined&&round>=s.advantageExpansionRound?['idol','idol','extra','steal','block','coin']:['idol','extra','steal','block'];
};
const advantagePhase=(s,n)=>n===rulesFor(s).castSize||rulesFor(s).swapAt.includes(n)||n===rulesFor(s).mergeAt;
function findAdvantages(s,random) {
  if(!s.advantageTest||!advantagePhase(s,active(s).length))return [];
  return s.tribes.flatMap(t=>advantageTypesFor(s).map(type=>({type,id:pick(t.members,random).id,tribe:t.id})));
}
function inventoryAt(s,round=s.round) {
  const held=[];
  for(const e of s.history) {
    if(e.round>round)break;
    if(e.type==='events')held.push(...(e.finds||[]).map(x=>({...x})));
    if(e.round===round)continue;
    if(e.type==='council')for(const p of e.plays||[]) {
      const index=held.findIndex(x=>x.id===p.id&&x.type===p.type&&(p.type!=='extra'||p.banked===undefined||!!x.banked===p.banked));
      if(index>=0){held.splice(index,1);if(p.type==='bank')held.push({id:p.id,type:'extra',banked:true});}
    }
    if(e.type==='elimination')for(let i=held.length-1;i>=0;i--)if(held[i].id===e.id)held.splice(i,1);
  }
  return held.filter(x=>rulesFor(s).castSize-round+1>=effectiveExpiration(s,x.type,round));
}
// Estimate exposure from only public tribe membership, immunity and one's own
// alliances. No incoming ballots, secret rival alliances or inventories are read.
const STRATEGY={early:.045,danger:.19,late:.37,ally:.38};
const updatedAdvantages=s=>s.advantageUpdateRound!==undefined&&s.round>=s.advantageUpdateRound;
// Encourage patience early without changing final-round urgency or removing risk.
function advantageTiming(s,remaining) {
  if(!updatedAdvantages(s))return 1;
  return remaining>=30?.60:remaining>15?.75:remaining>9?.90:1;
}
function idolFirstOrder(ballots,safe,random) {
  const invalid=ballots.filter(b=>safe.has(b.target));
  const valid=ballots.filter(b=>!safe.has(b.target));
  return [...shuffle(invalid,random).map(b=>b.target),...orderVotes(valid,random)];
}
const expandedCouncilRules=s=>s.councilRulesRound!==undefined&&s.round>=s.councilRulesRound;
const strategicAdvantages=s=>s.advantageStrategyRound!==undefined&&s.round>=s.advantageStrategyRound;
// Estimate vulnerability using only ties the decision-maker knows about.
// Even a contestant who shares alliances with everyone can be vulnerable.
function strategicDanger(id,ids,immune,known) {
  if(id===immune)return 0;
  const ties=ids.filter(t=>t!==id).map(t=>sharedAlliances(id,t,known));
  const coverage=ties.filter(n=>n>0).length/Math.max(1,ties.length);
  const max=Math.max(1,...ties);
  const strength=ties.reduce((sum,n)=>sum+n/max,0)/Math.max(1,ties.length);
  return Math.min(.95,.16+.44*(1-coverage)+.25*(1-strength));
}
// Gradually increase urgency from Final 16 rather than jumping at F9/F8.
function strategicUsage(s,remaining,type,risk,copies,bonus=0) {
  const last=effectiveExpiration(s,type);
  if(remaining===last)return 1;
  const progress=Math.max(0,Math.min(1,(16-remaining)/(16-last)));
  const stack=Math.min(.13,Math.max(0,copies-1)*.045)*progress;
  return Math.min(.92,advantageTiming(s,remaining)*(.035+.13*risk+bonus)+.34*progress+stack);
}
// Estimate replenishment and opportunities from the public season schedule,
// not opponents' private inventories or future votes. Discount future visits:
// a contestant may win immunity, be on a safe tribe, or leave the game.
function advantageSpendingContext(s,remaining){
  const c=s.customRules;
  if(!c||s.advantagePressureRound===undefined||s.round<s.advantagePressureRound)return null;
  const defaults=defaultCustomRules();
  const standardSchedule=c.castSize===defaults.castSize&&c.mergeAt===defaults.mergeAt&&
    c.tribeSizes.join()===defaults.tribeSizes.join()&&
    c.swaps.length===defaults.swaps.length&&c.swaps.every((x,i)=>x.at===defaults.swaps[i].at&&x.tribes===defaults.swaps[i].tribes);
  return Object.fromEntries(Object.keys(ADVANTAGE_DEFAULTS).map(type=>{
    const standard=standardSchedule&&c.advantages[type]===ADVANTAGE_DEFAULTS[type]&&c.mergeMultiplier===defaults.mergeMultiplier;
    let tribes=s.tribes.length,visits=0,finds=0;
    const last=effectiveExpiration(s,type);
    for(let n=remaining-1;n>=Math.max(last,remaining-6);n--){
      const swap=c.swaps.find(x=>x.at===n);
      if(n===c.mergeAt&&c.tribeSizes.length>1)tribes=1;
      else if(swap)tribes=swap.tribes;
      visits+=1/tribes;
      if(swap||n===c.mergeAt&&c.tribeSizes.length>1)
        finds+=c.advantages[type]*tribes/n*(n===c.mergeAt?c.mergeMultiplier:1);
    }
    return [type,{standard,horizon:1+.55*visits,rate:finds/Math.max(1,visits)}];
  }));
}
// Stock pressure increases both the chance of playing and the number to
// deploy. The same policy handles small and massive inventories; legal
// targets, rather than an arbitrary AI cap, bound targeted advantages.
function adaptiveSpending(context,type,copies,risk,base){
  const p=context?.[type];
  if(!p||p.standard&&copies<10||copies<1||copies<5&&p.rate<.75)return {chance:base,count:1,adaptive:false};
  const pressure=Math.max(0,(copies-1)/p.horizon+.65*p.rate-.4);
  const chance=1-(1-base)*Math.exp(-.60*pressure*(.85+.3*risk));
  const count=Math.min(copies,Math.max(1,Math.ceil(copies/p.horizon*(.7+.5*risk)+.4*p.rate)));
  return {chance,count,adaptive:true};
}
function perceivedDanger(id,ids,immune,alliances) {
  if(id===immune)return 0;
  const allies=ids.filter(other=>other!==id&&sharedAlliances(id,other,alliances)>0);
  return Math.max(0.08,1-allies.length/Math.max(1,ids.length-1));
}
function councilWithAdvantages(s,members,immune,random,alliances,human=null,strategy=STRATEGY) {
  const ids=members.map(p=>p.id), remaining=active(s).length;
  if(remaining<5)return {...council(members,immune,random,alliances,null,human),plays:[]};
  const revised=strategicAdvantages(s), expanded=expandedCouncilRules(s);
  const deadline=type=>effectiveExpiration(s,type);
  const spending=advantageSpendingContext(s,remaining),focused=new Set();
  const held=inventoryAt(s).filter(x=>ids.includes(x.id));
  const plays=[],safe=new Set(immune?[immune]:[]),weights=Object.fromEntries(ids.map(id=>[id,1])),blocked=new Set(),departed=new Set(),banked=new Set();
  const rounds=[];
  const legal=()=>ids.filter(id=>!safe.has(id));
  const ownAlliance=(id)=>alliances.filter(a=>a.members.includes(id));
  const danger=id=>revised?strategicDanger(id,ids.filter(t=>!departed.has(t)),immune,ownAlliance(id)):perceivedDanger(id,ids,immune,alliances);
  const allies=id=>ids.filter(other=>other!==id&&sharedAlliances(id,other,ownAlliance(id))>0);
  const take=(id,type,target)=>{
    let i=revised&&type==='extra'?held.findIndex(x=>x.id===id&&x.type===type&&x.banked):-1;
    if(i<0)i=held.findIndex(x=>x.id===id&&x.type===type);
    if(i<0)throw Error('Missing advantage');
    const item=held.splice(i,1)[0];
    const play={id,type,target};
    if(revised&&type==='extra')play.banked=!!item.banked;
    if(type==='coin')play.success=random()<.5;
    plays.push(play);
    if(protectionPlay(play))safe.add(target);
    if(type==='swp'){safe.add(id);departed.add(id);weights[id]=0;blocked.add(id);}
    if(type==='bank'){weights[id]--;blocked.add(id);banked.add(id);}
    if(type==='extra')weights[id]++;
    if(type==='steal'||type==='block'){weights[target]--;blocked.add(target);if(type==='steal')weights[id]++;}
  };
  const countVoters=()=>ids.filter(id=>weights[id]>0).length;
  const voteTargets=id=>ids.filter(other=>other!==id&&!departed.has(other)&&!blocked.has(other)&&(expanded||weights[other]>1||countVoters()>2));
  const has=(id,type)=>held.some(x=>x.id===id&&x.type===type);
  const copies=(id,type)=>held.filter(x=>x.id===id&&x.type===type).length;
  const hasBanked=id=>held.some(x=>x.id===id&&x.type==='extra'&&x.banked);
  const opposition=id=>{
    const candidates=voteTargets(id);
    if(!revised)return candidates.filter(t=>!allies(id).includes(t));
    if(!candidates.length)return [];
    const weakest=Math.min(...candidates.map(t=>sharedAlliances(id,t,ownAlliance(id))));
    return candidates.filter(t=>sharedAlliances(id,t,ownAlliance(id))===weakest);
  };
  const budget=(id,type,bonus=0,risk=danger(id))=>adaptiveSpending(spending,type,copies(id,type),risk,strategicUsage(s,remaining,type,risk,copies(id,type),bonus));
  const usage=(id,type,bonus=0,risk=danger(id))=>budget(id,type,bonus,risk).chance;
  const ask=(id,options,kind,details={})=>human?.voter===id?human.action(options,rounds,kind,{...details,plays:[...plays]}):null;
  const canLeave=id=>!safe.has(id)&&legal().length>1&&(expanded||countVoters()>2);
  const canBank=id=>remaining>=deadline('bank')&&!blocked.has(id)&&weights[id]===1&&(expanded||countVoters()>2);
  // Departures happen before voting powers. Keep at least one non-immune
  // contestant present for any elimination challenge; zero voters are allowed.
  if(held.some(x=>x.type==='swp'))for(const id of shuffle(ids,random)){
    if(!has(id,'swp')||!canLeave(id))continue;
    if(human?.voter===id){
      if(ask(id,['pass','swp:'+id],'voting-advantage')==='swp:'+id)take(id,'swp',id);
    }else{
      const chance=revised?usage(id,'swp'):remaining===deadline('swp')?1:Math.min(.95,advantageTiming(s,remaining)*(strategy.early+strategy.danger*danger(id)+(remaining<=9?strategy.late:0)));
      if(random()<chance)take(id,'swp',id);
    }
  }
  // Voting powers are declared before any ballots. One original vote per person
  // may be removed; bonus votes cannot be stolen.
  for(const id of shuffle(ids,random)) {
    if(departed.has(id))continue;
    const owned=held.filter(x=>x.id===id&&!['idol','coin','swp'].includes(x.type));
    if(!owned.length)continue;
    if(human?.voter===id) {
      while(true) {
        const options=['pass'];
        if(has(id,'bank')&&canBank(id))options.push('bank:'+id);
        if(has(id,'extra'))options.push('extra:'+id);
        for(const type of ['steal','block'])if(has(id,type))for(const target of voteTargets(id))options.push(type+':'+target);
        if(options.length===1)break;
        const choice=ask(id,options,'voting-advantage');if(choice==='pass')break;
        const [type,target]=choice.split(':');take(id,type,target);
        if(banked.has(id))break;
      }
      continue;
    }
    // Banking is a calculated sacrifice, not a desperation move. Save the
    // future ballot when perceived safety is high; near its deadline bank
    // more readily while well protected.
    if(has(id,'bank')&&canBank(id)){
      const risk=danger(id);
      const chance=revised?(hasBanked(id)||risk>.6||spending&&!spending.extra.standard&&copies(id,'extra')>=5?0:(remaining===deadline('bank')?.38:.13)*(1-risk)*(1-risk)+.01):(remaining===deadline('bank')?.40:.14)*(1-risk)+.015;
      if(random()<chance){take(id,'bank',id);continue;}
    }
    // Prefer saving items while comfortably allied; more urgency near expiry.
    const support=allies(id).length, close=Math.abs((support+1)-ids.length/2)<=2;
    // When extra ballots are plentiful, stealing one additional ballot is
    // less valuable. Alternate between interchangeable removal powers based
    // on their own remaining stocks, rather than always exhausting steals first.
    const blockFirst=revised&&has(id,'steal')&&has(id,'block')&&copies(id,'extra')>=5&&
      budget(id,'block').adaptive&&random()<copies(id,'block')/(copies(id,'block')+copies(id,'steal'));
    for(const type of blockFirst?['block','steal','extra']:['steal','block','extra']) {
      if(!has(id,type))continue;
      const candidates=opposition(id);
      if(type!=='extra'&&!candidates.length)continue;
      const plan=budget(id,type,(close?.08:0)+(type==='extra'&&hasBanked(id)?.32:0));
      const chance=revised?plan.chance:remaining===deadline(type)?1:Math.min(.95,advantageTiming(s,remaining)*(strategy.early+strategy.danger*danger(id)+(close?.13:0)+(remaining<=9?strategy.late:0)));
      if(random()<chance) {
        take(id,type,type==='extra'?id:pick(candidates,random));
        if(revised&&plan.adaptive&&type!=='block')focused.add(id);
        if(remaining===deadline(type)||revised&&plan.adaptive)for(let used=1;has(id,type)&&(remaining===deadline(type)||used<plan.count);used++) {
          const available=opposition(id);
          if(type!=='extra'&&!available.length)break;
          take(id,type,type==='extra'?id:pick(available,random));
        }
        else if(revised&&has(id,type)&&remaining<=15){
          const available=opposition(id);
          const additional=Math.min(.65,.06+copies(id,type)*.07+(type==='extra'&&hasBanked(id)?.30:0));
          if((type==='extra'||available.length)&&random()<additional)take(id,type,type==='extra'?id:pick(available,random));
        }
      }
    }
  }
  const cast=(targets,excluded=[],relaxed=false)=>{
    const ballots=[];
    for(const id of ids) {
      if(excluded.includes(id))continue;
      const options=targets.filter(t=>t!==id);
      if(!options.length)continue;
      const focus=human?.voter!==id&&focused.has(id)&&weights[id]>1?chooseVote(id,targets,relaxed?[]:alliances,null,random):null;
      for(let i=0;i<weights[id];i++) {
        const target=human?.voter===id?human.choose(options,rounds,[...plays],{ballotIndex:i+1,ballotCount:weights[id]}):focus??chooseVote(id,targets,relaxed?[]:alliances,null,random);
        ballots.push({voter:id,target});
      }
    }
    return ballots;
  };
  // Lock all ballots, then decide idol plays without inspecting any ballot.
  let ballots=cast(legal());
  for(const id of shuffle(ids,random)) {
    if(departed.has(id)||!has(id,'idol')&&!has(id,'coin'))continue;
    if(human?.voter===id) {
      while(legal().length>(expanded?0:1)) {
        const options=['pass'];
        if(has(id,'coin')&&!safe.has(id))options.push('coin:'+id);
        if(has(id,'idol'))options.push(...legal().map(t=>'idol:'+t));
        if(options.length===1)break;
        const choice=ask(id,options,'idol');
        if(choice==='pass')break;
        const [type,target]=choice.split(':');take(id,type,target);
      }
    } else if(legal().length>(expanded?0:1)) {
      // A coin is a one-use self-protection gamble. Try it before spending a
      // guaranteed idol, without access to the already-cast votes.
      if(has(id,'coin')&&!safe.has(id)) {
        const plan=budget(id,'coin');
        const chance=revised?plan.chance:remaining===deadline('coin')?1:Math.min(.95,advantageTiming(s,remaining)*(strategy.early+strategy.danger*danger(id)+(remaining<=9?strategy.late:0)));
        if(random()<chance) {
          take(id,'coin',id);
          if(remaining===deadline('coin')||revised&&plan.adaptive)for(let used=1;has(id,'coin')&&!safe.has(id)&&legal().length>(expanded?0:1)&&(remaining===deadline('coin')||used<plan.count);used++)take(id,'coin',id);
        }
      }
      if(!has(id,'idol')||legal().length<=(expanded?0:1))continue;
      // Self preservation first. An immune player may protect an ally; otherwise
      // occasional ally plays use the strength of their shared relationship.
      if(revised){
        const known=ownAlliance(id);
        const friends=allies(id).filter(t=>!safe.has(t)&&!departed.has(t));
        const strength=t=>sharedAlliances(id,t,known);
        const risk=t=>strategicDanger(t,ids.filter(x=>!departed.has(x)),immune,known);
        const selectAlly=()=>friends.filter(t=>!safe.has(t)).sort((a,b)=>strength(b)*(0.5+risk(b))-strength(a)*(0.5+risk(a)))[0];
        const selfSafe=safe.has(id),selfRisk=danger(id),friend=selectAlly();
        let target=selfSafe?friend:id;
        // Never give away the last idol at the deadline while vulnerable.
        // Earlier, only consider an ally play on a strong relationship when
        // self-risk is low and a second idol remains in reserve.
        if(!selfSafe&&remaining>deadline('idol')&&copies(id,'idol')>1&&friend&&selfRisk<.50&&
          strength(friend)>=2&&risk(friend)>selfRisk+.08&&random()<strategy.ally*.5)target=friend;
        const plan=budget(id,'idol',target===id?.07:0,target===id?selfRisk:target?risk(target):0);
        if(target&&!(plan.adaptive&&remaining>deadline('idol')&&legal().length===1&&target!==id)&&random()<plan.chance){
          take(id,'idol',target);
          if(remaining===deadline('idol')||plan.adaptive)for(let used=1;has(id,'idol')&&legal().length>(expanded?0:1)&&(remaining===deadline('idol')||used<plan.count);used++){
            const next=!safe.has(id)?id:selectAlly();
            if(!next||plan.adaptive&&remaining>deadline('idol')&&legal().length===1&&next!==id)break;take(id,'idol',next);
          }
          else if(!safe.has(id)&&target!==id&&has(id,'idol')&&legal().length>(expanded?0:1)&&selfRisk>.30&&random()<usage(id,'idol',.12,selfRisk))take(id,'idol',id);
        }
      }else {
      const friends=allies(id).filter(t=>!safe.has(t));
      let target=!safe.has(id)?id:null;
      if(friends.length&&(!target||random()<strategy.ally*(1-danger(id))))target=pick(friends,random);
      if(!target)continue;
      const estimatedDanger=perceivedDanger(target,ids,immune,ownAlliance(id));
      const chance=remaining===deadline('idol')?1:Math.min(.95,advantageTiming(s,remaining)*(strategy.early+strategy.danger*estimatedDanger+(remaining<=8?strategy.late:0)));
      if(random()<chance) {
        take(id,'idol',target);
        if(remaining===deadline('idol'))while(has(id,'idol')&&legal().length>(expanded?0:1)) {
          const candidates=allies(id).filter(t=>!safe.has(t));
          if(!safe.has(id))take(id,'idol',id);
          else if(candidates.length)take(id,'idol',pick(candidates,random));
          else break;
        }
      }
      }
    }
  }
  const addRound=(label,b,relaxed=false)=>{
    const r=updatedAdvantages(s)?{label,ballots:b,order:idolFirstOrder(b,safe,random)}:makeRevealRound(label,b,random);
    if(relaxed)r.relaxed=true;rounds.push(r);
  };
  const count=b=>topTargets(b.filter(x=>!safe.has(x.target)));
  addRound('Votes',ballots);
  if(expanded)return resolveExpandedCouncil({ids,immune,departed,safe,weights,ballots,rounds,plays,cast,addRound,random});
  let tied=count(ballots),revotes=[],hasRevote=false;
  const finish=(eliminated,method)=>({ballots,revotes,eliminated,method,tied:method==='rocks'||method==='fire'?tied:[],rounds,plays});
  // All votes canceled, or all vulnerable players tied: restart with immunity
  // still in effect and the original voting-power entitlements intact.
  let restarts=0;
  while(!tied.length||tied.length===legal().length&&tied.length>1) {
    if(legal().length===1)return finish(legal()[0],'vote');
    const relaxed=++restarts>=2;
    ballots=cast(legal(),[],relaxed);addRound('Restarted vote',ballots,relaxed);tied=count(ballots);
    if(revised&&tied.length===legal().length&&tied.length===2&&ids.every(id=>weights[id]===0||tied.includes(id)))
      return finish(pick(tied,random),'fire');
    if(restarts>=64){
      if(revised&&tied.length===legal().length&&tied.length>1)return finish(pick(tied,random),'fire');
      if(!revised||!tied.length)throw Error('Could not resolve full tie');
    }
  }
  if(tied.length===1)return finish(tied[0],'vote');
  while(tied.length>1) {
    const previous=tied;
    const newVotes=cast(previous,previous);
    if(!newVotes.length)break;
    revotes=newVotes;hasRevote=true;
    addRound(rounds.filter(r=>r.label.startsWith('Revote')).length?'Revote '+(rounds.filter(r=>r.label.startsWith('Revote')).length+1):'Revote',revotes);
    tied=count(revotes);
    if(tied.length===1)return finish(tied[0],'revote');
    if(tied.length===previous.length)break;
  }
  return finish(pick(legal().filter(id=>!tied.includes(id)),random),'rocks');
}

// Survey rules. Each outcome is stored in the council so the reveal, history,
// and save replay agree, including when the original ballot box is empty.
function resolveExpandedCouncil({ids,immune,departed,safe,weights,ballots,rounds,plays,cast,addRound,random}) {
  const legal=ids.filter(id=>!safe.has(id));
  const count=b=>topTargets(b.filter(x=>!safe.has(x.target)));
  let tied=count(ballots),revotes=[];
  const finish=(eliminated,method,resolution,participants=[])=>({
    ballots,revotes,eliminated,method,tied:method==='rocks'||method==='fire'?tied:[],rounds,plays,
    ...(resolution?{resolution,participants}:{}),
  });
  const resolve=(pool,method,reason)=>finish(pick(pool,random),method,reason,pool);
  if(!legal.length){
    const participants=ids.filter(id=>id!==immune&&!departed.has(id));
    return resolve(participants,'challenge','all-immune');
  }
  if(legal.length===1)
    return tied.length?finish(legal[0],'vote'):finish(legal[0],'vote','sole-vulnerable',legal);
  if(ids.every(id=>weights[id]===0))return resolve(legal,'rocks','no-voters');
  let restarts=0;
  while(!tied.length||tied.length===legal.length&&tied.length>1){
    const wasFullTie=tied.length===legal.length;
    const relaxed=++restarts>=2;
    ballots=cast(legal,[],relaxed);addRound('Restarted vote',ballots,relaxed);tied=count(ballots);
    if(wasFullTie&&tied.length===legal.length){
      if(tied.length===2&&ids.every(id=>weights[id]===0||legal.includes(id)))
        return resolve(tied,'fire','forced-two-voter-tie');
      // The required restarted vote failed to break the all-way tie. Nobody
      // outside the tie is vulnerable, so the tied players draw rocks.
      return resolve(tied,'rocks','no-eligible-rocks');
    }
    // Defensive guard for a malformed or pathological ballot generator.
    if(restarts>=64&&(!tied.length||tied.length===legal.length))
      return resolve(tied.length?tied:legal,'rocks','restart-deadlock');
  }
  if(tied.length===1)return finish(tied[0],'vote');
  while(tied.length>1){
    const previous=tied,newVotes=cast(previous,previous);
    if(!newVotes.length)break;
    revotes=newVotes;
    const n=rounds.filter(r=>r.label.startsWith('Revote')).length;
    addRound(n?'Revote '+(n+1):'Revote',revotes);tied=count(revotes);
    if(tied.length===1)return finish(tied[0],'revote');
    if(tied.length===previous.length)break;
  }
  const rocks=legal.filter(id=>!tied.includes(id));
  return rocks.length?resolve(rocks,'rocks','deadlocked-revote'):resolve(tied,'rocks','no-eligible-rocks');
}

function councilTribe(s){return s.merged?s.tribes[0]:s.tribes.find(t=>t.id===s.immunity?.losing);}
function initialVotePrompt(s) {
  if(!s.player)return null;
  if(s.next==='winner'&&s.pending?.tieBreakPending&&s.history.at(-1).revealed===revealTotal(s.history.at(-1)))
    return {options:topTargets(s.pending.ballots),previous:[],jury:true,tieBreak:true};
  if(s.next==='final'&&s.jury.includes(s.player))return {options:active(s).map(p=>p.id),previous:[],jury:true};
  if(s.next!=='council')return null;
  if(s.advantageTest)return replayPlayerCouncil(s,{seed:eventOf(s,s.round,'targets').seed,choices:[],revealed:0}).prompt;
  const tribe=councilTribe(s), immune=s.merged?s.immunity.id:null;
  if(!tribe?.members.some(p=>p.id===s.player))return null;
  if(immune&&tribe.members.length===3&&immune!==s.player)return null;
  return {options:tribe.members.map(p=>p.id).filter(id=>id!==immune&&id!==s.player),previous:[],jury:false};
}
// Replay only the current council with an independent seed. No new random
// outcomes are generated on reload, and a player can decide each legal revote.
function seededRandom(seed) {
  return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
}
function replayPlayerCouncil(s,session) {
  const tribe=councilTribe(s), immune=s.merged?s.immunity.id:null;
  let cursor=0;
  const pause={};
  let prompt=null, completedRounds=[], publicPlays=[];
  function choose(options,rounds,kind='vote',plays=[],details={}) {
    if(cursor===session.choices.length) {
      completedRounds=[...rounds];publicPlays=[...plays];
      prompt={options,kind,plays:publicPlays,...details,previous:rounds.map(r=>({label:r.label,totals:tally(r.ballots)})),jury:false};throw pause;
    }
    const chosen=session.choices[cursor++];
    if(!options.includes(chosen))throw Error('Illegal player choice');
    return chosen;
  }
  const human=s.player?{voter:s.player,choose:(options,rounds,plays,details)=>choose(options,rounds,'vote',plays,details),
    action:(options,rounds,kind,details)=>choose(options,rounds,kind,details.plays)}:null;
  try {
    const result=s.advantageTest?councilWithAdvantages(s,tribe.members,immune,seededRandom(session.seed),alliancesAt(s),human):council(tribe.members,immune,seededRandom(session.seed),alliancesAt(s),usesTargets(s)?eventOf(s,s.round,'targets').plans:null,human);
    if(cursor!==session.choices.length)throw Error('Extra player ballots');
    return {result,prompt:null};
  } catch(e) {
    if(e!==pause)throw e;
    return {result:null,prompt,rounds:completedRounds,plays:publicPlays};
  }
}
function partialCouncil(s) {
  if(!s.voteSession)return null;
  const replay=replayPlayerCouncil(s,s.voteSession);
  return {tribe:councilTribe(s).name,rounds:replay.rounds,plays:replay.plays,revealed:s.voteSession.revealed||0,prompt:replay.prompt};
}
function votePrompt(s) {
  if(!s.voteSession)return initialVotePrompt(s);
  const partial=partialCouncil(s);
  return partial.revealed===revealTotal(partial)?partial.prompt:null;
}
// Keep each initial vote and voting-advantage choice beside the alliance list.
// Immunity plays and revotes stay at Tribal Council.
const preVotePartial=p=>!!p?.prompt&&p.rounds.length===0&&p.prompt.kind!=='idol';
function revealTotal(e) { return e.rounds.reduce((n,r)=>n+r.order.length,0); }
function advance(s,random=Math.random,choice=null) {
  if (s.next==='elimination' || s.next==='winner') {
    const e=s.history.at(-1);
    if(e?.rounds && e.revealed<revealTotal(e)) {
      e.revealed++;
      if(e.revealed<revealTotal(e)) return {type:'reveal',round:e.round};
    }
  }
  return advanceEvent(s,random,choice);
}
function advanceEvent(s, random = Math.random,choice=null) {
  if (s.next === 'complete') return null;
  let event;
  const round = s.round;
  switch(s.next) {
    case 'events': {
      let number=allianceEventsAt(s).reduce((n,e)=>n+e.alliances.length,0);
      const living=new Set(active(s).map(p=>p.id));
      const existing=alliancesAt(s).filter(a=>a.members.filter(id=>living.has(id)).length>=2);
      // Established alliances no longer disband spontaneously. Past dissolution records remain valid.
      const dissolved=[];
      const remaining=existing;
      const abandoned=[], expanded=[];
      // First, independently roll surviving alliances for one departure.
      for(const a of remaining) {
        const candidates=a.members.filter(id=>living.has(id)&&id!==s.player);
        if(candidates.length&&random()<socialOdds(s,'abandon')) {
          const id=pick(candidates,random);
          abandoned.push({number:a.number,id});
          a.members=a.members.filter(member=>member!==id);
        }
      }
      // Then recruit one eligible nonmember. A same-episode departure cannot rejoin.
      const tribes=s.tribes.map(t=>({members:t.members.map(p=>p.id)}));
      for(const a of remaining) {
        if(a.members.filter(id=>living.has(id)).length<2)continue;
        const left=abandoned.find(x=>x.number===a.number)?.id;
        const candidates=recruitmentChoices(a,tribes,left);
        if(candidates.length&&random()<socialOdds(s,'expand'))expanded.push({number:a.number,id:pick(candidates,random)});
      }
      const alliances=[];
      for(const tribe of s.tribes) {
        const members=tribe.members.filter(p=>random()<(p.id===s.player?socialOdds(s,'player'):socialOdds(s,'ai'))).map(p=>p.id);
        if(members.length>1)alliances.push({number:++number,tribe:tribe.id,members});
      }
      event={type:'events',round,alliances,dissolved,abandoned,expanded};
      if(s.advantageTest)event.finds=findAdvantages(s,random);
      s.next='challenge';
      break;
    }
    case 'challenge': {
      if (s.merged) {
        const winner = pick(active(s), random);
        s.immunity = {type:'individual', id:winner.id};
        event = {type:'challenge', round, individual:true, winner:winner.id};
      } else {
        const loser=pick(s.customRules?s.tribes.filter(t=>t.members.length>=2):s.tribes,random);
        const winners=s.tribes.filter(t=>t!==loser);
        if(seasonal(s)) {
          s.immunity={type:'tribal',ids:winners.map(t=>t.id),losing:loser.id};
          event={type:'challenge',round,individual:false,winners:winners.map(t=>t.name),losing:loser.name};
        } else {
          s.immunity={type:'tribal',id:winners[0].id,losing:loser.id};
          event={type:'challenge',round,individual:false,winner:winners[0].name,losing:loser.name};
        }
      }
      s.next = hasAlliancePage(s)?'targets':'council';
      break;
    }
    case 'targets': {
      const tribe=s.merged?s.tribes[0]:s.tribes.find(t=>t.id===s.immunity.losing);
      const immune=s.merged?s.immunity.id:null;
      event={type:'targets',round,tribe:tribe.name,plans:usesTargets(s)?planTargets(tribe.members.map(p=>p.id),immune,alliancesAt(s),random):[]};
      if(s.advantageTest)event.seed=Math.floor(random()*4294967296);
      s.next='council';
      break;
    }
    case 'council': {
      const tribe = s.merged ? s.tribes[0] : s.tribes.find(t => t.id === s.immunity.losing);
      let result, recordedChoices;
      const prompt=votePrompt(s);
      if(s.voteSession&&!prompt)return {type:'await-vote',round};
      let alreadyRead=0;
      if(prompt) {
        if(choice===null)return {type:'await-vote',round};
        if(!prompt.options.includes(choice))throw Error('Illegal player choice');
        const session=s.voteSession||{seed:s.advantageTest?eventOf(s,round,'targets').seed:Math.floor(random()*4294967296),choices:[],revealed:0};
        alreadyRead=session.revealed||0;
        session.choices.push(choice);
        const replay=replayPlayerCouncil(s,session);
        if(replay.prompt){s.voteSession=session;return {type:'await-vote',round};}
        result=replay.result;recordedChoices=session.choices;delete s.voteSession;
      } else if(s.advantageTest) {
        result=replayPlayerCouncil(s,{seed:eventOf(s,round,'targets').seed,choices:[],revealed:0}).result;
        recordedChoices=[];
      } else result=council(tribe.members,s.merged?s.immunity.id:null,random,alliancesAt(s),usesTargets(s,round)?eventOf(s,round,'targets').plans:null);
      s.pending = {...result, tribe:tribe.id};
      event = {type:'council', round, tribe:tribe.name, ...result, revealed:alreadyRead};
      if(s.advantageTest)event.choices=recordedChoices;
      s.next = 'elimination';
      break;
    }
    case 'elimination': {
      const id = s.pending.eliminated;
      const place = active(s).length;
      const tribe = s.tribes.find(t => t.id === s.pending.tribe);
      tribe.members = tribe.members.filter(p => p.id !== id);
      const juror = place <= rulesFor(s).juryStartsAt;
      s.eliminated.push({id, place, juror});
      if (juror) s.jury.push(id);
      event = {type:'elimination', round, id, place, juror};
      s.pending = null; s.immunity = null; s.round++;
      const remaining = active(s).length;
      s.next=nextPhase(s,remaining,s.merged);
      break;
    }
    case 'swap': {
      const cast=shuffle(active(s),random);
      const count=swapCount(s,cast.length),sizes=balancedSizes(cast.length,count);
      let offset=0;s.tribes=sizes.map((size,i)=>{const members=cast.slice(offset,offset+size);offset+=size;return {...tribeInfo(s,i),members};});
      s.next=s.allianceTest?'events':'challenge';
      event={type:'swap',round,tribes:s.tribes.map(t=>({id:t.id,members:t.members.map(p=>p.id)}))};
      break;
    }
    case 'merge': {
      s.tribes = [{...mergedTribeInfo(s), members:active(s)}];
      s.merged = true; s.next = s.allianceTest?'events':'challenge';
      event = {type:'merge', round, count:active(s).length};
      break;
    }
    case 'final': {
      const finalists = active(s).map(p => p.id);
      const prompt=initialVotePrompt(s);
      if(prompt&&choice===null)return {type:'await-vote',round};
      if(prompt&&!prompt.options.includes(choice))throw Error('Illegal jury ballot');
      const ballots = s.jury.map(voter => ({voter, target:voter===s.player?choice:pick(finalists, random)}));
      const leaders = topTargets(ballots);
      if(leaders.length!==1&&!s.customRules)throw new Error('Unexpected jury tie');
      const tieBreakPending=leaders.length>1&&s.player===s.jury.at(-1);
      const tieBreak=leaders.length>1&&!tieBreakPending?juryTieBreak(s.jury,ballots,leaders,random):null;
      s.pending = {winner:tieBreakPending?null:tieBreak?.target||leaders[0], ballots};
      if(tieBreak)s.pending.tieBreak=tieBreak;
      if(tieBreakPending)s.pending.tieBreakPending=true;
      event = {type:'final', round, finalists, ballots, rounds:[makeRevealRound('Jury votes',ballots,random)], revealed:0,...(tieBreak?{tieBreak}:{}),...(tieBreakPending?{tieBreakPending:true}:{})};
      s.next = 'winner';
      break;
    }
    case 'winner': {
      if(s.pending.tieBreakPending){
        if(choice===null)return {type:'await-vote',round};
        if(!topTargets(s.pending.ballots).includes(choice))throw Error('Illegal deciding jury vote');
        s.pending.winner=choice;s.pending.tieBreak={voter:s.player,target:choice};delete s.pending.tieBreakPending;
      }
      s.winner = s.pending.winner;
      const runnerUp = finalistRanking(active(s).map(p=>p.id),s.pending.ballots,s.winner)[1];
      event = {type:'winner', round, winner:s.winner, runnerUp, ballots:s.pending.ballots,...(s.pending.tieBreak?{tieBreak:s.pending.tieBreak}:{})};
      s.pending = null; s.next = 'complete';
      break;
    }
    default: throw new Error('Unknown event');
  }
  s.history.push(event);
  return event;
}

const SAVE_KEY = 'survivor-sim-season';
const SAVE_SCHEMA = 1;
function validateSeason(s) {
  if (!s || typeof s !== 'object' || typeof s.merged !== 'boolean' ||
      !Array.isArray(s.tribes) || !Array.isArray(s.eliminated) ||
      !Array.isArray(s.jury) || !Array.isArray(s.history)) return false;
  if(s.customRules!==undefined&&(s.format!==3||!validCustomRules(s.customRules)))return false;
  const r=rulesFor(s);
  if(s.format!==undefined&&!seasonal(s))return false;
  if(s.allianceTest!==undefined&&(!seasonal(s)||s.allianceTest!==true))return false;
  if(s.targetTest!==undefined&&(s.targetTest!==true||s.allianceTest!==true||s.format!==3))return false;
  if(s.reviewTest!==undefined&&(s.reviewTest!==true||s.allianceTest!==true||s.format!==3))return false;
  if(s.targetEndRound!==undefined&&(!s.targetTest||!s.reviewTest||!Number.isInteger(s.targetEndRound)||s.targetEndRound<0||s.targetEndRound>s.round))return false;
  if(s.advantageTest!==undefined&&(s.advantageTest!==true||s.format!==3||!s.reviewTest||s.targetTest))return false;
  for(const key of ['advantageExpiryRound','advantageEndgameRound','advantagePressureRound'])
    if(s[key]!==undefined&&(!s.customRules||!s.advantageTest||!Number.isInteger(s[key])||s[key]<1||s[key]>s.round+1))return false;
  if(s.councilRulesRound!==undefined&&(!s.advantageTest||!Number.isInteger(s.councilRulesRound)||s.councilRulesRound<1||s.councilRulesRound>s.round+1))return false;
  if(s.advantageStrategyRound!==undefined&&(!s.advantageTest||!Number.isInteger(s.advantageStrategyRound)||s.advantageStrategyRound<1||s.advantageStrategyRound>s.round+1))return false;
  if(s.advantageQuantityRound!==undefined&&(!s.advantageTest||!Number.isInteger(s.advantageQuantityRound)||s.advantageQuantityRound<1||s.advantageQuantityRound>s.round+1))return false;
  if(s.advantageRotationRound!==undefined&&(!s.advantageTest||!Number.isInteger(s.advantageRotationRound)||s.advantageRotationRound<1||s.advantageRotationRound>s.round+1))return false;
  if(s.advantageExpansionRound!==undefined&&(!s.advantageTest||!Number.isInteger(s.advantageExpansionRound)||s.advantageExpansionRound<1||s.advantageExpansionRound>s.round+1))return false;
  if(s.advantageUpdateRound!==undefined&&(!s.advantageTest||!Number.isInteger(s.advantageUpdateRound)||s.advantageUpdateRound<1||s.advantageUpdateRound>s.round+1))return false;
  if(s.player!==undefined&&(!hasAlliancePage(s)||!castFor(s).some(p=>p.id===s.player)))return false;
  const phases = ['events','challenge','targets','council','elimination','swap','merge','final','winner','complete'];
  if (seasonal(s)&&!Array.isArray(s.initialTribes)) return false;
  if (s.format===3&&s.allianceTest!==true)return false;
  if (s.initialTribes!==undefined && (!Array.isArray(s.initialTribes)||s.initialTribes.length!==r.tribes||s.initialTribes.some((t,i)=>!Array.isArray(t)||t.length!==startingSizes(s)[i]))) return false;
  if (s.pageIndex!==undefined && (!Number.isInteger(s.pageIndex) || s.pageIndex<0 || s.pageIndex>=pagesFor(s).length)) return false;
  if (!phases.includes(s.next) || !Number.isInteger(s.round) || s.round < 1 || s.round > r.castSize-1 ||
      s.tribes.length !== (s.merged ? 1 : (s.history.filter(e=>e?.type==='swap').at(-1)?.tribes?.length??r.tribes))) return false;
  const ids=s.merged?['merged']:Array.from({length:s.tribes.length},(_,i)=>'tribe-'+(i+1));
  if (!s.tribes.every((t,i) => t && t.id === ids[i] && typeof t.name === 'string' &&
      Array.isArray(t.members) && t.members.length && t.members.every(p => p && byId(p.id) &&
      p.name === byId(p.id).name && p.color === byId(p.id).color))) return false;
  const living = active(s).map(p=>p.id);
  const dead = s.eliminated.map(e=>e?.id);
  const castIds=new Set(castFor(s).map(p=>p.id));
  if (living.length < 2 || ![...living,...dead].every(id=>castIds.has(id)) || new Set([...living,...dead]).size !== r.castSize ||
      living.length + dead.length !== r.castSize || !dead.every(id=>byId(id))) return false;
  if (!s.eliminated.every((e,i)=>e.place === r.castSize-i && e.juror === (e.place<=r.juryStartsAt)) ||
      JSON.stringify(s.jury) !== JSON.stringify(s.eliminated.filter(e=>e.juror).map(e=>e.id)) ||
      s.round !== dead.length+1) return false;
  const validBallots = b => Array.isArray(b) && b.every(v=>v && byId(v.voter) && byId(v.target));
  const validCouncil = e => e && byId(e.eliminated) && validBallots(e.ballots) && validBallots(e.revotes) &&
      (['vote','revote','rocks','fire'].includes(e.method)||e.method==='challenge'&&e.resolution==='all-immune'&&s.advantageTest);
  if (['targets','council','elimination'].includes(s.next)) {
    const im = s.immunity;
    if (!im || (s.merged ? im.type !== 'individual' || !living.includes(im.id)
      : im.type !== 'tribal' || !ids.includes(im.losing) || (seasonal(s) ? !Array.isArray(im.ids)||JSON.stringify(im.ids)!==JSON.stringify(ids.filter(id=>id!==im.losing)) : !ids.includes(im.id)||im.id===im.losing))) return false;
  } else if (s.immunity !== null) return false;
  if (s.next === 'elimination') {
    if (!validCouncil(s.pending) || !s.tribes.find(t=>t.id===s.pending.tribe)?.members.some(p=>p.id===s.pending.eliminated) ||
        (s.merged && s.pending.eliminated===s.immunity.id)) return false;
  } else if (s.next === 'winner') {
    if (!s.pending || (!living.includes(s.pending.winner) && !(s.customRules&&s.pending.tieBreakPending&&s.pending.winner===null&&s.player===s.jury.at(-1))) || !validBallots(s.pending.ballots) ||
        s.pending.ballots.length !== jurySize(s)) return false;
  } else if (s.pending !== null) return false;
  if (s.next==='complete' ? !living.includes(s.winner) : s.winner!==null) return false;
  if (['final','winner','complete'].includes(s.next) && (living.length!==r.finalists || s.jury.length!==jurySize(s))) return false;
  if (s.next==='merge' && (s.merged || living.length!==r.mergeAt)) return false;
  if(s.next==='swap'&&(!seasonal(s)||s.merged||!r.swapAt.includes(living.length)))return false;
  if (s.next==='challenge' && living.length<=r.finalists) return false;
  const validReveal = e => {
    if (e.rounds===undefined) return e.revealed===undefined;
    if (!['council','final'].includes(e.type) || !Array.isArray(e.rounds) || !e.rounds.length ||
        !Number.isInteger(e.revealed)) return false;
    if (!e.rounds.every(r=>r && typeof r.label==='string' && validBallots(r.ballots) &&
        (r.ballots.length>0 || e.type==='council'&&s.councilRulesRound!==undefined&&e.round>=s.councilRulesRound&&r.label==='Votes') && Array.isArray(r.order) &&
        JSON.stringify([...r.order].sort())===JSON.stringify(r.ballots.map(b=>b.target).sort()))) return false;
    if(e.revealed<0 || e.revealed>revealTotal(e)) return false;
    if(e!==s.history.at(-1) && e.revealed!==revealTotal(e)) return false;
    return true;
  };
  if (!s.history.every(e=>{
    if (!e || !Number.isInteger(e.round) || !validReveal(e)) return false;
    switch(e.type) {
      case 'events': return s.allianceTest===true&&Array.isArray(e.alliances);
      case 'challenge': return typeof e.individual==='boolean' && (e.individual ? !!byId(e.winner) : (seasonal(s)?Array.isArray(e.winners):typeof e.winner==='string') && typeof e.losing==='string');
      case 'targets': return hasAlliancePage(s)&&typeof e.tribe==='string'&&Array.isArray(e.plans);
      case 'council': return validCouncil(e) && typeof e.tribe==='string';
      case 'elimination': return !!byId(e.id) && Number.isInteger(e.place) && typeof e.juror==='boolean';
      case 'swap': return seasonal(s)&&Array.isArray(e.tribes)&&e.tribes.length===swapCount(s,r.castSize-e.round+1);
      case 'merge': return e.count===r.mergeAt;
      case 'final': return validBallots(e.ballots) && e.ballots.length===jurySize(s);
      case 'winner': return !!byId(e.winner) && !!byId(e.runnerUp) && validBallots(e.ballots);
      default: return false;
    }
  })) return false;
  const expectedPrevious = {targets:'challenge',council:hasAlliancePage(s)?'targets':'challenge', elimination:'council', swap:'elimination', merge:'elimination', final:'elimination', winner:'final', complete:'winner'};
  if (expectedPrevious[s.next] && s.history.at(-1)?.type!==expectedPrevious[s.next]) return false;
  if(s.next==='challenge'&&s.history.length&&!(s.allianceTest?['events']:['elimination','swap','merge']).includes(s.history.at(-1).type))return false;
  if(!validateHistory(s))return false;
  if(s.voteSession!==undefined) {
    if(s.next!=='council'||!initialVotePrompt(s)||!s.voteSession||
      !Number.isInteger(s.voteSession.seed)||s.voteSession.seed<0||s.voteSession.seed>4294967295||
      !Array.isArray(s.voteSession.choices)||!s.voteSession.choices.length||!s.voteSession.choices.every(id=>castIds.has(id)||s.advantageTest&&typeof id==='string'&&(id==='pass'||/^(idol|extra|steal|block|coin|swp|bank):[a-z]+$/.test(id))))return false;
    if(s.advantageTest&&s.voteSession.seed!==eventOf(s,s.round,'targets').seed)return false;
    try {const partial=partialCouncil(s);if(!partial.prompt||s.voteSession.revealed!==undefined&&(!Number.isInteger(s.voteSession.revealed)||s.voteSession.revealed<0||s.voteSession.revealed>revealTotal(partial)))return false;} catch{return false;}
  }
  return true;
}
// Replay recorded events without generating any new random outcomes.
function validateHistory(s) {
  const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  const sameSet=(a,b)=>same([...a].sort(),[...b].sort());
  const r=rulesFor(s);
  const initial=originalTribes(s);
  if(initial.length!==r.tribes||initial.some((t,i)=>t.members.length!==startingSizes(s)[i])||
      !sameSet(initial.flatMap(t=>t.members),castFor(s).map(p=>p.id))) return false;
  let tribes=initial.map(t=>({...t,members:[...t.members]}));
  let round=1, phase=s.allianceTest?'events':'challenge', immunity=null, pending=null, merged=initialMerged(s),winner=null;
  const dead=[], jury=[], alliances=[], dissolved=new Set();
  let plans=null;
  const living=()=>tribes.flatMap(t=>t.members);
  const ballotsLegal=(ballots,voters,targets)=>Array.isArray(ballots)&&sameSet(ballots.map(b=>b.voter),voters)&&
    ballots.every(b=>targets.includes(b.target)&&b.voter!==b.target);
  const priorHistory=[];
  for(const e of s.history) {
    if(e.type!==phase||e.round!==round) return false;
    if(phase==='events') {
      if(!s.allianceTest||!Array.isArray(e.alliances)||e.alliances.length>tribes.length)return false;
      const ended=e.dissolved===undefined?[]:e.dissolved;
      if(!Array.isArray(ended)||new Set(ended).size!==ended.length)return false;
      const present=new Set(living());
      for(const number of ended) {
        const a=alliances.find(a=>a.number===number);
        if(!a||dissolved.has(number)||a.members.filter(id=>present.has(id)).length<2)return false;
        dissolved.add(number);
      }
      const abandoned=e.abandoned===undefined?[]:e.abandoned;
      const expanded=e.expanded===undefined?[]:e.expanded;
      if(!Array.isArray(abandoned)||!Array.isArray(expanded))return false;
      const departures=new Map(), recruited=new Set();
      for(const change of abandoned) {
        const a=alliances.find(a=>a.number===change?.number);
        if(!a||dissolved.has(a.number)||departures.has(a.number)||
          a.members.filter(id=>present.has(id)).length<2||
          !present.has(change.id)||!a.members.includes(change.id))return false;
        departures.set(a.number,change.id);
        a.members=a.members.filter(id=>id!==change.id);
      }
      for(const change of expanded) {
        const a=alliances.find(a=>a.number===change?.number);
        if(!a||dissolved.has(a.number)||recruited.has(a.number)||
          a.members.filter(id=>present.has(id)).length<2||
          !recruitmentChoices(a,tribes,departures.get(a.number)).includes(change.id))return false;
        recruited.add(a.number);
        a.members.push(change.id);
      }
      const seen=new Set();
      for(const a of e.alliances) {
        const tribe=tribes.find(t=>t.id===a?.tribe);
        if(!tribe||seen.has(a.tribe)||a.number!==alliances.length+1||!Array.isArray(a.members)||
          a.members.length<2||new Set(a.members).size!==a.members.length||!a.members.every(id=>tribe.members.includes(id)))return false;
        seen.add(a.tribe);alliances.push({...a,members:[...a.members]});
      }
      if(s.advantageTest) {
        const finds=e.finds;
        const types=advantagePhase(s,living().length)?advantageTypesFor(s,round):[];
        if(!Array.isArray(finds)||finds.length!==tribes.length*types.length)return false;
        const counts=new Map();
        for(const f of finds) {
          if(!f||!types.includes(f.type)||!tribes.find(t=>t.id===f.tribe)?.members.includes(f.id))return false;
          const key=f.tribe+':'+f.type;
          counts.set(key,(counts.get(key)||0)+1);
        }
        for(const t of tribes)for(const type of new Set(types))if(counts.get(t.id+':'+type)!==types.filter(x=>x===type).length)return false;
      }
      phase='challenge';
    } else if(phase==='challenge') {
      if(e.individual!==merged) return false;
      if(merged) {
        if(!living().includes(e.winner))return false;
        immunity={type:'individual',id:e.winner};
      } else {
        const lose=tribes.find(t=>t.name===e.losing);
        if(!lose||s.customRules&&lose.members.length<2)return false;
        const wins=tribes.filter(t=>t!==lose);
        if(seasonal(s)){
          if(!same(e.winners,wins.map(t=>t.name)))return false;
          immunity={type:'tribal',ids:wins.map(t=>t.id),losing:lose.id};
        }else{
          if(e.winner!==wins[0].name)return false;
          immunity={type:'tribal',id:wins[0].id,losing:lose.id};
        }
      }
      phase=hasAlliancePage(s)?'targets':'council';
    } else if(phase==='targets') {
      const tribe=merged?tribes[0]:tribes.find(t=>t.id===immunity.losing);
      const options=usesTargets(s,round)?allianceTargetOptions(tribe.members,merged?immunity.id:null,alliances.filter(a=>!dissolved.has(a.number))):[];
      if(e.tribe!==tribe.name||!Array.isArray(e.plans)||e.plans.length!==options.length||
        !e.plans.every((p,i)=>p&&p.number===options[i].number&&same(p.members,options[i].members)&&options[i].candidates.includes(p.target)))return false;
      if(s.advantageTest&&(!Number.isInteger(e.seed)||e.seed<0||e.seed>4294967295))return false;
      plans=usesTargets(s,round)?e.plans:null;phase='council';
    } else if(phase==='council') {
      const tribe=merged?tribes[0]:tribes.find(t=>t.id===immunity.losing);
      const ids=tribe.members, safe=merged?immunity.id:null, targets=ids.filter(id=>id!==safe);
      const currentAlliances=alliances.filter(a=>!dissolved.has(a.number));
      if(e.tribe!==tribe.name||!targets.includes(e.eliminated))return false;
      if(s.advantageTest) {
        if(!Array.isArray(e.choices)||!Array.isArray(e.plays))return false;
        const snapshot={...s,round,merged,immunity,history:priorHistory,tribes:tribes.map(t=>({...t,members:t.members.map(byId)}))};
        try {
          const replay=replayPlayerCouncil(snapshot,{seed:priorHistory.at(-1).seed,choices:e.choices,revealed:0});
          if(!replay.result||Object.keys(replay.result).some(k=>!same(replay.result[k],e[k])))return false;
        } catch {return false;}
      } else {
      const rounds=e.rounds||[{label:'Votes',ballots:e.ballots},...(e.revotes.length?[{label:'Revote',ballots:e.revotes}]:[])];
      let tied=[], first=null,lastRevote=[], hasRevote=false;
      for(let i=0;i<rounds.length;i++) {
        const r=rounds[i];
        if(i===0||r.label==='Restarted vote') {
          if(i>0&&(hasRevote||tied.length!==targets.length))return false;
          const voters=merged&&ids.length===3&&r.ballots.length===1?[safe]:ids;
          if(!ballotsLegal(r.ballots,voters,targets))return false;
          if(r.relaxed&&(!s.allianceTest||!currentAlliances.length||i===0||!(i>=12||ids.every(v=>v===s.player?targets.filter(id=>id!==v).length===1:possibleVotes(v,targets,currentAlliances,plans).length===1))))return false;
          if(s.allianceTest&&!r.relaxed&&r.ballots.some(b=>b.voter!==s.player&&!possibleVotes(b.voter,targets,currentAlliances,plans).includes(b.target)))return false;
          first=r.ballots;tied=topTargets(r.ballots);
        } else {
          if(tied.length<2||!ballotsLegal(r.ballots,ids.filter(id=>!tied.includes(id)),tied))return false;
          if(r.relaxed||s.allianceTest&&r.ballots.some(b=>b.voter!==s.player&&!possibleVotes(b.voter,tied,currentAlliances,plans).includes(b.target)))return false;
          hasRevote=true;lastRevote=r.ballots;tied=topTargets(r.ballots);
        }
      }
      if(!same(e.ballots,first)||!same(e.revotes,lastRevote))return false;
      if(e.method==='vote'||e.method==='revote') {
        if(tied.length!==1||e.eliminated!==tied[0]||(e.method==='revote')!==hasRevote)return false;
      } else {
        if(tied.length<2)return false;
        if(e.method==='rocks'&&tied.includes(e.eliminated))return false;
        if(e.method==='fire'&&!tied.includes(e.eliminated))return false;
      }
      }
      pending={...e,tribe:tribe.id};phase='elimination';
    } else if(phase==='elimination') {
      if(!pending||e.id!==pending.eliminated||e.place!==living().length||e.juror!==(e.place<=r.juryStartsAt))return false;
      const tribe=tribes.find(t=>t.id===pending.tribe);
      tribe.members=tribe.members.filter(id=>id!==e.id);
      dead.push({id:e.id,place:e.place,juror:e.juror});if(e.juror)jury.push(e.id);
      pending=null;immunity=null;plans=null;round++;
      phase=nextPhase(s,living().length,merged);
    } else if(phase==='swap') {
      if(!seasonal(s)||!r.swapAt.includes(living().length)||!Array.isArray(e.tribes)||e.tribes.length!==swapCount(s,living().length)||
        !e.tribes.every((t,i)=>t.id===tribeInfo(s,i).id&&Array.isArray(t.members)&&t.members.length===balancedSizes(living().length,swapCount(s,living().length))[i])||
        !sameSet(e.tribes.flatMap(t=>t.members),living()))return false;
      tribes=e.tribes.map((t,i)=>({...tribeInfo(s,i),members:[...t.members]}));phase=s.allianceTest?'events':'challenge';
    } else if(phase==='merge') {
      if(e.count!==r.mergeAt||living().length!==r.mergeAt)return false;
      tribes=[{...mergedTribeInfo(s),members:living()}];merged=true;phase=s.allianceTest?'events':'challenge';
    } else if(phase==='final') {
      if(!sameSet(e.finalists||[],living())||!ballotsLegal(e.ballots,jury,living())||
        (e.rounds&&(e.rounds.length!==1||!same(e.rounds[0].ballots,e.ballots))))return false;
      const leaders=topTargets(e.ballots);
      if(leaders.length>1){
        const pref=e.ballots.find(b=>b.voter===jury.at(-1))?.target;
        if(!s.customRules)return false;
        if(s.player===jury.at(-1)){
          if(e.tieBreakPending!==true||e.tieBreak!==undefined)return false;
        }else if(e.tieBreakPending!==undefined||e.tieBreak?.voter!==jury.at(-1)||!leaders.includes(e.tieBreak.target)||leaders.includes(pref)&&e.tieBreak.target!==pref)return false;
      }else if(e.tieBreak!==undefined||e.tieBreakPending!==undefined)return false;
      pending={winner:e.tieBreakPending?null:e.tieBreak?.target||leaders[0],ballots:e.ballots,...(e.tieBreak?{tieBreak:e.tieBreak}:{}),...(e.tieBreakPending?{tieBreakPending:true}:{})};phase='winner';
    } else if(phase==='winner') {
      if(pending.tieBreakPending){
        if(e.tieBreak?.voter!==s.player||!topTargets(pending.ballots).includes(e.tieBreak.target))return false;
        pending={winner:e.tieBreak.target,ballots:pending.ballots,tieBreak:e.tieBreak};
      }
      if(e.winner!==pending.winner||e.runnerUp!==finalistRanking(living(),pending.ballots,e.winner)[1]||!same(e.ballots,pending.ballots)||!same(e.tieBreak,pending.tieBreak))return false;
      winner=e.winner;pending=null;phase='complete';
    } else return false;
    priorHistory.push(e);
  }
  if(s.next!==phase||s.round!==round||s.merged!==merged||s.winner!==winner||
     !same(s.eliminated,dead)||!same(s.jury,jury)||!same(s.immunity,immunity))return false;
  if(!s.tribes.every((t,i)=>t.id===tribes[i]?.id&&t.name===tribes[i]?.name&&(!seasonal(s)||t.color===tribes[i]?.color)&&sameSet(t.members.map(p=>p.id),tribes[i].members)))return false;
  if(phase==='elimination') {
    for(const k of ['tribe','ballots','revotes','eliminated','method','tied','rounds',...(s.advantageTest?['plays','resolution','participants']:[])])
      if(!same(s.pending[k],pending[k]))return false;
  } else if(!same(s.pending,pending))return false;
  const last=s.history.at(-1);
  const base=inferredPage(s);
  const allowed=[base];
  if(last?.type==='targets'&&s.voteSession)allowed.push(base+1);
  if(last?.type==='elimination') {
    allowed.push(base+1);
    if(phase==='challenge'||phase==='events')allowed.push(base+2);
  } else if(last?.type==='winner') allowed.push(pagesFor(s).length-2,pagesFor(s).length-1);
  return s.pageIndex===undefined||allowed.includes(s.pageIndex);
}
function encodeSave(s) { return JSON.stringify({schema:SAVE_SCHEMA, season:s}); }
function decodeSave(raw) {
  if (raw===null) return null;
  try {
    const data=JSON.parse(raw);
    if (data?.schema!==SAVE_SCHEMA || !validateSeason(data.season)) return null;
    const s=data.season;
    if(!s.initialTribes) s.initialTribes=originalTribes(s).map(t=>t.members);
    if(s.voteSession) {
      if(s.voteSession.revealed===undefined)s.voteSession.revealed=0;
      s.pageIndex=inferredPage(s)+(preVotePartial(partialCouncil(s))?0:1);
    }
    // Do not change a council whose ballots or player choices are already locked.
    // Historical rounds retain their original strategy and reveal order for replay.
    if(s.advantageTest&&s.advantageUpdateRound===undefined) {
      const committed=!!s.voteSession||!!eventOf(s,s.round,'council');
      s.advantageUpdateRound=s.round+(committed?1:0);
    }
    // Existing camps keep their recorded inventory; expansion starts at the
    // next not-yet-recorded distribution phase, without adding retroactive finds.
    if(s.advantageTest&&s.advantageExpansionRound===undefined)
      s.advantageExpansionRound=s.round+(eventOf(s,s.round,'events')?1:0);
    if(s.advantageTest&&s.advantageRotationRound===undefined)
      s.advantageRotationRound=s.round+(eventOf(s,s.round,'events')?1:0);
    if(s.advantageTest&&s.advantageQuantityRound===undefined)
      s.advantageQuantityRound=s.round+(eventOf(s,s.round,'events')?1:0);
    if(s.advantageTest&&s.advantageStrategyRound===undefined){
      const committed=!!s.voteSession||!!eventOf(s,s.round,'council');
      s.advantageStrategyRound=s.round+(committed?1:0);
    }
    if(s.advantageTest&&s.councilRulesRound===undefined){
      const committed=!!s.voteSession||!!eventOf(s,s.round,'council');
      s.councilRulesRound=s.round+(committed?1:0);
    }
    // Old custom seasons keep all already-recorded finds and council choices.
    // Activate the distribution and deadline fixes at their separate safe boundaries.
    if(s.customRules&&s.advantageExpiryRound===undefined)
      s.advantageExpiryRound=s.round+(eventOf(s,s.round,'events')?1:0);
    if(s.customRules&&s.advantageEndgameRound===undefined)
      s.advantageEndgameRound=s.round+(s.voteSession||eventOf(s,s.round,'council')?1:0);
    if(s.customRules&&s.advantagePressureRound===undefined)
      s.advantagePressureRound=s.round+(s.voteSession||eventOf(s,s.round,'council')?1:0);
    return upgradeTargetSeason(s);
  } catch { return null; }
}

// Keep already-recorded votes intact, but stop creating or using targets
// in existing target-based saves from the next uncommitted council onward.
function upgradeTargetSeason(s) {
  if(!s.targetTest||s.reviewTest)return s;
  s.reviewTest=true;
  const current=eventOf(s,s.round,'targets');
  const committed=!!s.voteSession||!!eventOf(s,s.round,'council');
  s.targetEndRound=committed?s.round:s.round-1;
  if(current&&!committed)current.plans=[];
  return s;
}
function makePages(n,experiment=false,targetTest=false){return Object.freeze([
  ...Array.from({length:n},(_,i)=>(targetTest?['status','events','challenge','targets','council','votes']:experiment?['status','events','challenge','council','votes']:['status','challenge','council','votes']).map(type=>({round:i+1,type}))).flat(),
  {round:n+1,type:'final'},{round:n+1,type:'jury-votes'},{round:n+2,type:'results'}
]);}
const pageCache=new Map();
function pagesFor(s) {
  const n=rulesFor(s).castSize-rulesFor(s).finalists, experiment=s.allianceTest===true;
  const key=n+':'+experiment+':'+hasAlliancePage(s);
  if(!pageCache.has(key))pageCache.set(key,makePages(n,experiment,hasAlliancePage(s)));
  return pageCache.get(key);
}
const lastPage=s=>pagesFor(s).length-1;
const episodeLabel=(s,round)=>round<=rulesFor(s).castSize-rulesFor(s).finalists?'Episode '+round:round===rulesFor(s).castSize-rulesFor(s).finalists+1?'Finale':'Results';
const PAGE_LABELS = {status:'Tribe Status',events:'Events',challenge:'Immunity Challenge',targets:'Alliances',council:'Tribal Council',votes:'The Votes',final:'Final Tribal Council','jury-votes':'The Votes',results:'Results'};
const eventOf = (s,round,type)=>s.history.find(e=>e.round===round&&e.type===type);
function originalTribes(s) {
  if(Array.isArray(s.initialTribes)) return s.initialTribes.map((members,i)=>({...startingTribeInfo(s,i),members:[...members]}));
  // Legacy saves: use the original voting order from each tribe's first council.
  const known=['Tribe 1','Tribe 2'].map((name,i)=>{
    const first=s.history.find(e=>e.type==='council'&&e.round<=4&&e.tribe===name);
    if(first) return [...new Set((first.rounds?.[0]?.ballots||first.ballots).map(b=>b.voter))];
    if(!s.merged) return s.tribes[i].members.map(p=>p.id);
    return null;
  });
  for(let i=0;i<2;i++) if(!known[i]) {
    if(!known[1-i]) throw Error('Missing original tribes');
    // In a legacy merged save a never-voting tribe may have no original
    // ordering recorded. Recover membership and use a stable cast order.
    known[i]=castFor(s).map(p=>p.id).filter(id=>!known[1-i].includes(id));
  }
  return known.map((members,i)=>({id:'tribe-'+(i+1),name:'Tribe '+(i+1),members}));
}
function tribesAt(s,round) {
  let tribes=originalTribes(s);
  for(const e of s.history) {
    if(e.round>round)break;
    if(e.type==='elimination'&&e.round<round)
      tribes=tribes.map(t=>({...t,members:t.members.filter(id=>id!==e.id)}));
    if(e.type==='swap')tribes=e.tribes.map((t,i)=>({...tribeInfo(s,i),members:[...t.members]}));
    if(e.type==='merge')tribes=[{...mergedTribeInfo(s),members:tribes.flatMap(t=>t.members)}];
  }
  return tribes;
}
function inferredPage(s) {
  const e=s.history.at(-1);
  if(!e)return 0;
  const type={challenge:'challenge',targets:'targets',council:'council',elimination:'council',events:'events',swap:'status',merge:'status',final:'final',winner:'final'}[e.type];
  return pagesFor(s).findIndex(p=>p.round===e.round&&p.type===type);
}
function frontierOf(s) { return Number.isInteger(s.pageIndex)?s.pageIndex:inferredPage(s); }
function pageVotePrompt(s) {
  const p=pagesFor(s)[frontierOf(s)];
  return (p.type==='targets'&&s.next==='council'||p.type==='council'&&s.next==='council'&&s.voteSession||p.type==='votes'&&s.next==='final'||p.type==='final'&&s.next==='winner')?votePrompt(s):null;
}
function stepPage(s,random=Math.random,choice=null) {
  const index=frontierOf(s), pages=pagesFor(s),page=pages[index];
  s.pageIndex=index;
  if(page.type==='results') return;
  if(page.type==='council'&&s.next==='council'&&s.voteSession) {
    const partial=partialCouncil(s);
    if(partial.revealed<revealTotal(partial)){if(choice===null)s.voteSession.revealed=partial.revealed+1;return;}
    advance(s,random,choice);return;
  }
  if(page.type==='council'&&s.next==='elimination' || page.type==='final'&&s.next==='winner') {
    advance(s,random,choice);
    return;
  }
  const next=pages[index+1];
  if(next.type==='status' && ['swap','merge'].includes(s.next)) advance(s,random);
  if(next.type==='events' || next.type==='challenge' || next.type==='targets' || next.type==='council' || next.type==='final') {
    const expected=next.type;
    if(s.next!==expected) throw Error('Unexpected page transition: '+s.next+' / '+expected);
    if(advance(s,random,choice)?.type==='await-vote') {
      if(next.type==='council'&&s.voteSession&&!preVotePartial(partialCouncil(s)))s.pageIndex=index+1;
      return;
    }
  }
  s.pageIndex=index+1;
}

let season = null;
let selectedPage = 0;
const landing = document.querySelector('.landing');
const seasonScreen = document.getElementById('season-screen');
const tribeList = document.getElementById('tribe-list');
const newButton = document.getElementById('new-season');
const loadButton = document.getElementById('load-season');
const saveNotice = document.getElementById('save-notice');
const menuNotice = document.getElementById('menu-notice');
const SLOT_PREFIX=SAVE_KEY+':';
let currentKey=null, currentMeta=null;
const savedScreen=document.getElementById('saved-screen');
const savedList=document.getElementById('saved-list');
const savedNotice=document.getElementById('saved-notice');
let lastSavedRaw = null;
let saved = false;
let saveConflict = false;
const reloadButton=document.getElementById('reload-save');
const nextButton = document.getElementById('next-event');
const eventPanel = document.getElementById('event-panel');
const results = document.getElementById('season-results');
const episodeNav = document.getElementById('episode-nav');
const pageHeading = document.getElementById('page-heading');
const modeScreen=document.getElementById('mode-screen');
const colorPicker=document.getElementById('color-picker');
const playButton=document.getElementById('play-season');
const playerStatus=document.getElementById('player-status');
let pickedColor=null;
const nameOf = id => byId(id).name;
function node(tag, text, className) {
  const el = document.createElement(tag);
  if (text != null) el.textContent = text;
  if (className) el.className = className;
  return el;
}
function contestantRow(id, detail = '') {
  const person = byId(id);
  const item = node('li');
  const swatch = node('span', null, 'contestant-swatch');
  swatch.style.backgroundColor = person.color;
  swatch.setAttribute('aria-hidden','true');
  item.append(swatch, node('span', person.name));
  if (detail) item.append(node('span', detail, 'member-detail'));
  return item;
}
function votesPanel(ballots, label, plays=[]) {
  const wrap = node('div', null, 'vote-panel');
  wrap.append(node('h3', label));
  const canceled=id=>plays.some(p=>protectionPlay(p)&&p.target===id);
  const summary = tally(ballots.filter(b=>!canceled(b.target))).map(v => nameOf(v.id) + ' ' + v.votes).join(', ');
  wrap.append(node('p', summary||(ballots.length?'No valid votes':'No ballots cast'), 'vote-summary'));
  const list = node('ul', null, 'ballot-list');
  for (const b of ballots) list.append(node('li', nameOf(b.voter) + ' → ' + nameOf(b.target)+(canceled(b.target)?' (does not count)':'')));
  wrap.append(list);
  return wrap;
}
function revealPanel(e) {
  const wrap=node('div',null,'vote-reveals');
  let remaining=e.revealed;
  for(const r of e.rounds) {
    const count=Math.min(remaining,r.order.length);
    if(count<=0 && remaining<0) break;
    const panel=node('div',null,'vote-panel');
    panel.append(node('h3',r.label+' '+count+'/'+r.order.length));
    if(!r.order.length)panel.append(node('p','No ballots cast','vote-summary'));
    if(r.relaxed)panel.append(node('p','Random restart','alliance-empty'));
    if(count>0) {
      const votes=r.order.slice(0,count);
      const list=node('div',null,'read-votes');
      for(const id of votes) {
        const canceled=e.plays?.some(p=>protectionPlay(p)&&p.target===id);
        const slip=node('span',nameOf(id)+(canceled?' · Does not count':''),'vote-slip');
        slip.style.borderBottomColor=byId(id).color;
        list.append(slip);
      }
      panel.append(list,node('p',tally(votes.filter(id=>!e.plays?.some(p=>protectionPlay(p)&&p.target===id)).map(target=>({target}))).map(v=>nameOf(v.id)+' '+v.votes).join(', ')||'No valid votes','vote-summary'));
    }
    wrap.append(panel);
    remaining-=r.order.length;
    if(remaining<=0) break;
  }
  return wrap;
}

function renderNavigation() {
  const frontier=frontierOf(season);
  const allPages=pagesFor(season),current=allPages[selectedPage];
  const finalRound=rulesFor(season).castSize-rulesFor(season).finalists+2;
  const previousScroll=episodeNav.scrollTop;
  episodeNav.replaceChildren();
  for(let round=1;round<=finalRound;round++) {
    const pages=allPages.map((p,index)=>({...p,index})).filter(p=>p.round===round);
    const available=pages.filter(p=>p.index<=frontier);
    const group=node('div',null,'episode-group');
    const button=node('button',episodeLabel(season,round),'episode-button');
    button.type='button'; button.disabled=!available.length;
    if(current.round===round) button.classList.add('selected-episode');
    if(round!==finalRound) button.setAttribute('aria-expanded',String(current.round===round));
    button.addEventListener('click',()=>selectPage(available[0].index));
    group.append(button);
    if(current.round===round && round!==finalRound) {
      const sub=node('div',null,'episode-events');
      for(const p of pages) {
        const b=node('button',PAGE_LABELS[p.type],'episode-event');
        b.type='button'; b.disabled=p.index>frontier;
        if(p.index===selectedPage) b.setAttribute('aria-current','page');
        b.addEventListener('click',()=>selectPage(p.index));
        sub.append(b);
      }
      group.append(sub);
    }
    episodeNav.append(group);
  }
  episodeNav.scrollTop=previousScroll;
  const selected=episodeNav.querySelector('.selected-episode');
  if(selected&&episodeNav.scrollHeight>episodeNav.clientHeight) {
    const nav=episodeNav.getBoundingClientRect(), item=selected.getBoundingClientRect();
    if(item.top<nav.top)episodeNav.scrollTop-=nav.top-item.top;
    else if(item.bottom>nav.bottom)episodeNav.scrollTop+=item.bottom-nav.bottom;
  }
}
function selectPage(index) {
  if(!season||index<0||index>frontierOf(season)) return;
  if(index===selectedPage)return;
  selectedPage=index; renderSeason();
  window.scrollTo(0,0);
  pageHeading.focus({preventScroll:true});
}
function renderTribes(round) {
  for(const tribe of tribesAt(season,round)) {
    const section=node('section',null,'tribe');
    const heading=node('h2',tribe.name);
    if(tribe.color)heading.style.color=tribe.color;
    section.append(heading);
    const list=node('ul',null,'tribe-members cast-grid');
    for(const id of tribe.members) list.append(contestantRow(id));
    section.append(list); tribeList.append(section);
  }
}
function ordinal(n) {
  const last=n%10, tens=n%100;
  return n+(tens>=11&&tens<=13?'th':last===1?'st':last===2?'nd':last===3?'rd':'th');
}
function renderElimination(e,outcome) {
  if(!outcome) return;
  const explanations={
    'all-immune':'Everyone was protected. The individual immunity winner and contestants who left Tribal Council are exempt from the elimination challenge.',
    'no-voters':'Nobody could vote. All vulnerable contestants draw rocks.',
    'sole-vulnerable':'No valid votes remained, but only one contestant was vulnerable. They are automatically eliminated.',
    'forced-two-voter-tie':'Only two eligible voters remained and their votes could not break the tie.',
    'no-eligible-rocks':'No other vulnerable contestants can draw rocks. The tied contestants draw instead.',
    'restart-deadlock':'Repeated restarted votes could not break the deadlock. The remaining tied contestants draw rocks.',
    'deadlocked-revote':'The tie remained after the revote. The tied contestants are safe from the rock draw.',
  };
  if(explanations[e.resolution])eventPanel.append(node('p',explanations[e.resolution]));
  if(e.participants?.length&&['rocks','fire','challenge'].includes(e.method))eventPanel.append(node('p','Participants: '+e.participants.map(nameOf).join(', ')+'.'));
  if(['rocks','fire','challenge'].includes(e.method))
    eventPanel.append(node('p',({rocks:'Rock draw',fire:'Fire-making',challenge:'Elimination challenge'})[e.method]+': '+nameOf(outcome.id)+' loses.'));
  eventPanel.append(node('p',nameOf(outcome.id)+', '+ordinal(outcome.place)+' place','event-result'));
  if(outcome.juror) eventPanel.append(node('p','Joins the jury.'));
}
function renderAllianceEvents(round) {
  const e=eventOf(season,round,'events');
  const tribes=tribesAt(season,round);
  const present=new Map(tribes.flatMap(t=>t.members.map(id=>[id,t.name])));
  const visible=a=>!season.player||(present.has(season.player)&&a.members.includes(season.player));
  const history=alliancesAt(season,round).filter(a=>visible(a)&&a.members.filter(id=>present.has(id)).length>=2);
  const fresh=new Set(e.alliances.map(a=>a.number));
  eventPanel.append(node('h2','Events'));
  if(season.advantageTest) {
    const finds=(e.finds||[]).filter(f=>!season.player||f.id===season.player);
    if(finds.length) {
      const section=node('section',null,'alliance-group');
      section.append(node('h3','Advantages found'));
      const list=node('ul',null,'alliance-changes');
      for(const f of finds)list.append(node('li',(f.id===season.player?'You':nameOf(f.id))+' found '+ADVANTAGES[f.type]+'.'));
      section.append(list);eventPanel.append(section);
    }
  }
  const changes=allianceChangeNotices(season,round);
  if(changes.length) {
    const section=node('section',null,'alliance-group');
    section.append(node('h3','Alliance changes'));
    const list=node('ul',null,'alliance-changes');
    for(const change of changes)list.append(node('li',change));
    section.append(list);eventPanel.append(section);
  }
  function group(label,items) {
    const section=node('section',null,'alliance-group');
    section.append(node('h3',label));
    if(!items.length)section.append(node('p','None','alliance-empty'));
    for(const a of items) {
      const row=node('div',null,'alliance-row');
      const heading=node('div',null,'alliance-heading');
      heading.append(node('strong','Alliance '+a.number));
      const living=a.members.filter(id=>present.has(id));
      const locations=[...new Set(living.map(id=>present.get(id)))];
      heading.append(node('span',locations.join(', '),'alliance-location'));
      row.append(heading);
      const list=node('ul',null,'tribe-members alliance-members');
      for(const id of living) list.append(contestantRow(id));
      row.append(list);
      section.append(row);
    }
    eventPanel.append(section);
  }
  group('New alliances',e.alliances.filter(visible));
  group('Existing alliances',history.filter(a=>!fresh.has(a.number)));
}
function renderAllianceReview(round) {
  const e=eventOf(season,round,'targets'), tribes=tribesAt(season,round);
  const present=new Set(tribes.flatMap(t=>t.members));
  const attending=tribes.find(t=>t.name===e.tribe);
  const own=season.player?tribes.find(t=>t.members.includes(season.player)):attending;
  eventPanel.append(node('h2','Alliances'));
  if(own) {
    const section=node('section',null,'alliance-review-tribe');
    const heading=node('h3',own.name+(season.player?' · Your tribe':' · Tribal Council'));
    if(own.color)heading.style.color=own.color;
    const list=node('ul',null,'tribe-members cast-grid');
    for(const id of own.members)list.append(contestantRow(id,id===season.player?'You':''));
    section.append(heading,list);eventPanel.append(section);
  } else eventPanel.append(node('p','You are no longer in the game.','alliance-empty'));
  if(season.advantageTest&&own) {
    const held=inventoryAt(season,round).filter(f=>season.player?f.id===season.player:present.has(f.id));
    // Show the remaining inventory during a live initial-ballot session only.
    if(season.player&&season.voteSession&&round===season.round&&selectedPage===frontierOf(season)) {
      for(const play of partialCouncil(season).plays) {
        const i=held.findIndex(f=>f.id===play.id&&f.type===play.type);
        if(i>=0)held.splice(i,1);
      }
    }
    const section=node('section',null,'alliance-group');
    section.append(node('h3',season.player?'Your advantages':'Advantages in play'));
    const list=node('ul',null,'alliance-changes');
    const owners=season.player?[season.player]:[...new Set(held.map(x=>x.id))];
    for(const id of owners)for(const type of Object.keys(ADVANTAGES)) {
      const count=held.filter(x=>x.id===id&&x.type===type).length;
      if(count)list.append(node('li',(season.player?'':nameOf(id)+' · ')+ADVANTAGES[type]+' ×'+count+' (last use: Final '+effectiveExpiration(season,type,round)+')'));
    }
    if(!held.length)section.append(node('p','None','alliance-empty'));
    else section.append(list);
    eventPanel.append(section);
  }
  const alliances=alliancesAt(season,round).filter(a=>a.members.filter(id=>present.has(id)).length>=2&&
    (season.player?own&&a.members.includes(season.player):attending&&a.members.filter(id=>attending.members.includes(id)).length>=2));
  eventPanel.append(node('h3',season.player?'Your alliances':'Active alliances at Tribal Council'));
  if(!alliances.length)eventPanel.append(node('p','None','alliance-empty'));
  for(const a of alliances) {
    const section=node('section',null,'alliance-row');
    section.append(node('strong','Alliance '+a.number));
    const list=node('ul',null,'tribe-members alliance-members');
    for(const id of a.members.filter(id=>present.has(id)))list.append(contestantRow(id));
    section.append(list);eventPanel.append(section);
  }
}
function renderAdvantagePlays(plays) {
  if(!plays?.length)return;
  const section=node('section',null,'alliance-group');
  section.append(node('h3','Advantages played'));
  const list=node('ul',null,'alliance-changes');
  for(const p of plays)list.append(node('li',nameOf(p.id)+' played '+(p.type==='extra'&&p.banked?'Banked Extra Vote':ADVANTAGES[p.type])+(p.type==='coin'?(p.success?' — Safe!':' — Not Safe.') : p.type==='swp'?' — left Tribal Council safely.':p.type==='bank'?' — sacrificed their vote for a future Extra Vote.':p.type==='extra'?'.':' on '+nameOf(p.target)+'.')));
  section.append(list);eventPanel.append(section);
}
function renderPlayerVote(prompt) {
  const section=node('section',null,'player-ballot');
  const action=prompt.kind==='voting-advantage'||prompt.kind==='idol';
  section.append(node('h2',prompt.kind==='idol'?'Play an immunity advantage?':prompt.kind==='voting-advantage'?'Use a voting advantage?':prompt.tieBreak?'Cast the deciding jury vote':prompt.jury?'Cast your jury vote':prompt.previous.length?'Cast your revote':'Cast your vote'));
  if(prompt.ballotCount>1)section.append(node('p','Ballot '+prompt.ballotIndex+' of '+prompt.ballotCount));
  const grid=node('div',null,'choice-grid');
  for(const option of prompt.options) {
    const button=node('button',null,'color-choice');
    button.type='button';button.disabled=saveConflict;
    if(action) {
      const [type,id]=option.split(':');
      if(id) {const swatch=node('span',null,'contestant-swatch');swatch.style.backgroundColor=byId(id).color;button.append(swatch);}
      button.append(node('span',option==='pass'?'Do not play':ADVANTAGES[type]+(type==='coin'?' (50% immunity)':type==='swp'?' (leave Tribal Council)':type==='bank'?' (save your vote for later)':type==='extra'?'':' on '+nameOf(id))));
    } else {
      const swatch=node('span',null,'contestant-swatch');swatch.style.backgroundColor=byId(option).color;
      button.append(swatch,node('span',nameOf(option)));
      button.setAttribute('aria-label','Vote for '+nameOf(option));
    }
    button.addEventListener('click',()=>advanceFromUI(option));
    grid.append(button);
  }
  section.append(grid);eventPanel.append(section);
}
function renderSeason() {
  const p=pagesFor(season)[selectedPage], frontier=frontierOf(season);
  renderNavigation();
  pageHeading.textContent=episodeLabel(season,p.round);
  playerStatus.hidden=!season.player;
  if(season.player){const eliminated=season.eliminated.find(e=>e.id===season.player&&e.place>rulesFor(season).castSize-p.round+1);playerStatus.textContent='Playing as '+nameOf(season.player)+(eliminated?' · '+(eliminated.juror?'Jury':'Eliminated'):'');}
  eventPanel.replaceChildren(); tribeList.replaceChildren(); results.replaceChildren();
  eventPanel.hidden=p.type==='status'||p.type==='results';
  tribeList.hidden=p.type!=='status';
  results.hidden=p.type!=='results';
  if(p.type==='status') renderTribes(p.round);
  else if(p.type==='events') renderAllianceEvents(p.round);
  else if(p.type==='challenge') {
    const e=eventOf(season,p.round,'challenge');
    eventPanel.append(node('h2','Immunity Challenge'));
    const winners=e.individual?[nameOf(e.winner)]:(e.winners||[e.winner]);
    eventPanel.append(node('p',winners.join(' and ')+(winners.length>1?' win immunity.':' wins immunity.'),'event-result'));
    if(!e.individual) eventPanel.append(node('p',e.losing+' attends Tribal Council.'));
  } else if(p.type==='targets') renderAllianceReview(p.round);
  else if(p.type==='council'||p.type==='final') {
    const final=p.type==='final', e=eventOf(season,p.round,final?'final':'council')||(!final&&season.voteSession&&p.round===season.round?partialCouncil(season):null);
    const outcome=eventOf(season,p.round,final?'winner':'elimination');
    eventPanel.append(node('h2',PAGE_LABELS[p.type]));
    if(!final) {eventPanel.append(node('p',e.tribe));renderAdvantagePlays(e.plays);}
    if(e.rounds) eventPanel.append(revealPanel(e));
    else {
      const rounds=[{label:final?'Jury votes':'Votes',ballots:e.ballots},...(e.revotes?.length?[{label:'Revote',ballots:e.revotes}]:[])].map(r=>({...r,order:r.ballots.map(b=>b.target)}));
      eventPanel.append(revealPanel({rounds,revealed:rounds.reduce((n,r)=>n+r.order.length,0)}));
    }
    if(final&&outcome){if(outcome.tieBreak)eventPanel.append(node('p',nameOf(outcome.tieBreak.voter)+' casts the deciding jury vote for '+nameOf(outcome.tieBreak.target)+'.'));eventPanel.append(node('p','Winner: '+nameOf(outcome.winner),'event-result'));}
    if(!final) renderElimination(e,outcome);
  } else if(p.type==='votes'||p.type==='jury-votes') {
    const final=p.type==='jury-votes', e=eventOf(season,p.round,final?'final':'council');
    eventPanel.append(node('h2','The Votes'));
    renderAdvantagePlays(e.plays);
    const rounds=e.rounds||[{label:final?'Jury votes':'Votes',ballots:e.ballots},...(e.revotes?.length?[{label:'Revote',ballots:e.revotes}]:[])];
    for(const r of rounds) {
      if(!season.player)eventPanel.append(votesPanel(r.ballots,r.label,e.plays));
      else {const section=node('div',null,'vote-panel');section.append(node('h3',r.label),node('p',tally(r.ballots.filter(b=>!e.plays?.some(p=>protectionPlay(p)&&p.target===b.target))).map(v=>nameOf(v.id)+' '+v.votes).join(', ')||'No valid votes','vote-summary'));const own=r.ballots.filter(b=>b.voter===season.player);if(own.length)section.append(node('p','Your vote'+(own.length>1?'s':'')+': '+own.map(b=>nameOf(b.target)+(e.plays?.some(p=>protectionPlay(p)&&p.target===b.target)?' (does not count)':'')).join(', ')));eventPanel.append(section);}
    }
    if(final){const decided=eventOf(season,p.round,'winner')?.tieBreak;if(decided)eventPanel.append(node('p',nameOf(decided.voter)+' casts the deciding jury vote for '+nameOf(decided.target)+'.'));eventPanel.append(node('p','Winner: '+nameOf(season.winner),'event-result'));}
    else renderElimination(e,eventOf(season,p.round,'elimination'));
  } else {
    results.append(node('h2','Final placements'));
    const list=node('ul',null,'tribe-members');
    const final=season.history.find(e=>e.type==='final'),ranked=finalistRanking(active(season).map(p=>p.id),final.ballots,season.winner);
    const counts=new Map(tally(final.ballots).map(v=>[v.id,v.votes]));
    let place=1;ranked.forEach((id,i)=>{if(i===1||i>1&&(counts.get(id)||0)!==(counts.get(ranked[i-1])||0))place=i+1;list.append(contestantRow(id,ordinal(place)));});
    for(const e of [...season.eliminated].reverse()) list.append(contestantRow(e.id,ordinal(e.place)+(e.juror?' (Jury)':'')));
    results.append(list);
  }
  const reading=selectedPage===frontier && (p.type==='council'&&(season.next==='elimination'||season.next==='council'&&season.voteSession)||p.type==='final'&&season.next==='winner');
  const prompt=selectedPage===frontier?pageVotePrompt(season):null;
  if(prompt){if(p.type!=='council')renderAdvantagePlays(prompt.plays);renderPlayerVote(prompt);}
  nextButton.disabled=selectedPage===lastPage(season)||saveConflict||!!prompt;
  seasonScreen.classList.toggle('reading-votes',p.type==='council'||p.type==='final');
  reloadButton.hidden=!saveConflict;
  nextButton.textContent=selectedPage===lastPage(season)?'Season Complete':prompt?(prompt.kind&&prompt.kind!=='vote'?'Choose an advantage action':'Choose a vote'):reading?(p.type==='council'&&season.next==='elimination'&&season.history.at(-1).revealed===revealTotal(season.history.at(-1))?'Resolve Council':'Read Vote'):'Next';
}
function slotKey(key) { return typeof key==='string'&&(key===SAVE_KEY||key.startsWith(SLOT_PREFIX)); }
function inspectSave(key=currentKey) {
  try {
    const raw=key?localStorage.getItem(key):null;
    const state=decodeSave(raw);
    let data=null;
    try { data=JSON.parse(raw); } catch {}
    const m=data?.meta;
    const number=Number.isSafeInteger(m?.number)&&m.number>0?m.number:key===SAVE_KEY?1:null;
    const meta={number,created:Number.isFinite(m?.created)?m.created:0,updated:Number.isFinite(m?.updated)?m.updated:0};
    return {key,raw,season:state,meta,available:true};
  } catch { return {key,raw:null,season:null,meta:null,available:false}; }
}
function scanSaves() {
  try {
    const keys=[];
    for(let i=0;i<localStorage.length;i++) { const k=localStorage.key(i);if(slotKey(k))keys.push(k); }
    const entries=[...new Set(keys)].map(k=>inspectSave(k)).filter(e=>e.raw!==null);
    entries.sort((a,b)=>(b.meta?.number||0)-(a.meta?.number||0)||(b.meta?.created||0)-(a.meta?.created||0)||a.key.localeCompare(b.key));
    return {entries,available:true};
  } catch {return {entries:[],available:false};}
}
function refreshMenu() {
  const scan=scanSaves();
  loadButton.disabled=!scan.entries.length;
  menuNotice.textContent=!scan.available?'Local storage unavailable.':'';
  return scan;
}
function slotName(entry) {
  return entry.meta?.number?'Season '+entry.meta.number:'Saved season';
}
function renderSavedList() {
  const {entries,available}=refreshMenu();
  savedList.replaceChildren();
  savedNotice.textContent=!available?'Local storage unavailable.':!entries.length?'No saved seasons.':'';
  for(const entry of entries) {
    const item=node('div',null,'saved-row');
    const info=node('div',null,'saved-info');
    info.append(node('h2',slotName(entry)));
    let detail='Save unavailable';
    if(entry.season) {
      const s=entry.season, p=pagesFor(s)[frontierOf(s)];
      detail=s.next==='complete'?'Completed, winner: '+nameOf(s.winner):
        episodeLabel(s,p.round)+': '+PAGE_LABELS[p.type];
      if(s.player)detail='Playing as '+nameOf(s.player)+' · '+detail;
    }
    info.append(node('p',detail));
    const actions=node('div',null,'saved-actions');
    const open=node('button','Load','saved-open');
    open.type='button';open.disabled=!entry.season;
    open.setAttribute('aria-label','Load '+slotName(entry));
    open.addEventListener('click',()=>loadSlot(entry.key));
    const remove=node('button','Delete','saved-delete');remove.type='button';
    remove.setAttribute('aria-label','Delete '+slotName(entry));
    remove.addEventListener('click',()=>{
      if(!window.confirm('Delete '+slotName(entry)+'?'))return;
      try {
        if(localStorage.getItem(entry.key)!==entry.raw){renderSavedList();savedNotice.textContent='Season changed. Try again.';return;}
        localStorage.removeItem(entry.key);
        renderSavedList();
      } catch {savedNotice.textContent='Could not delete season.';}
    });
    actions.append(open,remove);item.append(info,actions);savedList.append(item);
  }
}
function markConflict() {
  saveConflict=true;
  nextButton.disabled=true;
  reloadButton.hidden=false;
  saveNotice.textContent='Season changed in another tab.';
}
function checkConflict() {
  if(saveConflict)return true;
  try {
    if(localStorage.getItem(currentKey)!==lastSavedRaw) {
      markConflict();return true;
    }
  } catch {}
  return false;
}
function autosave() {
  try {
    if (localStorage.getItem(currentKey) !== lastSavedRaw) {
      saved=false;markConflict();return false;
    }
    const meta={...currentMeta,updated:Date.now()};
    const raw=JSON.stringify({...JSON.parse(encodeSave(season)),meta});
    localStorage.setItem(currentKey,raw);
    currentMeta=meta;
    lastSavedRaw=raw;saved=true;saveNotice.textContent='';
    return true;
  } catch {
    saved=false;saveNotice.textContent='Autosave unavailable. Progress not saved.';
    return false;
  }
}
function openSeason() {
  selectedPage=frontierOf(season);
  renderSeason();
  landing.hidden=true;modeScreen.hidden=true;savedScreen.hidden=true;seasonScreen.hidden=false;
  window.scrollTo(0,0);
  nextButton.focus({preventScroll:true});
}
function loadSlot(key) {
  const entry=inspectSave(key);
  if(!entry.season){if(!savedScreen.hidden)renderSavedList();else saveNotice.textContent='No valid saved season available.';return;}
  currentKey=key;currentMeta=entry.meta;
  season=entry.season;saveConflict=false;lastSavedRaw=entry.raw;saved=true;saveNotice.textContent='';
  openSeason();
}
let setupDraft=defaultCustomRules(),randomSwapQuantity=3,randomSwapTribes='random';
const setupPanel=document.getElementById('season-setup'),modeChoices=document.getElementById('mode-choices');
const setupColors=['#449954','#D5A400','#E68B37','#8655AD','#D66179','#317A99'];
const clamp=(value,min,max)=>Math.min(max,Math.max(min,value));
function normalizeSetup(){
  const c=setupDraft,k=c.tribeSizes.length;
  c.finalists=clamp(c.finalists,2,Math.min(6,c.castSize-2));
  c.juryStartsAt=clamp(c.juryStartsAt,c.finalists+1,c.castSize);
  c.mergeAt=k===1?c.castSize:clamp(c.mergeAt,Math.max(5,c.finalists+1,k),c.castSize-1);
  c.swaps=k===1?[]:c.swaps.filter(x=>x.at>c.mergeAt&&x.at<c.castSize)
    .map(x=>({...x,tribes:clamp(x.tribes,2,Math.min(6,c.mergeAt,Math.floor(x.at/2)))})).sort((a,b)=>b.at-a.at);
}
function setupButton(label,act,disabled=false){
  const b=node('button',label);b.type='button';b.disabled=disabled;b.addEventListener('click',act);return b;
}
function setupSelect(label,values,value,change){
  const wrap=node('div',null,'setup-field'),lab=node('label',label),sel=node('select');
  const id='setup-'+label.toLowerCase().replace(/[^a-z0-9]+/g,'-');sel.id=id;lab.htmlFor=id;
  for(const item of values){const v=typeof item==='object'?item.value:item,opt=node('option',typeof item==='object'?item.label:String(item));opt.value=String(v);sel.append(opt);}
  sel.value=String(value);sel.addEventListener('change',()=>change(sel.value));
  wrap.append(lab,sel);return wrap;
}
function setupRange(label,value,min,max,suffix,change,disabled=false){
  const w=node('div',null,'setup-range'),lab=node('label',label),out=node('strong',value+suffix),inp=node('input');
  inp.type='range';inp.min=min;inp.max=max;inp.value=value;inp.disabled=disabled;inp.id='setup-range-'+label.toLowerCase().replace(/[^a-z0-9]+/g,'-');lab.htmlFor=inp.id;
  inp.addEventListener('input',()=>{out.textContent=inp.value+suffix;});
  inp.addEventListener('change',()=>change(Number(inp.value)));w.append(lab,out,inp);return w;
}
function renderSetup(){
  const c=setupDraft,k=c.tribeSizes.length,refresh=()=>{normalizeSetup();renderSetup();};
  const range=(lo,hi)=>Array.from({length:Math.max(0,hi-lo+1)},(_,i)=>i+lo);
  setupPanel.replaceChildren();
  const header=node('div',null,'setup-header');header.append(node('h2','Season Setup'),setupButton('Reset to default',()=>{setupDraft=defaultCustomRules();renderSetup();}));setupPanel.append(header);
  const grid=node('div',null,'setup-grid');setupPanel.append(grid);
  const card=title=>{const section=node('section',null,'setup-card');section.append(node('h3',title));grid.append(section);return section;};
  const format=card('Season format'),fields=node('div',null,'setup-fields');
  fields.append(setupSelect('Contestants',range(6,TEST_CAST.length),c.castSize,v=>{
    const n=Number(v),oldSize=c.castSize,oldJury=c.juryStartsAt-c.finalists;
    c.castSize=n;c.tribeSizes=balancedSizes(n,Math.min(k,Math.floor(n/2)));
    if(k>1&&c.mergeAt>=n)c.mergeAt=Math.max(5,Math.round(n*c.mergeAt/oldSize));
    c.juryStartsAt=c.finalists+Math.min(oldJury,n-c.finalists);refresh();
  }),setupSelect('Starting tribes',range(1,Math.min(6,Math.floor(c.castSize/2))),k,v=>{
    const n=Number(v);c.tribeSizes=balancedSizes(c.castSize,n);
    if(n===1)c.swaps=[];else if(k===1)c.mergeAt=Math.max(5,Math.floor(c.castSize/2));refresh();
  }),
  setupSelect('Finalists',range(2,Math.min(6,c.castSize-2)),c.finalists,v=>{
    const j=c.juryStartsAt-c.finalists;c.finalists=Number(v);c.juryStartsAt=c.finalists+j;refresh();
  }),
  setupSelect('Jury size',range(1,c.castSize-c.finalists),c.juryStartsAt-c.finalists,v=>{c.juryStartsAt=c.finalists+Number(v);refresh();}),
  setupSelect('Jury begins at',range(c.finalists+1,c.castSize).map(n=>({value:n,label:'Final '+n})),c.juryStartsAt,v=>{c.juryStartsAt=Number(v);refresh();}));
  format.append(fields);
  format.append(setupRange('Merge at Final',c.mergeAt,k===1?c.castSize:Math.max(5,c.finalists+1,k),k===1?c.castSize:c.castSize-1,'',v=>{c.mergeAt=v;refresh();},k===1));
  const balance=node('div',null,'setup-action-row');balance.append(node('strong','Starting tribe sizes'),setupButton('Balance sizes',()=>{c.tribeSizes=balancedSizes(c.castSize,k);renderSetup();}));format.append(balance);
  c.tribeSizes.forEach((n,i)=>{
    const r=node('div',null,'setup-tribe'),dots=node('div',null,'setup-dots'),inp=node('input');
    for(let j=0;j<Math.min(n,TEST_CAST.length);j++){const d=node('span',null,'setup-dot');d.style.backgroundColor=setupColors[i];dots.append(d);}
    inp.type='number';inp.min=2;inp.max=c.castSize;inp.value=n;inp.setAttribute('aria-label','Tribe '+(i+1)+' size');inp.disabled=k===1;
    inp.addEventListener('change',()=>{c.tribeSizes[i]=clamp(Number(inp.value)||2,2,c.castSize);renderSetup();});
    r.append(node('span','Tribe '+(i+1)),dots,inp);format.append(r);
  });
  const total=c.tribeSizes.reduce((a,b)=>a+b,0);
  format.append(node('p',total+' / '+c.castSize+' contestants assigned · Jury begins at Final '+c.juryStartsAt,total===c.castSize?'setup-note':'setup-error'));
  const swaps=card('Season timeline'),timeline=node('div',null,'setup-timeline');
  function timelineRow(at,sizes,label,merged=false){
    const r=node('div',null,'setup-timeline-row'),right=node('div'),track=node('div',null,'setup-timeline-track');
    sizes.forEach((n,i)=>{const seg=node('div',null,'setup-segment');seg.style.flex=String(n);seg.style.backgroundColor=merged?'#69B8E6':setupColors[i];track.append(seg);});
    right.append(track,node('div',label+' · '+sizes.join(' / '),'setup-timeline-desc'));r.append(node('strong','F'+at),right);timeline.append(r);
  }
  timelineRow(c.castSize,c.tribeSizes,k===1?'Starting merged tribe':'Starting tribes',k===1);
  for(const x of c.swaps)timelineRow(x.at,balancedSizes(x.at,x.tribes),'Tribe swap');
  if(k>1)timelineRow(c.mergeAt,[c.mergeAt],'Merge',true);
  swaps.append(timeline);
  if(k>1){
    const potential=range(c.mergeAt+1,c.castSize-1).filter(at=>!c.swaps.some(x=>x.at===at));
    for(const x of c.swaps){
      const r=node('div',null,'setup-swap');
      const atSelect=setupSelect('Swap at',range(c.mergeAt+1,c.castSize-1).filter(n=>n===x.at||potential.includes(n)).map(n=>({value:n,label:'Final '+n})),x.at,v=>{x.at=Number(v);refresh();});
      const cSelect=setupSelect('Tribes',range(2,Math.min(6,c.mergeAt,Math.floor(x.at/2))),x.tribes,v=>{x.tribes=Number(v);refresh();});
      // Each visible label is tied to its own select, despite repeated rows.
      atSelect.querySelector('label').htmlFor=atSelect.querySelector('select').id='swap-at-'+x.at;
      cSelect.querySelector('label').htmlFor=cSelect.querySelector('select').id='swap-tribes-'+x.at;
      const remove=setupButton('Remove',()=>{c.swaps=c.swaps.filter(o=>o!==x);renderSetup();});remove.setAttribute('aria-label','Remove swap at Final '+x.at);
      r.append(atSelect,cSelect,remove);swaps.append(r);
    }
    const row=node('div',null,'setup-action-row');
    row.append(setupButton('Add swap',()=>{const at=potential.at(-1);if(at){c.swaps.push({at,tribes:Math.min(Math.max(2,k),c.mergeAt,Math.floor(at/2))});refresh();}},!potential.length),
      setupButton('Clear swaps',()=>{c.swaps=[];renderSetup();},!c.swaps.length));swaps.append(row);
    const randomFields=node('div',null,'setup-fields'),fixed=randomSwapTribes==='random'?null:Number(randomSwapTribes);
    const max=randomSwapRounds(c,fixed).length;
    randomSwapQuantity=clamp(randomSwapQuantity,0,max);
    randomFields.append(setupSelect('Random swap count',range(0,max),randomSwapQuantity,v=>{randomSwapQuantity=Number(v);}),
      setupSelect('Random swap tribes',[{value:'random',label:'Random tribe count'},...range(2,SWAP_MAX).map(n=>({value:n,label:n+' tribes'+(randomSwapRounds(c,n).length?'':' (unavailable)')}))],randomSwapTribes,v=>{randomSwapTribes=v;renderSetup();}));
    const randomNote=fixed===null?max+' eligible pre-merge rounds.':max+' eligible pre-merge rounds for exactly '+fixed+' tribes.';
    swaps.append(randomFields,setupButton('Randomize schedule',()=>{c.swaps=randomSwapSchedule(c,randomSwapQuantity,Math.random,fixed);refresh();},max===0),node('p',randomNote+' Randomize replaces the scheduled swaps with balanced, randomly selected pre-merge rounds.','setup-note'));
  }else swaps.append(node('p','A single starting tribe begins merged. No tribe swaps are scheduled.','setup-note'));
  const advantages=card('Advantage settings');
  advantages.append(node('p','Quantity distributed per tribe at the start and after each swap. Set a quantity to zero to disable that advantage.','setup-note'));
  for(const type of Object.keys(ADVANTAGE_DEFAULTS)){
    const r=node('div',null,'setup-quantity'),minus=setupButton('−',()=>{c.advantages[type]--;renderSetup();},c.advantages[type]===0),plus=setupButton('+',()=>{c.advantages[type]++;renderSetup();},c.advantages[type]===20);
    minus.setAttribute('aria-label','Decrease '+ADVANTAGES[type]);plus.setAttribute('aria-label','Increase '+ADVANTAGES[type]);
    r.append(node('span',ADVANTAGES[type]),minus,node('strong',String(c.advantages[type])),plus);advantages.append(r);
  }
  advantages.append(node('strong','Merge advantage multiplier'));
  const multiplier=node('div',null,'setup-multiplier');
  for(const n of [1,2,3]){const b=setupButton(n+'×',()=>{c.mergeMultiplier=n;renderSetup();},k===1);b.setAttribute('aria-pressed',String(c.mergeMultiplier===n));multiplier.append(b);}
  advantages.append(multiplier);
  const per=customDistribution(c,c.castSize).length,merge=customDistribution(c,c.mergeAt).length;
  const projected=per*k+c.swaps.reduce((a,x)=>a+customDistribution(c,x.at).length*x.tribes,0)+(k===1?0:merge);
  const metrics=node('div',null,'setup-metric');
  for(const [label,value] of [['Per tribe',per],['At merge',k===1?'—':merge],['Season total',projected]]){const d=node('div');d.append(node('span',label),node('strong',String(value)));metrics.append(d);}
  advantages.append(metrics,node('p','Expired or unusable advantages are skipped. Last-use rounds account for the finale.','setup-note'));
  const social=card('Social dynamics');
  for(const [key,label] of [['ai','AI alliance membership'],['player','Player alliance membership'],['abandon','Alliance abandonment'],['expand','Alliance expansion']])
    social.append(setupRange(label,c.social[key],0,100,'%',v=>{c.social[key]=v;renderSetup();}));
  const footer=node('div',null,'setup-footer'),okay=validCustomRules(c);
  footer.append(node('span',okay?c.castSize+' contestants · '+c.finalists+' finalists · '+(c.juryStartsAt-c.finalists)+' jurors':'Adjust tribe sizes so their total matches the contestant count.',okay?'setup-note':'setup-error'),
    setupButton('Continue',()=>{if(!validCustomRules(c))return;showModeChoices();},!okay));setupPanel.append(footer);
}
function showModeChoices(){
  pickedColor=null;playButton.disabled=true;colorPicker.replaceChildren();
  for(const p of TEST_CAST.slice(0,setupDraft.castSize)){const b=node('button',null,'color-choice');b.type='button';b.setAttribute('aria-pressed','false');const sw=node('span',null,'contestant-swatch');sw.style.backgroundColor=p.color;b.append(sw,node('span',p.name));b.addEventListener('click',()=>{pickedColor=p.id;for(const x of colorPicker.children)x.setAttribute('aria-pressed',String(x===b));playButton.disabled=false;});colorPicker.append(b);}
  setupPanel.hidden=true;modeChoices.hidden=false;window.scrollTo(0,0);document.getElementById('watch-season').focus();
}
function startSeason(player=null) {
  if(!validCustomRules(setupDraft))return;
  const scan=refreshMenu();
  const number=1+Math.max(0,...scan.entries.map(e=>e.meta?.number||0));
  const now=Date.now();
  currentKey=SLOT_PREFIX+(globalThis.crypto?.randomUUID?.()||now.toString(36)+'-'+Math.random().toString(36).slice(2));
  currentMeta={number,created:now,updated:now};
  lastSavedRaw=null;saveConflict=false;season=createTestSeason(Math.random,player,setupDraft);
  autosave();openSeason();
}
newButton.addEventListener('click',()=>{
  setupDraft=defaultCustomRules();randomSwapQuantity=3;randomSwapTribes='random';renderSetup();
  landing.hidden=true;modeScreen.hidden=false;setupPanel.hidden=false;modeChoices.hidden=true;window.scrollTo(0,0);
});
document.getElementById('edit-setup').addEventListener('click',()=>{setupPanel.hidden=false;modeChoices.hidden=true;renderSetup();window.scrollTo(0,0);});
document.getElementById('mode-back').addEventListener('click',()=>{modeScreen.hidden=true;landing.hidden=false;newButton.focus();});
document.getElementById('watch-season').addEventListener('click',()=>startSeason());
playButton.addEventListener('click',()=>{if(pickedColor)startSeason(pickedColor);});
loadButton.addEventListener('click',()=>{
  renderSavedList();landing.hidden=true;seasonScreen.hidden=true;savedScreen.hidden=false;
  window.scrollTo(0,0);document.getElementById('saved-back').focus();
});
document.getElementById('saved-back').addEventListener('click',()=>{
  savedScreen.hidden=true;landing.hidden=false;refreshMenu();loadButton.focus();
});
reloadButton.addEventListener('click',()=>loadSlot(currentKey));
function advanceFromUI(choice=null) {
  if (!season || selectedPage===lastPage(season) || checkConflict()) return;
  if(selectedPage<frontierOf(season)) { if(choice===null)selectPage(selectedPage+1); return; }
  if(choice===null&&pageVotePrompt(season))return;
  const before=selectedPage;
  const previous=season;
  season=JSON.parse(JSON.stringify(season));
  stepPage(season,Math.random,choice);
  selectedPage=frontierOf(season);
  autosave();
  if(saveConflict){season=previous;selectedPage=before;saved=true;}
  renderSeason();
  if(selectedPage!==before)window.scrollTo(0,0);
}
nextButton.addEventListener('click',()=>advanceFromUI());
document.getElementById('back-home').addEventListener('click', () => {
  if (season && !saveConflict && !saved && !autosave() && !window.confirm('Leave without saving this progress?')) return;
  season = null;
  currentKey=null;currentMeta=null;lastSavedRaw=null;
  saveConflict=false;
  tribeList.replaceChildren(); eventPanel.replaceChildren(); results.replaceChildren();
  seasonScreen.hidden = true; landing.hidden = false;
  refreshMenu(); newButton.focus();
});
window.addEventListener('storage', event => {
  if(event.key!==null&&!slotKey(event.key))return;
  if(season){if(event.key===null||event.key===currentKey)checkConflict();}
  else if(!savedScreen.hidden)renderSavedList();
  else refreshMenu();
});
window.addEventListener('keydown',event=>{
  if(!season||seasonScreen.hidden||event.defaultPrevented||event.isComposing||event.altKey||event.ctrlKey||event.metaKey||event.shiftKey||(event.code!=='Space'&&event.key!==' '))return;
  const target=event.target;
  if(target?.isContentEditable||target?.closest?.('input, textarea, select, .color-choice, [contenteditable="true"]'))return;
  event.preventDefault();
  if(!event.repeat&&!nextButton.disabled)nextButton.click();
});
window.addEventListener('beforeunload', event => {
  if (season && !saved && !saveConflict) { event.preventDefault(); event.returnValue = ''; }
});
refreshMenu();

/* Keep the original working menu visible until the artwork is loaded. */
const menuArt = document.getElementById('menu-art');
if (menuArt) {
  const showMenuArt = () => {
    if (menuArt.naturalWidth > 0) menuArt.parentElement.classList.add('art-ready');
  };
  menuArt.addEventListener('load',showMenuArt);
  if (menuArt.complete) showMenuArt();
}

