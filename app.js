// Survivor Simulator v0.15 — final-three sole vote.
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
function council(members, immune, random) {
  const ids = members.map(p => p.id);
  const eligible = ids.filter(id => id !== immune);
  // At final three, only the individual immunity winner casts a vote.
  if (ids.length === 3 && ids.includes(immune)) {
    const target = pick(eligible, random);
    return {ballots: [{voter: immune, target}], revotes: [], eliminated: target, method: 'vote'};
  }
  const ballots = ids.map(voter => ({voter, target: pick(eligible.filter(id => id !== voter), random)}));
  let tied = topTargets(ballots);
  if (tied.length === 1) return {ballots, revotes: [], eliminated: tied[0], method: 'vote'};
  const voters = ids.filter(id => !tied.includes(id));
  const revotes = voters.map(voter => ({voter, target: pick(tied, random)}));
  if (revotes.length) tied = topTargets(revotes);
  if (tied.length === 1) return {ballots, revotes, eliminated: tied[0], method: 'revote'};
  const rocks = eligible.filter(id => !tied.includes(id));
  // Temporary deadlock rule: random rock draw among nonimmune, untied players;
  // if nobody can draw, random fire-making among the tied players.
  return {ballots, revotes, eliminated: pick(rocks.length ? rocks : tied, random), method: rocks.length ? 'rocks' : 'fire', tied: [...tied]};
}
function advance(s, random = Math.random) {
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
      event = {type:'council', round, tribe:tribe.name, ...result};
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
      event = {type:'final', round, finalists, ballots};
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
  if (!s.history.every(e=>{
    if (!e || !Number.isInteger(e.round)) return false;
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

let season = null;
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
  const summary = tally(ballots).map(v => nameOf(v.id) + ' ' + v.votes).join(' · ');
  wrap.append(node('p', summary, 'vote-summary'));
  const list = node('ul', null, 'ballot-list');
  for (const b of ballots) list.append(node('li', nameOf(b.voter) + ' → ' + nameOf(b.target)));
  wrap.append(list);
  return wrap;
}
function renderEvent() {
  eventPanel.replaceChildren();
  const e = season.history.at(-1);
  if (!e) { eventPanel.append(node('h2','Tribe assignments')); return; }
  const titles = {challenge:'Immunity Challenge', council:'Tribal Council', elimination:'Elimination', merge:'Merge', final:'Final Tribal Council', winner:'Winner'};
  eventPanel.append(node('h2', titles[e.type]));
  switch(e.type) {
    case 'challenge':
      eventPanel.append(node('p',(e.individual ? nameOf(e.winner) : e.winner) + ' wins immunity.', 'event-result'));
      if (!e.individual) eventPanel.append(node('p',e.losing + ' attends Tribal Council.'));
      break;
    case 'council':
      eventPanel.append(node('p',e.tribe));
      eventPanel.append(votesPanel(e.ballots,'Votes'));
      if (e.revotes.length) eventPanel.append(votesPanel(e.revotes,'Revote'));
      if (e.method === 'rocks' || e.method === 'fire') eventPanel.append(node('p', (e.method === 'rocks' ? 'Rock draw' : 'Fire-making') + ': ' + nameOf(e.eliminated) + ' loses.'));
      break;
    case 'elimination':
      eventPanel.append(node('p',nameOf(e.id) + ' · ' + e.place + (e.place===3?'rd':'th') + ' place', 'event-result'));
      if (e.juror) eventPanel.append(node('p','Joins the jury.'));
      break;
    case 'merge': eventPanel.append(node('p', e.count + ' contestants remaining.')); break;
    case 'final': eventPanel.append(votesPanel(e.ballots,'Jury votes')); break;
    case 'winner':
      eventPanel.append(node('p',nameOf(e.winner), 'event-result'));
      eventPanel.append(node('p',tally(e.ballots).map(v => nameOf(v.id) + ' ' + v.votes).join(' · ')));
      break;
  }
}
function renderSeason() {
  tribeList.replaceChildren();
  for (const tribe of season.tribes) {
    const section = node('section', null, 'tribe');
    section.append(node('h2',tribe.name + ' (' + tribe.members.length + ')'));
    const list = node('ul',null,'tribe-members');
    for (const p of tribe.members) {
      const immune = season.immunity && (season.immunity.type === 'individual' ? season.immunity.id === p.id : season.immunity.id === tribe.id);
      list.append(contestantRow(p.id, immune ? 'Immune' : ''));
    }
    section.append(list); tribeList.append(section);
  }
  renderEvent();
  results.replaceChildren();
  if (season.eliminated.length || season.winner) {
    results.append(node('h2',season.winner ? 'Final placements' : 'Eliminated'));
    const list = node('ul',null,'tribe-members');
    if (season.winner) {
      list.append(contestantRow(season.winner,'1st'));
      list.append(contestantRow(active(season).find(p => p.id !== season.winner).id,'2nd'));
    }
    for (const e of [...season.eliminated].reverse()) {
      list.append(contestantRow(e.id, e.place + (e.place===3?'rd':'th') + (e.juror ? ' · Jury' : '')));
    }
    results.append(list);
  }
  results.hidden = !results.childNodes.length;
  const labels = {challenge:'Immunity Challenge',council:'Tribal Council',elimination:'Elimination',merge:'Merge',final:'Final Tribal Council',winner:'Winner'};
  nextButton.disabled = season.next === 'complete';
  nextButton.textContent = season.next === 'complete' ? 'Season Complete' : 'Next Event: ' + labels[season.next];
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
  if (!season || season.next === 'complete') return;
  advance(season);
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
