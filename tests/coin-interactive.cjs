const fs=require('fs'),vm=require('vm'),assert=require('assert');
const src=fs.readFileSync(require('path').join(__dirname,'../app.js'),'utf8').split('let season = null;')[0];
const c=vm.createContext({assert,console});vm.runInContext(src,c);
vm.runInContext(`
let found=0;
for(let seed=1;seed<=25;seed++){
 const rng=seededRandom(seed),s=createTestSeason(rng,'red');
 let steps=0;
 while(s.round===1&&s.next!=='elimination'){
  const prompt=pageVotePrompt(s);
  let choice=prompt?prompt.options.find(x=>x==='coin:red')||prompt.options[0]:null;
  if(choice==='coin:red'){found++;assert.equal(prompt.kind,'idol'); assert(decodeSave(encodeSave(s)));}
  stepPage(s,rng,choice);
  if(s.history.at(-1)?.type==='events'&&s.round===1){
    const t=s.tribes.find(t=>t.members.some(p=>p.id==='red'));
    s.history.at(-1).finds.find(f=>f.tribe===t.id&&f.type==='coin').id='red';
  }
  if(choice==='coin:red')assert(decodeSave(encodeSave(s)));
  if(++steps>100)throw Error('loop');
 }
 if(s.next==='elimination')assert(validateSeason(s));
}
assert(found>0);console.log('Human coin choices tested:',found);
`,c)
