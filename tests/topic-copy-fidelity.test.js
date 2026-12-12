'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const c={window:{}};vm.runInNewContext(fs.readFileSync(path.join(__dirname,'..','topic-data.js'),'utf8'),c);
const topic=id=>c.window.ANJWA_TOPIC_DATA.topics.find(t=>t.id===id);
test('AI score activity measures accuracy by confidence in the supplied prediction table',()=>{
 const t=topic('info-ai-error');assert.match(t.method,/확신도가 같은.*예측한 답과 정답.*정답률/);assert.doesNotMatch(t.method,/임계값|정답으로 분류할/);assert.match(t.method,/가상/);assert.match(t.output,/확인한 점/);assert.match(t.output,/추가로 필요한/);
});
test('writing deliverables retain sources, agreement records and reasons for classification',()=>{
 assert.match(topic('kor-reading-argument').output,/출처/);
 assert.match(topic('kor-media-language').output,/분류 기준표/);assert.match(topic('kor-media-language').output,/일치·불일치/);
 assert.match(topic('edu-feedback-learning').output,/분류와 그 이유/);
});
test('sensitivity results and measurement-error analysis remain required deliverables',()=>{
 assert.match(topic('geo-medical-access').method,/비중을 바꾼.*표시/);
 assert.match(topic('science-salt-g2').output,/오차/);assert.match(topic('science-salt-g2').output,/편차/);
});
test('all areas have executable classroom inquiries, and subject-specific extensions reach the entire catalogue',()=>{
 const w=c.window;
 for(const file of ['topic-stem-society-data.js','topic-arts-language-data.js','topic-data-loader.js'])
  vm.runInNewContext(fs.readFileSync(path.join(__dirname,'..',file),'utf8'),c);
 const data=w.ANJWA_TOPIC_DATA,topics=data.topics;
 const examples=topics.filter(t=>t.origin==='classroom-example');
 assert.equal(new Set(examples.map(t=>t.subject)).size,29);
 assert.equal(examples.length,29);
 for(const subject of ['물리학','보건','문학','회계 실무','인사','논술'])assert.ok(examples.some(t=>t.subject===subject),subject);
 const subjects=new Set(topics.map(t=>t.subject));
 assert.equal(subjects.size,85);
 for(const subject of subjects)assert.ok(topics.some(t=>t.subject===subject && t.level==='심화'),subject);
 for(const t of topics){
  assert.ok(t.materials||t.preparation,t.id);
  assert.doesNotMatch(t.materials||t.preparation,/자료의 출처·시점·단위와 비교 기준을 먼저 적습니다|연구 검증이나 대학 평가역량 진단으로 표시/,t.id);
  for(const id of t.sourceIds||[]) assert.notEqual(t.limits,data.researchSources[id].transferLimit,t.id);
 }
 const designs=['soc-culture-peer','sci-bio-enzyme','math-waiting-g1','geo-ferry-access-g2','info-recommend-fair-g2','tech-food-logistics-g1','art-soundscape-g2','kor-language-history-evidence','src-molecule-spatial-model'];
 for(const id of designs){const t=topic(id); assert.ok(t.steps.length>=3&&t.concepts.length>=2&&t.measure&&t.materials&&t.output&&t.limits,id)}
 assert.match(topic('info-recommend-fair-g2').steps.join(' '),/분모/);
 assert.match(topic('earth-elnino-revise-prediction').reflection,/유지하거나 바꾼/);
});
