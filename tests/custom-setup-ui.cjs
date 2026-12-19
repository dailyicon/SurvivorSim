const fs=require('fs'),vm=require('vm'),assert=require('assert');
class El{
 constructor(tag){this.tagName=tag;this.children=[];this.style={};this.listeners={};this.attrs={};this.classList={add(){},toggle(){},remove(){}};this.hidden=false;this.disabled=false;this.value='';this.textContent='';}
 append(...els){this.children.push(...els);for(const e of els)if(e&&typeof e==='object')e.parentElement=this;}
 replaceChildren(...els){this.children=[];this.append(...els)}
 setAttribute(k,v){this.attrs[k]=String(v)}
 addEventListener(k,fn){(this.listeners[k]??=[]).push(fn)}
 fire(k){for(const fn of this.listeners[k]||[])fn({target:this})}
 click(){if(!this.disabled)this.fire('click')}
 focus(){}
 querySelector(tag){return this.all().find(e=>e.tagName===tag)}
 all(){return this.children.flatMap(e=>typeof e==='object'?[e,...e.all()]:[])}
}
const els={};const document={getElementById:id=>els[id]??(els[id]=new El('div')),querySelector:()=>els.landing??(els.landing=new El('main')),createElement:tag=>new El(tag)};
const storage=new Map();const localStorage={get length(){return storage.size},key:i=>[...storage.keys()][i],getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)};
const window={addEventListener(){},scrollTo(){},confirm(){return true}};
const context=vm.createContext({console,assert,document,localStorage,window});
vm.runInContext(fs.readFileSync(require('path').join(__dirname,'..','app.js'),'utf8'),context);
vm.runInContext(`
newButton.click();
assert.equal(setupDraft.castSize,48);
function findTest(test){const e=setupPanel.all().find(test);assert(e,'missing setup control');return e;}
function changeTest(id,val){const el=findTest(e=>e.id===id);el.value=String(val);el.fire('change');}
function clickTest(label){findTest(e=>e.tagName==='button'&&e.textContent===label).click();}
changeTest('setup-contestants',17);changeTest('setup-finalists',3);
changeTest('setup-jury-size',8);changeTest('setup-range-merge-at-final',8);
for(const [label,value] of [['Tribe 1 size',5],['Tribe 2 size',7],['Tribe 3 size',5]]){
 const inp=findTest(e=>e.attrs['aria-label']===label);inp.value=String(value);inp.fire('change');
}
changeTest('setup-random-swap-count',2);clickTest('Randomize schedule');
findTest(e=>e.attrs['aria-label']==='Decrease Immunity Idol').click();clickTest('3×');
changeTest('setup-range-ai-alliance-membership',70);
assert.deepEqual(setupDraft.tribeSizes,[5,7,5]);
clickTest('Continue');assert.equal(colorPicker.children.length,17);
document.getElementById('watch-season').click();
assert(season.customRules.castSize===17&&season.customRules.finalists===3&&season.customRules.juryStartsAt===11);
assert(season.customRules.social.ai===70&&season.customRules.advantages.idol===2&&season.customRules.swaps.length===2&&season.customRules.mergeMultiplier===3);
for(let i=0;i<20;i++)nextButton.click();
assert(validateSeason(season));assert(decodeSave(lastSavedRaw));
// With a late merge, preview counts exclude expired items and fixed random
// schedules offer only rounds that can fit the exact selected tribe count.
setupDraft={...defaultCustomRules(),castSize:10,tribeSizes:[5,5],mergeAt:6,finalists:2,juryStartsAt:7,swaps:[]};renderSetup();
changeTest('setup-random-swap-tribes',6);
assert.equal(randomSwapQuantity,0);assert(findTest(e=>e.tagName==='button'&&e.textContent==='Randomize schedule').disabled);
setupDraft={...defaultCustomRules(),castSize:16,tribeSizes:[8,8],mergeAt:6,finalists:2,juryStartsAt:9,swaps:[]};renderSetup();
changeTest('setup-random-swap-count',4);clickTest('Randomize schedule');
assert.equal(setupDraft.swaps.length,4);assert(setupDraft.swaps.every(x=>x.tribes===6&&x.at>=12));
setupDraft={...defaultCustomRules(),castSize:12,tribeSizes:[6,6],mergeAt:5,finalists:2,juryStartsAt:9,swaps:[]};renderSetup();
const metric=findTest(e=>e.className==='setup-metric');
assert(metric.all().some(e=>e.tagName==='strong'&&e.textContent==='6'));
assert(metric.all().some(e=>e.tagName==='strong'&&e.textContent==='30'));
console.log('Setup DOM controls, corrected previews, autosave and navigation passed.');
`,context);
