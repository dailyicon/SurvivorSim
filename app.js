// Survivor Simulator v0.28 — multiple saved seasons and keyboard progression.
'use strict';

const TEST_CAST = Object.freeze([
  ['Red', '#D94444'], ['Blue', '#3975D0'], ['Green', '#449954'],
  ['Yellow', '#E4C63E'], ['Orange', '#E68B37'], ['Purple', '#9051B7'],
  ['Pink', '#E27FA8'], ['Cyan', '#43BFCB'], ['Lime', '#A2CC42'],
  ['Brown', '#885A3D'], ['Black', '#292929'], ['White', '#EEEEEE']
].map(([name, color]) => Object.freeze({ id: name.toLowerCase(), name, color })));


const RULES = Object.freeze({ mergeAt: 8, finalists: 2, juryStartsAt: 9 });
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
function createTestSeason(random = Math.random) {
  const cast = shuffle(TEST_CAST, random).map(p => ({...p}));
  return {
    tribes: [
      { id: 'tribe-1', name: 'Tribe 1', members: cast.slice(0, 6) },
      { id: 'tribe-2', name: 'Tribe 2', members: cast.slice(6) }
    ],
    initialTribes: [cast.slice(0,6).map(p=>p.id),cast.slice(6).map(p=>p.id)],
    merged: false, eliminated: [], jury: [], history: [],
    next: 'challenge', round: 1, immunity: null, pending: null, winner: null
  };
}
function tally(ballots) {
  const counts = new Map();
  for (const b of ballots) counts.set(b.target, (counts.get(b.target) || 0) + 1);
  return [...counts].map(([id, votes]) => ({id, votes})).sort((a,b) => b.votes-a.votes);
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
function council(members, immune, random) {
  const ids = members.map(p => p.id);
  const eligible = ids.filter(id => id !== immune);
  const rounds = [];
  const finish = (ballots,revotes,eliminated,method,tied=[]) =>
    ({ballots,revotes,eliminated,method,tied,rounds});
  if (ids.length === 3 && ids.includes(immune)) {
    const target = pick(eligible,random);
    const ballots=[{voter:immune,target}];
    rounds.push(makeRevealRound('Votes',ballots,random));
    return finish(ballots,[],target,'vote');
  }
  let ballots, tied;
  do {
    ballots=ids.map(voter=>({voter,target:pick(eligible.filter(id=>id!==voter),random)}));
    rounds.push(makeRevealRound(rounds.length?'Restarted vote':'Votes',ballots,random));
    tied=topTargets(ballots);
  } while(tied.length===eligible.length);
  if(tied.length===1) return finish(ballots,[],tied[0],'vote');
  let revotes=[], revoteNumber=0;
  while(tied.length>1) {
    const previous=tied;
    revotes=ids.filter(id=>!previous.includes(id)).map(voter=>({voter,target:pick(previous,random)}));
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
function revealTotal(e) { return e.rounds.reduce((n,r)=>n+r.order.length,0); }
function advance(s,random=Math.random) {
  if (s.next==='elimination' || s.next==='winner') {
    const e=s.history.at(-1);
    if(e?.rounds && e.revealed<revealTotal(e)) {
      e.revealed++;
      if(e.revealed<revealTotal(e)) return {type:'reveal',round:e.round};
    }
  }
  return advanceEvent(s,random);
}
function advanceEvent(s, random = Math.random) {
  if (s.next === 'complete') return null;
  let event;
  const round = s.round;
  switch(s.next) {
    case 'challenge': {
      if (s.merged) {
        const winner = pick(active(s), random);
        s.immunity = {type:'individual', id:winner.id};
        event = {type:'challenge', round, individual:true, winner:winner.id};
      } else {
        const winner = pick(s.tribes, random);
        const loser = s.tribes.find(t => t.id !== winner.id);
        s.immunity = {type:'tribal', id:winner.id, losing:loser.id};
        event = {type:'challenge', round, individual:false, winner:winner.name, losing:loser.name};
      }
      s.next = 'council';
      break;
    }
    case 'council': {
      const tribe = s.merged ? s.tribes[0] : s.tribes.find(t => t.id === s.immunity.losing);
      const result = council(tribe.members, s.merged ? s.immunity.id : null, random);
      s.pending = {...result, tribe:tribe.id};
      event = {type:'council', round, tribe:tribe.name, ...result, revealed:0};
      s.next = 'elimination';
      break;
    }
    case 'elimination': {
      const id = s.pending.eliminated;
      const place = active(s).length;
      const tribe = s.tribes.find(t => t.id === s.pending.tribe);
      tribe.members = tribe.members.filter(p => p.id !== id);
      const juror = place <= RULES.juryStartsAt;
      s.eliminated.push({id, place, juror});
      if (juror) s.jury.push(id);
      event = {type:'elimination', round, id, place, juror};
      s.pending = null; s.immunity = null; s.round++;
      const remaining = active(s).length;
      s.next = remaining === RULES.finalists ? 'final' : (!s.merged && remaining === RULES.mergeAt ? 'merge' : 'challenge');
      break;
    }
    case 'merge': {
      s.tribes = [{id:'merged', name:'Merged Tribe', members:active(s)}];
      s.merged = true; s.next = 'challenge';
      event = {type:'merge', round, count:active(s).length};
      break;
    }
    case 'final': {
      const finalists = active(s).map(p => p.id);
      const ballots = s.jury.map(voter => ({voter, target:pick(finalists, random)}));
      const leaders = topTargets(ballots);
      if (leaders.length !== 1) throw new Error('Unexpected jury tie');
      s.pending = {winner:leaders[0], ballots};
      event = {type:'final', round, finalists, ballots, rounds:[makeRevealRound('Jury votes',ballots,random)], revealed:0};
      s.next = 'winner';
      break;
    }
    case 'winner': {
      s.winner = s.pending.winner;
      const runnerUp = active(s).find(p => p.id !== s.winner).id;
      event = {type:'winner', round, winner:s.winner, runnerUp, ballots:s.pending.ballots};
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
  const phases = ['challenge','council','elimination','merge','final','winner','complete'];
  if (s.initialTribes!==undefined && (!Array.isArray(s.initialTribes)||s.initialTribes.length!==2||s.initialTribes.some(t=>!Array.isArray(t)||t.length!==6))) return false;
  if (s.pageIndex!==undefined && (!Number.isInteger(s.pageIndex) || s.pageIndex<0 || s.pageIndex>42)) return false;
  if (!phases.includes(s.next) || !Number.isInteger(s.round) || s.round < 1 || s.round > 11 ||
      s.tribes.length !== (s.merged ? 1 : 2)) return false;
  const ids = s.merged ? ['merged'] : ['tribe-1','tribe-2'];
  if (!s.tribes.every((t,i) => t && t.id === ids[i] && typeof t.name === 'string' &&
      Array.isArray(t.members) && t.members.length && t.members.every(p => p && byId(p.id) &&
      p.name === byId(p.id).name && p.color === byId(p.id).color))) return false;
  const living = active(s).map(p=>p.id);
  const dead = s.eliminated.map(e=>e?.id);
  if (living.length < 2 || new Set([...living,...dead]).size !== 12 ||
      living.length + dead.length !== 12 || !dead.every(id=>byId(id))) return false;
  if (!s.eliminated.every((e,i)=>e.place === 12-i && e.juror === (e.place<=9)) ||
      JSON.stringify(s.jury) !== JSON.stringify(s.eliminated.filter(e=>e.juror).map(e=>e.id)) ||
      s.round !== dead.length+1) return false;
  const validBallots = b => Array.isArray(b) && b.every(v=>v && byId(v.voter) && byId(v.target));
  const validCouncil = e => e && byId(e.eliminated) && validBallots(e.ballots) && validBallots(e.revotes) &&
      ['vote','revote','rocks','fire'].includes(e.method);
  if (['council','elimination'].includes(s.next)) {
    const im = s.immunity;
    if (!im || (s.merged ? im.type !== 'individual' || !living.includes(im.id)
      : im.type !== 'tribal' || !ids.includes(im.id) || !ids.includes(im.losing) || im.id===im.losing)) return false;
  } else if (s.immunity !== null) return false;
  if (s.next === 'elimination') {
    if (!validCouncil(s.pending) || !s.tribes.find(t=>t.id===s.pending.tribe)?.members.some(p=>p.id===s.pending.eliminated) ||
        (s.merged && s.pending.eliminated===s.immunity.id)) return false;
  } else if (s.next === 'winner') {
    if (!s.pending || !living.includes(s.pending.winner) || !validBallots(s.pending.ballots) ||
        s.pending.ballots.length !== 7) return false;
  } else if (s.pending !== null) return false;
  if (s.next==='complete' ? !living.includes(s.winner) : s.winner!==null) return false;
  if (['final','winner','complete'].includes(s.next) && (living.length!==2 || s.jury.length!==7)) return false;
  if (s.next==='merge' && (s.merged || living.length!==8)) return false;
  if (s.next==='challenge' && living.length<=2) return false;
  const validReveal = e => {
    if (e.rounds===undefined) return e.revealed===undefined;
    if (!['council','final'].includes(e.type) || !Array.isArray(e.rounds) || !e.rounds.length ||
        !Number.isInteger(e.revealed)) return false;
    if (!e.rounds.every(r=>r && typeof r.label==='string' && validBallots(r.ballots) &&
        r.ballots.length>0 && Array.isArray(r.order) &&
        JSON.stringify([...r.order].sort())===JSON.stringify(r.ballots.map(b=>b.target).sort()))) return false;
    if(e.revealed<0 || e.revealed>revealTotal(e)) return false;
    if(e!==s.history.at(-1) && e.revealed!==revealTotal(e)) return false;
    return true;
  };
  if (!s.history.every(e=>{
    if (!e || !Number.isInteger(e.round) || !validReveal(e)) return false;
    switch(e.type) {
      case 'challenge': return typeof e.individual==='boolean' && (e.individual ? !!byId(e.winner) : typeof e.winner==='string' && typeof e.losing==='string');
      case 'council': return validCouncil(e) && typeof e.tribe==='string';
      case 'elimination': return !!byId(e.id) && Number.isInteger(e.place) && typeof e.juror==='boolean';
      case 'merge': return e.count===8;
      case 'final': return validBallots(e.ballots) && e.ballots.length===7;
      case 'winner': return !!byId(e.winner) && !!byId(e.runnerUp) && validBallots(e.ballots);
      default: return false;
    }
  })) return false;
  const expectedPrevious = {council:'challenge', elimination:'council', merge:'elimination', final:'elimination', winner:'final', complete:'winner'};
  if (expectedPrevious[s.next] && s.history.at(-1)?.type!==expectedPrevious[s.next]) return false;
  if (s.next==='challenge' && s.history.length && !['elimination','merge'].includes(s.history.at(-1).type)) return false;
  return validateHistory(s);
}
// Replay recorded events without generating any new random outcomes.
function validateHistory(s) {
  const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  const sameSet=(a,b)=>same([...a].sort(),[...b].sort());
  const initial=originalTribes(s);
  if(initial.length!==2||initial.some(t=>t.members.length!==6)||
      !sameSet(initial.flatMap(t=>t.members),TEST_CAST.map(p=>p.id))) return false;
  let tribes=initial.map(t=>({...t,members:[...t.members]}));
  let round=1, phase='challenge', immunity=null, pending=null, merged=false,winner=null;
  const dead=[], jury=[];
  const living=()=>tribes.flatMap(t=>t.members);
  const ballotsLegal=(ballots,voters,targets)=>Array.isArray(ballots)&&sameSet(ballots.map(b=>b.voter),voters)&&
    ballots.every(b=>targets.includes(b.target)&&b.voter!==b.target);
  for(const e of s.history) {
    if(e.type!==phase||e.round!==round) return false;
    if(phase==='challenge') {
      if(e.individual!==merged) return false;
      if(merged) {
        if(!living().includes(e.winner))return false;
        immunity={type:'individual',id:e.winner};
      } else {
        const win=tribes.find(t=>t.name===e.winner),lose=tribes.find(t=>t.name===e.losing);
        if(!win||!lose||win===lose)return false;
        immunity={type:'tribal',id:win.id,losing:lose.id};
      }
      phase='council';
    } else if(phase==='council') {
      const tribe=merged?tribes[0]:tribes.find(t=>t.id===immunity.losing);
      const ids=tribe.members, safe=merged?immunity.id:null, targets=ids.filter(id=>id!==safe);
      if(e.tribe!==tribe.name||!targets.includes(e.eliminated))return false;
      const rounds=e.rounds||[{label:'Votes',ballots:e.ballots},...(e.revotes.length?[{label:'Revote',ballots:e.revotes}]:[])];
      let tied=[], first=null,lastRevote=[], hasRevote=false;
      for(let i=0;i<rounds.length;i++) {
        const r=rounds[i];
        if(i===0||r.label==='Restarted vote') {
          if(i>0&&(hasRevote||tied.length!==targets.length))return false;
          const voters=merged&&ids.length===3&&r.ballots.length===1?[safe]:ids;
          if(!ballotsLegal(r.ballots,voters,targets))return false;
          first=r.ballots;tied=topTargets(r.ballots);
        } else {
          if(tied.length<2||!ballotsLegal(r.ballots,ids.filter(id=>!tied.includes(id)),tied))return false;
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
      pending={...e,tribe:tribe.id};phase='elimination';
    } else if(phase==='elimination') {
      if(!pending||e.id!==pending.eliminated||e.place!==living().length||e.juror!==(e.place<=RULES.juryStartsAt))return false;
      const tribe=tribes.find(t=>t.id===pending.tribe);
      tribe.members=tribe.members.filter(id=>id!==e.id);
      dead.push({id:e.id,place:e.place,juror:e.juror});if(e.juror)jury.push(e.id);
      pending=null;immunity=null;round++;
      phase=living().length===RULES.finalists?'final':!merged&&living().length===RULES.mergeAt?'merge':'challenge';
    } else if(phase==='merge') {
      if(e.count!==RULES.mergeAt||living().length!==RULES.mergeAt)return false;
      tribes=[{id:'merged',name:'Merged Tribe',members:living()}];merged=true;phase='challenge';
    } else if(phase==='final') {
      if(!sameSet(e.finalists||[],living())||!ballotsLegal(e.ballots,jury,living())||
        (e.rounds&&(e.rounds.length!==1||!same(e.rounds[0].ballots,e.ballots))))return false;
      const leaders=topTargets(e.ballots);if(leaders.length!==1)return false;
      pending={winner:leaders[0],ballots:e.ballots};phase='winner';
    } else if(phase==='winner') {
      if(e.winner!==pending.winner||e.runnerUp!==living().find(id=>id!==e.winner)||!same(e.ballots,pending.ballots))return false;
      winner=e.winner;pending=null;phase='complete';
    } else return false;
  }
  if(s.next!==phase||s.round!==round||s.merged!==merged||s.winner!==winner||
     !same(s.eliminated,dead)||!same(s.jury,jury)||!same(s.immunity,immunity))return false;
  if(!s.tribes.every((t,i)=>t.id===tribes[i]?.id&&t.name===tribes[i]?.name&&sameSet(t.members.map(p=>p.id),tribes[i].members)))return false;
  if(phase==='elimination') {
    for(const k of ['tribe','ballots','revotes','eliminated','method','tied','rounds'])
      if(!same(s.pending[k],pending[k]))return false;
  } else if(!same(s.pending,pending))return false;
  const last=s.history.at(-1);
  const base=inferredPage(s);
  const allowed=[base];
  if(last?.type==='elimination') {
    allowed.push(base+1);
    if(phase==='challenge')allowed.push(base+2);
  } else if(last?.type==='winner') allowed.push(41,42);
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
    return s;
  } catch { return null; }
}

const PAGES = Object.freeze([
  ...Array.from({length:10},(_,i)=>['status','challenge','council','votes'].map(type=>({round:i+1,type}))).flat(),
  {round:11,type:'final'},{round:11,type:'jury-votes'},{round:12,type:'results'}
]);
const PAGE_LABELS = {status:'Tribe Status',challenge:'Immunity Challenge',council:'Tribal Council',votes:'The Votes',final:'Final Tribal Council','jury-votes':'The Votes',results:'Results'};
const eventOf = (s,round,type)=>s.history.find(e=>e.round===round&&e.type===type);
function originalTribes(s) {
  if(Array.isArray(s.initialTribes)) return s.initialTribes.map((members,i)=>({id:'tribe-'+(i+1),name:'Tribe '+(i+1),members:[...members]}));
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
    known[i]=TEST_CAST.map(p=>p.id).filter(id=>!known[1-i].includes(id));
  }
  return known.map((members,i)=>({id:'tribe-'+(i+1),name:'Tribe '+(i+1),members}));
}
function tribesAt(s,round) {
  const eliminated=new Set(s.history.filter(e=>e.type==='elimination'&&e.round<round).map(e=>e.id));
  if(round>=5) return [{id:'merged',name:'Merged Tribe',members:originalTribes(s).flatMap(t=>t.members).filter(id=>!eliminated.has(id))}];
  return originalTribes(s).map(t=>({...t,members:t.members.filter(id=>!eliminated.has(id))}));
}
function inferredPage(s) {
  const e=s.history.at(-1);
  if(!e) return 0;
  const base=(e.round-1)*4;
  switch(e.type) {
    case 'challenge': return base+1;
    case 'council': case 'elimination': return base+2;
    case 'merge': return base;
    case 'final': case 'winner': return 40;
    default: return 0;
  }
}
function frontierOf(s) { return Number.isInteger(s.pageIndex)?s.pageIndex:inferredPage(s); }
function stepPage(s,random=Math.random) {
  const index=frontierOf(s), page=PAGES[index];
  s.pageIndex=index;
  if(page.type==='results') return;
  if(page.type==='council'&&s.next==='elimination' || page.type==='final'&&s.next==='winner') {
    advance(s,random);
    return;
  }
  const next=PAGES[index+1];
  if(next.type==='status' && s.next==='merge') advance(s,random);
  if(next.type==='challenge' || next.type==='council' || next.type==='final') {
    const expected=next.type;
    if(s.next!==expected) throw Error('Unexpected page transition: '+s.next+' / '+expected);
    advance(s,random);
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
function votesPanel(ballots, label) {
  const wrap = node('div', null, 'vote-panel');
  wrap.append(node('h3', label));
  const summary = tally(ballots).map(v => nameOf(v.id) + ' ' + v.votes).join(', ');
  wrap.append(node('p', summary, 'vote-summary'));
  const list = node('ul', null, 'ballot-list');
  for (const b of ballots) list.append(node('li', nameOf(b.voter) + ' → ' + nameOf(b.target)));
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
    if(count>0) {
      const votes=r.order.slice(0,count);
      const list=node('div',null,'read-votes');
      for(const id of votes) {
        const slip=node('span',nameOf(id),'vote-slip');
        slip.style.borderBottomColor=byId(id).color;
        list.append(slip);
      }
      panel.append(list,node('p',tally(votes.map(target=>({target}))).map(v=>nameOf(v.id)+' '+v.votes).join(', '),'vote-summary'));
    }
    wrap.append(panel);
    remaining-=r.order.length;
    if(remaining<=0) break;
  }
  return wrap;
}

function renderNavigation() {
  const frontier=frontierOf(season);
  const current=PAGES[selectedPage];
  episodeNav.replaceChildren();
  for(let round=1;round<=12;round++) {
    const pages=PAGES.map((p,index)=>({...p,index})).filter(p=>p.round===round);
    const available=pages.filter(p=>p.index<=frontier);
    const group=node('div',null,'episode-group');
    const button=node('button',round<=10?'Episode '+round:round===11?'Finale':'Results','episode-button');
    button.type='button'; button.disabled=!available.length;
    if(current.round===round) button.classList.add('selected-episode');
    if(round!==12) button.setAttribute('aria-expanded',String(current.round===round));
    button.addEventListener('click',()=>selectPage(available[0].index));
    group.append(button);
    if(current.round===round && round!==12) {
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
    section.append(node('h2',tribe.name));
    const list=node('ul',null,'tribe-members cast-grid');
    for(const id of tribe.members) list.append(contestantRow(id));
    section.append(list); tribeList.append(section);
  }
}
function renderElimination(e,outcome) {
  if(!outcome) return;
  if(e.method==='rocks'||e.method==='fire')
    eventPanel.append(node('p',(e.method==='rocks'?'Rock draw':'Fire-making')+': '+nameOf(outcome.id)+' loses.'));
  eventPanel.append(node('p',nameOf(outcome.id)+', '+outcome.place+(outcome.place===3?'rd':'th')+' place','event-result'));
  if(outcome.juror) eventPanel.append(node('p','Joins the jury.'));
}
function renderSeason() {
  const p=PAGES[selectedPage], frontier=frontierOf(season);
  renderNavigation();
  pageHeading.textContent=p.round<=10?'Episode '+p.round:p.round===11?'Finale':'Results';
  eventPanel.replaceChildren(); tribeList.replaceChildren(); results.replaceChildren();
  eventPanel.hidden=p.type==='status'||p.type==='results';
  tribeList.hidden=p.type!=='status';
  results.hidden=p.type!=='results';
  if(p.type==='status') renderTribes(p.round);
  else if(p.type==='challenge') {
    const e=eventOf(season,p.round,'challenge');
    eventPanel.append(node('h2','Immunity Challenge'));
    eventPanel.append(node('p',(e.individual?nameOf(e.winner):e.winner)+' wins immunity.','event-result'));
    if(!e.individual) eventPanel.append(node('p',e.losing+' attends Tribal Council.'));
  } else if(p.type==='council'||p.type==='final') {
    const final=p.type==='final', e=eventOf(season,p.round,final?'final':'council');
    const outcome=eventOf(season,p.round,final?'winner':'elimination');
    eventPanel.append(node('h2',PAGE_LABELS[p.type]));
    if(!final) eventPanel.append(node('p',e.tribe));
    if(e.rounds) eventPanel.append(revealPanel(e));
    else {
      const rounds=[{label:final?'Jury votes':'Votes',ballots:e.ballots},...(e.revotes?.length?[{label:'Revote',ballots:e.revotes}]:[])].map(r=>({...r,order:r.ballots.map(b=>b.target)}));
      eventPanel.append(revealPanel({rounds,revealed:rounds.reduce((n,r)=>n+r.order.length,0)}));
    }
    if(final&&outcome) eventPanel.append(node('p','Winner: '+nameOf(outcome.winner),'event-result'));
    if(!final) renderElimination(e,outcome);
  } else if(p.type==='votes'||p.type==='jury-votes') {
    const final=p.type==='jury-votes', e=eventOf(season,p.round,final?'final':'council');
    eventPanel.append(node('h2','The Votes'));
    const rounds=e.rounds||[{label:final?'Jury votes':'Votes',ballots:e.ballots},...(e.revotes?.length?[{label:'Revote',ballots:e.revotes}]:[])];
    for(const r of rounds) eventPanel.append(votesPanel(r.ballots,r.label));
    if(final) eventPanel.append(node('p','Winner: '+nameOf(season.winner),'event-result'));
    else renderElimination(e,eventOf(season,p.round,'elimination'));
  } else {
    results.append(node('h2','Final placements'));
    const list=node('ul',null,'tribe-members');
    list.append(contestantRow(season.winner,'1st'),contestantRow(active(season).find(p=>p.id!==season.winner).id,'2nd'));
    for(const e of [...season.eliminated].reverse()) list.append(contestantRow(e.id,e.place+(e.place===3?'rd':'th')+(e.juror?' (Jury)':'')));
    results.append(list);
  }
  const reading=selectedPage===frontier && (p.type==='council'&&season.next==='elimination'||p.type==='final'&&season.next==='winner');
  nextButton.disabled=selectedPage===42||saveConflict;
  seasonScreen.classList.toggle('reading-votes',p.type==='council'||p.type==='final');
  reloadButton.hidden=!saveConflict;
  nextButton.textContent=selectedPage===42?'Season Complete':reading?'Read Vote':'Next';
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
      const s=entry.season, p=PAGES[frontierOf(s)];
      detail=s.next==='complete'?'Completed — Winner: '+nameOf(s.winner):
        (p.round<=10?'Episode '+p.round:'Finale')+' — '+PAGE_LABELS[p.type];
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
  landing.hidden=true;savedScreen.hidden=true;seasonScreen.hidden=false;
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
newButton.addEventListener('click',()=>{
  const scan=refreshMenu();
  const number=1+Math.max(0,...scan.entries.map(e=>e.meta?.number||0));
  const now=Date.now();
  // Independent keys avoid a shared index that could overwrite another tab.
  currentKey=SLOT_PREFIX+(globalThis.crypto?.randomUUID?.()||now.toString(36)+'-'+Math.random().toString(36).slice(2));
  currentMeta={number,created:now,updated:now};
  lastSavedRaw=null;saveConflict=false;season=createTestSeason();
  autosave();openSeason();
});
loadButton.addEventListener('click',()=>{
  renderSavedList();landing.hidden=true;seasonScreen.hidden=true;savedScreen.hidden=false;
  window.scrollTo(0,0);document.getElementById('saved-back').focus();
});
document.getElementById('saved-back').addEventListener('click',()=>{
  savedScreen.hidden=true;landing.hidden=false;refreshMenu();loadButton.focus();
});
reloadButton.addEventListener('click',()=>loadSlot(currentKey));
nextButton.addEventListener('click', () => {
  if (!season || selectedPage===42 || checkConflict()) return;
  if(selectedPage<frontierOf(season)) { selectPage(selectedPage+1); return; }
  const before=selectedPage;
  const previous=season;
  season=JSON.parse(JSON.stringify(season));
  stepPage(season);
  selectedPage=frontierOf(season);
  autosave();
  if(saveConflict){season=previous;selectedPage=before;saved=true;}
  renderSeason();
  if(selectedPage!==before)window.scrollTo(0,0);
});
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
  if(target?.isContentEditable||target?.closest?.('input, textarea, select, [contenteditable="true"]'))return;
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
