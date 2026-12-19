const fs=require('fs'),vm=require('vm'),assert=require('assert');
const source=fs.readFileSync(require('path').join(__dirname,'../app.js'),'utf8').split('let season = null;')[0];
const context=vm.createContext({console,assert});vm.runInContext(source,context);
vm.runInContext(`
const rng=seededRandom(347),s=createTestSeason(rng);
let distributions=0;
while(s.next!=='complete'){
 const e=advanceEvent(s,rng);
 if(e.type==='events'&&e.finds.length){
  distributions++;
  const remaining=active(s).length;
  const multiplier=remaining===15?2:1;
  assert.equal(e.finds.length,12*multiplier*s.tribes.length);
  for(const t of s.tribes)for(const type of Object.keys(ADVANTAGES)){
   const expected=(type==='idol'?3:['extra','steal','block'].includes(type)?2:1)*multiplier;
   assert.equal(e.finds.filter(f=>f.tribe===t.id&&f.type===type).length,expected);
  }
 }
 if(e.type==='council'||e.type==='final')e.revealed=revealTotal(e);
}
assert.equal(distributions,7);assert(validateSeason(s));
assert.equal(s.history.flatMap(e=>e.finds||[]).length,240);
const old=createTestSeason(seededRandom(123));
delete old.advantageQuantityRound;advanceEvent(old,seededRandom(23));
assert.equal(old.history.at(-1).finds.length,24);
const migrated=decodeSave(encodeSave(old));assert(migrated);
assert.equal(migrated.advantageQuantityRound,2);
assert.equal(migrated.history.at(-1).finds.length,24);
assert(validateSeason(migrated));
console.log('Phase-by-phase counts, double merge, old-save preservation passed');
`,context);
