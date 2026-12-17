// Survivor Simulator v0.20 — early dissent in vote reveals.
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
// Randomize ballot reveals without clinching the result earlier than necessary.
// Tied outcomes have no sole winner; their reveal order is entirely random.
function orderVotes(ballots, random = Math.random) {
  const counts = tally(ballots);
  if (!counts.length) return [];
  const winner = counts[0].id;
  const margin = counts[0].votes - (counts[1]?.votes || 0);
  if (margin === 0) return shuffle(ballots, random).map(b => b.target);
  // A lead larger than the number of unread votes clinches the result.
  // Reserve only the minimum winning ballots needed to delay that moment.
  // Keep the result undecided as long as possible, but show opposing votes
  // before a single recipient reaches half of the urn.
  let tailSize = Math.ceil(margin / 2);
  const dissent = ballots.length - counts[0].votes;
  if (dissent > 0) {
    const half = Math.ceil(ballots.length / 2);
    tailSize = Math.max(tailSize, counts[0].votes - (half - 1));
    // A lone dissent must appear before the halfway position, not at it.
    // Preserve both possible 2-1 orders in three-vote councils.
    if (dissent === 1 && ballots.length >= 4)
      tailSize = Math.max(tailSize, counts[0].votes - (half - 2));
  }
  let reserved = 0;
  const prefix = [];
  for (const b of ballots) {
    if (b.target === winner && reserved < tailSize) reserved++;
    else prefix.push(b.target);
  }
  return [...shuffle(prefix, random), ...Array(reserved).fill(winner)];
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
  const revotes=ids.filter(id=>!tied.includes(id)).map(voter=>({voter,target:pick(tied,random)}));
  if(revotes.length) {
    rounds.push(makeRevealRound('Revote',revotes,random));
    tied=topTargets(revotes);
  }
  if(tied.length===1) return finish(ballots,revotes,tied[0],'revote');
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
  return true;
}
function encodeSave(s) { return JSON.stringify({schema:SAVE_SCHEMA, season:s}); }
function decodeSave(raw) {
  if (raw===null) return null;
  try {
    const data=JSON.parse(raw);
    if (data?.schema!==SAVE_SCHEMA || !validateSeason(data.season)) return null;
    return data.season;
  } catch { return null; }
}

const PAGES = Object.freeze([
  ...Array.from({length:10},(_,i)=>['status','challenge','council','votes'].map(type=>({round:i+1,type}))).flat(),
  {round:11,type:'final'},{round:11,type:'jury-votes'},{round:12,type:'results'}
]);
const PAGE_LABELS = {status:'Tribe Status',challenge:'Immunity Challenge',council:'Tribal Council',votes:'The Votes',final:'Final Tribal Council','jury-votes':'The Votes',results:'Results'};
const eventOf = (s,round,type)=>s.history.find(e=>e.round===round&&e.type===type);
function originalTribes(s) {
  if (!s.merged) {
    return s.tribes.map(t=>({id:t.id,name:t.name,members:[
      ...t.members.map(p=>p.id),
      ...s.history.filter(e=>e.type==='elimination' && eventOf(s,e.round,'council')?.tribe===t.name).map(e=>e.id)
    ]}));
  }
  // The first pre-merge council for a tribe includes all its original voters.
  // A tribe that never attended council is the complement of the other tribe.
  const known=['Tribe 1','Tribe 2'].map(name=>{
    const first=s.history.find(e=>e.type==='council'&&e.round<=4&&e.tribe===name);
    return first ? [...new Set((first.rounds?.[0]?.ballots||first.ballots).map(b=>b.voter))] : null;
  });
  for(let i=0;i<2;i++) if(!known[i]) known[i]=TEST_CAST.map(p=>p.id).filter(id=>!known[1-i].includes(id));
  return known.map((members,i)=>({id:'tribe-'+(i+1),name:'Tribe '+(i+1),members}));
}
function tribesAt(s,round) {
  const eliminated=new Set(s.history.filter(e=>e.type==='elimination'&&e.round<round).map(e=>e.id));
  if(round>=5) return [{id:'merged',name:'Merged Tribe',members:TEST_CAST.filter(p=>!eliminated.has(p.id)).map(p=>p.id)}];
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
let lastSavedRaw = null;
let saved = false;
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
    if(count===r.order.length) {
      const detail=node('details',null,'cast-votes');
      detail.append(node('summary','Individual ballots'));
      const list=node('ul',null,'ballot-list');
      for(const b of r.ballots) list.append(node('li',nameOf(b.voter)+' → '+nameOf(b.target)));
      detail.append(list);panel.append(detail);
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
  selectedPage=index; renderSeason();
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
      eventPanel.append(votesPanel(e.ballots,final?'Jury votes':'Votes'));
      if(e.revotes?.length) eventPanel.append(votesPanel(e.revotes,'Revote'));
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
  nextButton.disabled=selectedPage===42;
  nextButton.textContent=selectedPage===42?'Season Complete':reading?'Read Vote':'Next';
}
function inspectSave() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    return {raw, season:decodeSave(raw), available:true};
  } catch { return {raw:null, season:null, available:false}; }
}
function refreshMenu() {
  const entry = inspectSave();
  loadButton.disabled = !entry.season;
  menuNotice.textContent = !entry.available ? 'Local storage unavailable.' :
    entry.raw !== null && !entry.season ? 'Saved season could not be loaded.' : '';
  return entry;
}
function autosave() {
  try {
    if (localStorage.getItem(SAVE_KEY) !== lastSavedRaw) {
      saved = false;
      saveNotice.textContent = 'Save changed in another tab. Progress not saved.';
      return false;
    }
    const raw = encodeSave(season);
    localStorage.setItem(SAVE_KEY,raw);
    lastSavedRaw = raw;
    saved = true;
    saveNotice.textContent = '';
    return true;
  } catch {
    saved = false;
    saveNotice.textContent = 'Autosave unavailable. Progress not saved.';
    return false;
  }
}
function openSeason() {
  selectedPage=frontierOf(season);
  renderSeason();
  landing.hidden = true; seasonScreen.hidden = false;
  nextButton.focus();
}
newButton.addEventListener('click', () => {
  const entry = refreshMenu();
  if (entry.raw !== null && !window.confirm('Replace the saved season?')) return;
  lastSavedRaw = entry.raw;
  season = createTestSeason();
  autosave();
  openSeason();
});
loadButton.addEventListener('click', () => {
  const entry = refreshMenu();
  if (!entry.season) return;
  season = entry.season;
  lastSavedRaw = entry.raw;
  saved = true;
  saveNotice.textContent = '';
  openSeason();
});
nextButton.addEventListener('click', () => {
  if (!season || selectedPage===42) return;
  if(selectedPage<frontierOf(season)) { selectPage(selectedPage+1); return; }
  stepPage(season);
  selectedPage=frontierOf(season);
  autosave();
  renderSeason();
});
document.getElementById('back-home').addEventListener('click', () => {
  if (season && !saved && !autosave() && !window.confirm('Leave without saving this progress?')) return;
  season = null;
  tribeList.replaceChildren(); eventPanel.replaceChildren(); results.replaceChildren();
  seasonScreen.hidden = true; landing.hidden = false;
  refreshMenu(); newButton.focus();
});
window.addEventListener('storage', event => {
  if (event.key !== SAVE_KEY && event.key !== null) return;
  if (!season) refreshMenu();
});
window.addEventListener('beforeunload', event => {
  if (season && !saved) { event.preventDefault(); event.returnValue = ''; }
});
refreshMenu();
