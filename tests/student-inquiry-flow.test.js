'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path'),fs=require('node:fs'),vm=require('node:vm');
function setup() {
  const c={window:{}, document:{addEventListener(){},querySelector(){return null;},querySelectorAll(){return [];}},console,URL};
  const run=code=>vm.runInNewContext(code,c);
  for(const file of ['curriculum-data','student-data-model','recommendation-data','subject-guide-data','subject-detail-data','subject-supplement-data','subject-classroom-data','subject-profile','course-designer-data','topic-data','topic-stem-society-data','topic-arts-language-data','topic-data-loader','app'])
    run(fs.readFileSync(path.join(__dirname,'..',file+'.js'),'utf8'));
  return {c,run};
}
test('every activity in a course detail can also be found with its course name',()=>{
  const {c,run}=setup(),w=c.window;
  const catalogue=require('../subject-library.js').buildCatalogue(w.ANJWA_CURRICULUM_DATA,w.ANJWA_SUBJECT_GUIDE,w.ANJWA_COURSE_DESIGNER,{topics:w.ANJWA_TOPIC_DATA,classroom:w.ANJWA_SUBJECT_CLASSROOM_PLANS});
  const all=run('getTopicRecords()');
  assert.equal(new Set(all.map(t=>t.id)).size,all.length);
  assert.equal(all.filter(t=>t.classroom).length,22);
  let tested=0;
  for(const r of catalogue) {
    const expected=[...(r.profile.activityGuides||[]),...(r.profile.classroomPlan?.activityPlans||[])];
    if(!expected.length) continue;
    c.name=r.name;
    const hits=run('getFilteredTopicRecords({area:"all",subject:"all",level:"all",grade:"all",query:name})');
    const filtered=run('getFilteredTopicRecords({area:"all",subject:name,level:"all",grade:"all",query:""})');
    for(const activity of expected){
      assert.ok(hits.some(h=>h.title===activity.title), r.id+' search '+activity.title);
      assert.ok(filtered.some(h=>h.title===activity.title), r.id+' dropdown '+activity.title);
    }
    tested++;
  }
  assert.ok(tested>=177);
  assert.ok(run('getFilteredTopicRecords({area:"all",subject:"all",level:"all",grade:"all",query:"상대 지수표"}).some(t=>t.id==="earth-elnino-revise-prediction")'));
  console.log('Subject details linked to topic search:',tested);
});
test('school year, cohort and example grade are independent and do not modify official plans',()=>{
  const {run}=setup();
  assert.ok(run('topicOfferingMatches({subject:"대수"},"general/incoming2027/2")'));
  assert.ok(!run('topicOfferingMatches({subject:"대수"},"general/incoming2027/1")'));
  assert.ok(run('topicOfferingMatches({subject:"사무행정"},"military/incoming2026/2")'));
  assert.ok(!run('topicOfferingMatches({subject:"사무행정"},"general/incoming2026/2")'));
  assert.ok(!run('topicOfferingMatches({classroom:true,subject:"영어Ⅰ"},"general/incoming2024/2")'));
  const query='getFilteredTopicRecords({area:"all",subject:"all",level:"all",grade:"1",query:"",includeUnassigned:';
  assert.ok(run(query+'true}).length')>run(query+'false}).length'));
  assert.ok(run(query+'false}).every(t=>t.grade===1||t.grades?.includes(1))'));
});
test('recommendation heading opens the first recommended semester rather than an unrelated earlier group',()=>{
  const {run}=setup();
  const term=selection=>run('state.courseDesignerPlan="incoming2026";getCourseDesignerNextChoiceTerm({plan:curriculumData.plans.incoming2026},'+selection+')');
  assert.equal(term('{"2":[],"3":[{course:{semesters:["3-1"]}}]}'),'3-1');
  assert.equal(term('{"2":[{course:{semesters:["2-2"]}}]}'),'2-2');
  assert.equal(term('{"1":[{course:{semesters:["1-2"]}}]}'),'');
});
test('self-evaluation uses department-specific course lists and draft keys without renaming older entries',()=>{
  const {run}=setup();
  run('state.selfEvalPlan="incoming2026";state.selfEvalDepartment="general";getSelfEvaluationEntry().question="일반 질문"');
  assert.equal(run('selfEvaluationEntryPlanKey()'),'incoming2026');
  assert.equal(run('state.selfEvalDepartment="military";getSelfEvaluationEntry().question'),'');
  assert.ok(run('getSelfEvaluationCourses().some(c=>topicSubjectKey(c.name)==="사무행정")'));
  run('getSelfEvaluationEntry().question="회의록 질문"');
  assert.equal(run('state.selfEvalDepartment="general";getSelfEvaluationEntry().question'),'일반 질문');
});

test('each career has an actual elective for each cohort, including 2015 subject links',()=>{
  const {run}=setup();
  const result=run(`plannerPlanOrder.flatMap(plan=>courseDesignerData.interests.map(interest=>{
    state.courseDesignerPlan=plan;
    state.courseDesignerInterests=[interest.id];
    const context=buildCourseDesignerContext();
    const rows=Object.values(getCourseDesignerOptionSelections(context,"balanced")).flat();
    return {plan,id:interest.id,rows:rows.map(c=>({name:c.course.name,
      real:context.plan.courses.includes(c.course)&&isPlannerChoiceCourse(c.course),
      linked:isCourseDesignerLinkedSubject(c),source:getCourseDesignerPrimarySource(c)
    }))};
  }))`);
  assert.equal(result.length,144);
  for(const {id,plan,rows} of result){
    assert.ok(rows.length && rows.every(c=>c.real),plan+' '+id);
    assert.ok(rows.every(c=>!c.linked || !c.source.startsWith('official-')),plan+' '+id);
  }
  for(const [id,name] of [['education_english','영어 회화'],['education_language','언어와 매체'],['education','사회·문화']]){
    assert.ok(result.find(c=>c.id===id && c.plan==='incoming2024').rows.some(r=>r.name===name && r.linked));
  }
});
test('classroom activities have independent introductions and the filters distinguish class year from example year',()=>{
  const {run}=setup();
  assert.ok(run('getTopicRecords().filter(t=>t.classroom).every(t=>!t.steps.includes(t.method)&&t.reflection&&!t.area.includes("\\n"))'));
  assert.equal(run('getFilteredTopicRecords({area:"all",subject:"all",level:"all",grade:"all",query:"공통국어1",offering:"general/incoming2027/2"}).length'),0);
  assert.match(run('getCurriculumViewLabel("current2026")'),/2026학년도 전체 학년/);
  assert.match(run('getCurriculumViewLabel("incoming2026")'),/2026학년도 입학.*3년/);
});
