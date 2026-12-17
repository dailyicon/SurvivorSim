// Survivor Simulator v0.10 — test season initialization only.
'use strict';

const TEST_CAST = Object.freeze([
  ['Red', '#D94444'], ['Blue', '#3975D0'], ['Green', '#449954'],
  ['Yellow', '#E4C63E'], ['Orange', '#E68B37'], ['Purple', '#9051B7'],
  ['Pink', '#E27FA8'], ['Cyan', '#43BFCB'], ['Lime', '#A2CC42'],
  ['Brown', '#885A3D'], ['Black', '#292929'], ['White', '#EEEEEE']
].map(([name, color]) => Object.freeze({ id: name.toLowerCase(), name, color })));

function createTestSeason(random = Math.random) {
  const cast = TEST_CAST.map(contestant => ({ ...contestant }));
  // Temporary, unbiased random assignment; no game attributes yet.
  for (let i = cast.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [cast[i], cast[j]] = [cast[j], cast[i]];
  }
  return {
    tribes: [
      { id: 'tribe-1', name: 'Tribe 1', members: cast.slice(0, 6) },
      { id: 'tribe-2', name: 'Tribe 2', members: cast.slice(6) }
    ]
  };
}

let season = null;
const landing = document.querySelector('.landing');
const seasonScreen = document.getElementById('season-screen');
const tribeList = document.getElementById('tribe-list');
const newButton = document.getElementById('new-season');

function renderSeason() {
  tribeList.replaceChildren();
  for (const tribe of season.tribes) {
    const section = document.createElement('section');
    section.className = 'tribe';
    const heading = document.createElement('h2');
    heading.textContent = tribe.name + ' (' + tribe.members.length + ')';
    const list = document.createElement('ul');
    list.className = 'tribe-members';
    for (const contestant of tribe.members) {
      const item = document.createElement('li');
      const swatch = document.createElement('span');
      swatch.className = 'contestant-swatch';
      swatch.style.backgroundColor = contestant.color;
      swatch.setAttribute('aria-hidden', 'true');
      const name = document.createElement('span');
      name.textContent = contestant.name;
      item.append(swatch, name);
      list.append(item);
    }
    section.append(heading, list);
    tribeList.append(section);
  }
}

newButton.addEventListener('click', () => {
  season = createTestSeason();
  renderSeason();
  landing.hidden = true;
  seasonScreen.hidden = false;
  document.getElementById('season-heading').focus();
});

document.getElementById('back-home').addEventListener('click', () => {
  season = null;
  tribeList.replaceChildren();
  seasonScreen.hidden = true;
  landing.hidden = false;
  newButton.focus();
});
