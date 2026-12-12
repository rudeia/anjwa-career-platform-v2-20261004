'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),crypto=require('node:crypto');
const D=require('../demand-core.js'),V=require('../planner-validation.js');
async function setup({storage=new Map(),confirm=true,search='',blocked=false,planner=null,courses=null}={}){
 const nodes=new Map(),events={},downloads=[],messages=[];
 let focused, checked=[], printed=0;
 const node=id=>{
  if(!nodes.has(id))nodes.set(id,{
   id,value:({demandGrade:'2',demandRound:'1',demandStatus:'active'})[id]||'',innerHTML:'',textContent:'',listeners:{},
   add(){},focus(){focused=id},setAttribute(){},removeAttribute(){},showModal(){this.open=true},close(){this.open=false},
   reset(){checked=[];node('demandResetPhrase').value=''},
   querySelectorAll(selector){return id==='demandResetOptions'&&selector==='input:checked'?checked:[]},
   querySelector(){return null},
   addEventListener(type,fn){(this.listeners[type]??=[]).push(fn)}
  });
  return nodes.get(id);
 };
 const a={id:'a',name:'과목 A',section:'학생선택',semesters:['2-1'],markers:{'2-1':'[택1] / 3'},row:1,deliveryMode:'classroom',offeringStatus:'classroom',credits:3};
 const plans={incoming2026:{courses:courses||[a],summary:{}},incoming2025:{courses:[{...a,id:'b'}],summary:{}}};
 const c={AnjwaDemand:D,AnjwaPlannerValidation:V,AnjwaDemandFiles:{displayDate:s=>s,workbook:(records,ctx)=>({records,ctx}),download:b=>downloads.push(b)},window:{ANJWA_STUDENT_MODEL:{curriculum:{plans},label:()=> '교내 대면'},addEventListener:(type,fn)=>events[type]=fn,print(){printed++}},document:{body:{hasAttribute:()=>false},getElementById:node,querySelector:()=>({focus(){}})},location:{search},sessionStorage:{getItem:k=>storage.get(k)||null,setItem(k,v){if(blocked)throw Error('storage blocked');storage.set(k,v)},removeItem:k=>storage.delete(k)},localStorage:{getItem:()=>planner?JSON.stringify(planner):null},crypto:crypto.webcrypto,TextEncoder,TextDecoder,structuredClone,URLSearchParams,Option:function(){},CSS:{escape:x=>x},confirm:s=>{messages.push(s);return confirm},console};
 await vm.runInNewContext(fs.readFileSync(require('node:path').join(__dirname,'../demand-ui.js'),'utf8'),c);
 const emit=async(id,type)=>{for(const fn of node(id).listeners[type]||[])await fn({target:node(id),preventDefault(){}})};
 const select=()=>node('demandGroups').onchange({target:{dataset:{course:'a',role:'primary'},checked:true,closest:()=>({dataset:{group:'2-1-choice-1'}})}});
 const enterNumber=async value=>{node('demandNumber').value=value;await emit('demandNumber','input');await emit('demandNumber','change')};
 const resetSelection=keys=>{checked=keys.map(value=>({value}))};
 return {node,emit,select,storage,events,downloads,messages,enterNumber,resetSelection,focused:()=>focused,printed:()=>printed};
}
test('round edits preserve chosen courses, invalidate preview and export the live round',async()=>{
 const s=await setup();s.node('demandNumber').value='99991';s.node('demandName').value='가상';s.select();
 s.node('applicationPreview').innerHTML='old';s.node('demandRound').value='2';await s.emit('demandRound','input');await s.emit('demandRound','change');
 assert.equal(s.node('applicationPreview').innerHTML,'');await s.node('studentXlsx').onclick();assert.deepEqual([...s.downloads[0].records[0].answers[0].primary],['a']);assert.equal(s.downloads[0].records[0].round,'2');
 let warned=false;s.events.beforeunload({preventDefault(){warned=true}});assert.equal(warned,false);
 s.node('demandName').value='가상 수정';await s.emit('demandName','input');s.events.beforeunload({preventDefault(){warned=true}});assert.equal(warned,true);
});
test('reload and cohort round trips restore the draft without mixing cohorts',async()=>{
 const s=await setup();s.select();s.node('demandPlan').value='incoming2025';await s.emit('demandPlan','change');assert.match(s.node('demandGroups').innerHTML,/data-course="b"/);
 s.node('demandPlan').value='incoming2026';await s.emit('demandPlan','change');assert.match(s.node('demandGroups').innerHTML,/data-course="a" data-role="primary" checked/);
 const reloaded=await setup({storage:s.storage});assert.match(reloaded.node('demandGroups').innerHTML,/data-course="a" data-role="primary" checked/);
});
test('cancelled target changes preserve controls, draft and enabled download buttons',async()=>{
 const s=await setup({confirm:false});s.select();s.node('demandPlan').value='incoming2025';await s.emit('demandPlan','change');assert.equal(s.node('demandPlan').value,'incoming2026');assert.equal(s.node('studentXlsx').disabled,false);assert.match(s.node('demandGroups').innerHTML,/data-course="a" data-role="primary" checked/);
});
test('blocked session storage still warns before leaving and permits file export',async()=>{
 const s=await setup({blocked:true});s.select();s.node('demandNumber').value='99991';s.node('demandName').value='가상';await s.emit('demandName','input');assert.match(s.node('draftStatus').textContent,/임시저장을 사용할 수 없습니다/);let warned=false;s.events.beforeunload({preventDefault(){warned=true}});assert.equal(warned,true);s.node('studentXlsx').onclick();assert.equal(s.downloads.length,1);
});
test('student changes block exports until resolved and restore only the chosen student’s own records',async()=>{
 const s=await setup();
 await s.enterNumber('99991');
 s.node('demandName').value='첫 학생';s.select();
 await s.enterNumber('99992');
 assert.equal(s.node('studentXlsx').disabled,true);
 assert.equal(s.node('studentPdf').disabled,true);
 s.node('studentXlsx').onclick();assert.equal(s.downloads.length,0);
 const provisional=await setup({storage:s.storage});
 assert.equal(provisional.node('demandNumber').value,'99991');
 s.node('switchDemandStudent').onclick();
 assert.equal(s.node('demandName').value,'');
 assert.doesNotMatch(s.node('demandGroups').innerHTML,/data-role="primary" checked/);
 s.node('demandName').value='둘째 학생';await s.emit('demandName','input');
 await s.enterNumber('99991');s.node('switchDemandStudent').onclick();
 assert.equal(s.node('demandName').value,'첫 학생');
 assert.match(s.node('demandGroups').innerHTML,/data-role="primary" checked/);
 await s.enterNumber('99993');s.node('correctDemandNumber').onclick();
 s.node('studentXlsx').onclick();
 assert.equal(s.downloads[0].records[0].studentNumber,'99993');
 assert.equal(s.downloads[0].records[0].name,'첫 학생');
 assert.deepEqual([...s.downloads[0].records[0].answers[0].primary],['a']);
});
test('reset requires checked drafts and the Korean confirmation phrase, and preserves other students and cohorts',async()=>{
 const s=await setup();
 await s.enterNumber('99991');
 s.node('demandName').value='첫 가상';s.select();
 await s.enterNumber('99992');s.node('switchDemandStudent').onclick();
 s.node('demandName').value='둘째 가상';await s.emit('demandName','input');
 s.node('demandPlan').value='incoming2025';await s.emit('demandPlan','change');
 await s.enterNumber('99993');
 s.node('demandName').value='셋째 가상';await s.emit('demandName','input');
 const saved=()=>JSON.parse(s.storage.get('anjwa.courseDemand.tabDraft.v1')).entries;
 const deleteKey=Object.keys(saved()).find(key=>saved()[key].number==='99993');
 s.node('demandResetButton').onclick();
 assert.equal(s.node('demandResetDialog').open,true);
 assert.doesNotMatch(s.node('demandResetOptions').innerHTML,/ checked/);
 s.node('demandResetPhrase').value='안좌고';
 await s.emit('demandResetForm','submit');assert.match(s.node('demandResetError').textContent,/체크/);
 s.resetSelection([deleteKey]);s.node('demandResetPhrase').value='2027';
 await s.emit('demandResetForm','submit');assert.equal(saved()[deleteKey].number,'99993');
 s.node('demandResetPhrase').value='안좌고';
 await s.emit('demandResetForm','submit');
 assert.equal(s.node('demandResetDialog').open,false);
 assert.equal(s.node('demandName').value,'');
 assert.equal(saved()[deleteKey],undefined);
 assert.deepEqual(Object.values(saved()).map(entry=>entry.number).sort(),['99991','99992']);
 const reloaded=await setup({storage:s.storage});
 assert.equal(reloaded.node('demandNumber').value,'');
 assert.equal(reloaded.node('demandName').value,'');
});
test('missing student fields focus the first omission and previews share the choice heading',async()=>{
 const s=await setup();
 s.node('studentXlsx').onclick();assert.equal(s.focused(),'demandNumber');
 await s.enterNumber('99991');
 s.node('studentXlsx').onclick();assert.equal(s.focused(),'demandName');
 s.node('demandName').value='가상';s.select();
 s.node('studentXlsx').onclick();
 s.node('studentPdf').onclick();
 assert.match(s.node('demandGroups').innerHTML,/1과목 중 1과목 선택 · 3학점/);
 assert.match(s.node('applicationPreview').innerHTML,/1과목 중 1과목 선택 · 3학점/);
 assert.match(s.node('printOnly').innerHTML,/1과목 중 1과목 선택 · 3학점/);
 assert.equal(s.printed(),1);
});
test('planner import skips changed credits and preserves the original stored plan',async()=>{
 const planner={plannerPlan:'incoming2026',plan:{2:{1:{regular:[{id:'a',credits:2}]}}},plannerStudentNumber:'99991'};
 const s=await setup({planner});s.node('importPlanner').onclick();assert.match(s.node('demandMessage').textContent,/확인이 필요한 1건/);assert.doesNotMatch(s.node('demandGroups').innerHTML,/data-role="primary" checked/);assert.equal(planner.plan[2][1].regular[0].credits,2);
});
test('changed curriculum keeps old tab drafts visible for reference without silently reapplying choices',async()=>{
 const original=await setup();original.node('demandNumber').value='99991';original.select();
 const data=JSON.parse(original.storage.get('anjwa.courseDemand.tabDraft.v1'));const [key,entry]=Object.entries(data.entries)[0],parts=JSON.parse(key);parts[2]='old-curriculum';delete data.entries[key];data.entries[JSON.stringify(parts)]=entry;original.storage.set('anjwa.courseDemand.tabDraft.v1',JSON.stringify(data));
 const fresh=await setup({storage:original.storage});assert.equal(fresh.node('previousDrafts').hidden,false);assert.match(fresh.node('previousDrafts').innerHTML,/과목 A/);assert.doesNotMatch(fresh.node('demandGroups').innerHTML,/data-role="primary" checked/);
 assert.ok(Object.keys(JSON.parse(fresh.storage.get('anjwa.courseDemand.tabDraft.v1')).entries).some(k=>k.includes('old-curriculum')));
});

