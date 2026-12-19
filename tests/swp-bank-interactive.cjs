const fs=require('fs'),vm=require('vm'),assert=require('assert');
const source=fs.readFileSync(require('path').join(__dirname,'../app.js'),'utf8').split('let season = null;')[0];
const context=vm.createContext({console,assert});vm.runInContext(source,context);
vm.runInContext(`
let swp=0,bank=0,checked=0;
for(let seed=1;seed<=40;seed++){
 const rng=seededRandom(seed),s=createTestSeason(rng,'red');let steps=0;
 while(s.round===1&&s.next!=='elimination'){
  const p=pageVotePrompt(s);
  let choice=null;
  if(p){
   if(p.kind==='voting-advantage'){
    assert.equal(pagesFor(s)[frontierOf(s)].type,'targets');
    if(seed%2===0&&p.options.includes('swp:red')){choice='swp:red';swp++;}
    else if(seed%2===1&&p.options.includes('bank:red')){choice='bank:red';bank++;}
    else choice='pass';
   }else choice=p.options.includes('pass')?'pass':pick(p.options,rng);
  }
  stepPage(s,rng,choice);
  if(s.history.at(-1)?.type==='events'){
   const t=s.tribes.find(t=>t.members.some(p=>p.id==='red'));
   for(const f of s.history.at(-1).finds)if(f.tribe===t.id&&['swp','bank'].includes(f.type))f.id='red';
  }
  if(choice==='swp:red'||choice==='bank:red'){assert(decodeSave(encodeSave(s)));checked++;}
  if(++steps>100)throw Error('loop');
 }
 if(s.next==='elimination'){
  const e=s.history.at(-1);
  if(e.plays.some(p=>p.id==='red'&&p.type==='swp')){
   assert(e.eliminated!=='red');assert(e.rounds.every(r=>r.ballots.every(b=>b.voter!=='red'&&b.target!=='red')));
  }
  if(e.plays.some(p=>p.id==='red'&&p.type==='bank')){
   assert(e.rounds.every(r=>r.ballots.every(b=>b.voter!=='red')));
   e.revealed=revealTotal(e);advanceEvent(s,rng);
   if(e.eliminated!=='red')assert(inventoryAt(s).some(x=>x.id==='red'&&x.type==='extra'&&x.banked));
  }
  assert(validateSeason(s));
 }
}
assert(swp>0&&bank>0&&checked===swp+bank);
console.log({swp,bank,checked});
`,context);
