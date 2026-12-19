const fs=require('fs'),vm=require('vm'),assert=require('assert');
const source=fs.readFileSync(require('path').join(__dirname,'../app.js'),'utf8').split('let season = null;')[0];
const context=vm.createContext({console,assert});vm.runInContext(source,context);
vm.runInContext(`
function runSeason(seed,player=null,validate=false){
 const rng=seededRandom(seed), s=createTestSeason(rng,player);let steps=0,manual=0;
 while(frontierOf(s)<lastPage(s)){
  const prompt=pageVotePrompt(s);
  if(prompt?.previous.length)assert(s.voteSession.revealed===revealTotal(partialCouncil(s)));
  const choice=prompt?pick(prompt.options,rng):null;
  if(prompt)manual++;
  stepPage(s,rng,choice);
  if(validate&&(prompt||s.next==='elimination'&&s.history.at(-1).revealed===0||s.next==='complete')&&!decodeSave(encodeSave(s)))throw Error('save invalid seed '+seed+' step '+steps+' '+s.next+' round '+s.round+' page '+frontierOf(s)+' choice '+choice);
  if(++steps>5000)throw Error('loop');
 }
 assert(s.winner&&s.eliminated.length===46&&s.jury.length===7);
 assert(s.history.filter(e=>e.type==='events').flatMap(e=>e.finds).length===240);
 const finds=s.history.flatMap(e=>e.finds||[]);
 for(const type of Object.keys(ADVANTAGES))assert.equal(finds.filter(x=>x.type===type).length,type==='idol'?60:['extra','steal','block'].includes(type)?40:20);
 const inventory=[];
 for(const e of s.history){
   if(e.type==='events')inventory.push(...e.finds);
   if(e.type==='council')for(const p of e.plays){
     const index=inventory.findIndex(x=>x.id===p.id&&x.type===p.type&&(p.type!=='extra'||p.banked===undefined||!!x.banked===p.banked));
     assert(index>=0);assert(49-e.round>=expiration(p.type));inventory.splice(index,1);
     if(p.type==='bank')inventory.push({id:p.id,type:'extra',banked:true});
     if(p.type==='swp'){assert(e.eliminated!==p.id);assert(e.rounds.every(r=>r.ballots.every(b=>b.voter!==p.id&&b.target!==p.id)));}
     if(p.type==='bank')assert(e.rounds.every(r=>r.ballots.every(b=>b.voter!==p.id)));
     if(protectionPlay(p)&&e.resolution!=='all-immune')assert(e.eliminated!==p.target);
     if(p.type==='coin'){assert.equal(p.id,p.target);assert.equal(typeof p.success,'boolean');}
   }
   if(e.type==='elimination')for(let i=inventory.length-1;i>=0;i--)if(inventory[i].id===e.id||e.place===expiration(inventory[i].type))inventory.splice(i,1);
 }
 assert.equal(inventory.length,0);
 const bad=JSON.parse(encodeSave(s));bad.season.history.find(e=>e.type==='events').finds[0].type='bad';assert(!decodeSave(JSON.stringify(bad)));
 return {s,manual};
}
for(let seed=1;seed<=5;seed++) {runSeason(seed,null,true);runSeason(seed,'red',true);}
console.log('10 full seasons validated at councils, choices and completion');
`,context);