test('plan import previews changes and preserves a filled group until explicit replacement', async () => {
 const planner={plannerPlan:'incoming2026',plan:{2:{1:{regular:[{id:'a',credits:3}]}}},plannerStudentNumber:'99991'};
 const s=await setup({planner});s.select();
 s.node('importPlanner').onclick();
 assert.match(s.node('plannerImportPreview').innerHTML,/2학년 1학기 선택 A · 1과목 중 1과목 선택 · 3학점/);
 assert.match(s.node('plannerImportPreview').innerHTML,/현재 우선 희망: 과목 A.*기존 입력 있음/s);
 s.node('mergePlannerImport').onclick();
 assert.match(s.node('demandMessage').textContent,/그대로/);
 assert.match(s.node('demandGroups').innerHTML,/data-course="a" data-role="primary" checked/);
 s.node('importPlanner').onclick();
 s.node('demandName').value='다른 임시 이름';
 await s.emit('demandName','input');
 s.node('replacePlannerImport').onclick();
 assert.match(s.node('demandMessage').textContent,/입력이 바뀌었습니다/);
});

test('application headings match the planner and restart lettering in each semester',async()=>{
 const course=(id,area,section,term,row,marker)=>({id,name:id,area,section,semesters:[term],markers:{[term]:marker},row,credits:2,deliveryMode:'classroom',offeringStatus:'classroom'});
 const courses=[
  course('a','예술','학교지정','2-1',1,'[택1] / 2'),
  course('b','예술','학교지정','2-1',2,'[택1] / 2'),
  course('c','사회','학생선택','2-1',3,'[택1] / 2'),
  course('d','과학','학생선택','2-1',4,'[택1] / 2'),
  course('e','교양','학생선택','2-2',5,'[택1] / 2')
 ];
 const s=await setup({courses});
 const html=s.node('demandGroups').innerHTML;
 assert.match(html,/선택 A · 예술 2과목 중 1과목 선택 · 2학점<\/h3>.*학교지정 선택 묶음/);
 assert.match(html,/선택 B · 2과목 중 1과목 선택 · 2학점/);
 assert.match(html,/2학년 2학기.*선택 A · 교양 1과목 중 1과목 선택 · 2학점/);
});
