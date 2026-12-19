const fs=require('fs'),vm=require('vm'),assert=require('assert');
const source=fs.readFileSync(require('path').join(__dirname,'../app.js'),'utf8').split('let season = null;')[0];
const context=vm.createContext({console,assert});vm.runInContext(source,context);
vm.runInContext(`
const stats={pass:0,extra:0,ballots:0,postVote:0,revotes:0,migrations:0};
for(let seed=1;seed<=40;seed++){
 const rng=seededRandom(seed),s=createTestSeason(rng,'red');
 let steps=0;
 while(s.round===1&&s.next!=='elimination'){
  const p=pageVotePrompt(s),page=pagesFor(s)[frontierOf(s)];
  if(p){
   if(p.previous.length){assert.equal(page.type,'council');stats.revotes++;}
   else if(p.kind==='idol'){assert.equal(page.type,'council');stats.postVote++;}
   else {assert.equal(page.type,'targets');if(p.kind==='vote')stats.ballots++;}
  }
  let choice=null;
  if(p?.kind==='voting-advantage'){
   choice=seed%2===0?p.options.find(x=>x==='extra:red')||'pass':'pass';
   if(choice==='pass')stats.pass++;else stats.extra++;
  } else if(p)choice=p.options.includes('pass')?'pass':pick(p.options,rng);
  stepPage(s,rng,choice);
  if(s.history.at(-1)?.type==='events'&&s.round===1){
   const t=s.tribes.find(t=>t.members.some(p=>p.id==='red'));
   const finds=s.history.at(-1).finds.filter(f=>f.tribe===t.id);
   for(const f of finds)if(['extra','coin','block'].includes(f.type))f.id='red';
  }
  if(s.voteSession){
   const before=partialCouncil(s),targetPage=inferredPage(s);
   assert.equal(frontierOf(s),targetPage+(preVotePartial(before)?0:1));
   const loaded=decodeSave(encodeSave(s));assert(loaded);
   assert.equal(frontierOf(loaded),frontierOf(s));
   if(preVotePartial(before)){
    // Older versions put even the next first ballot on Tribal Council.
    const old=JSON.parse(encodeSave(s));old.season.pageIndex=targetPage+1;
    const migrated=decodeSave(JSON.stringify(old));assert(migrated);
    assert.equal(frontierOf(migrated),targetPage);stats.migrations++;
   }
  }
  if(++steps>100)throw Error('loop');
 }
 if(s.next==='elimination')assert(validateSeason(s));
}
assert(stats.pass>0&&stats.extra>0&&stats.ballots>0&&stats.postVote>0&&stats.migrations>0);
console.log('Navigation coverage',stats);
`,context);
