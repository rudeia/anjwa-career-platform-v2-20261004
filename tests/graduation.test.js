'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const G = require('../graduation.js');

function loadApp() {
  const storage = new Map();
  const ctx = {
    localStorage: {getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value), removeItem: key => storage.delete(key)},
    window: { AnjwaGraduation: G, AnjwaPlannerValidation: require('../planner-validation.js') },
    document: {addEventListener() {}, querySelector() { return null; }, querySelectorAll() { return []; }},
    console
  };
  for (const file of ['curriculum-data.js', 'student-data-model.js', 'app.js']) {
    vm.runInNewContext(fs.readFileSync(path.join(__dirname, '..', file), 'utf8'), ctx);
  }
  return source => vm.runInNewContext(source, ctx);
}

function complete(run, department, year) {
  return run(`
    state.plannerDepartment = "${department}";
    state.plannerPlan = "incoming${year}";
    state.plan = createEmptyPlan();
    for (const group of buildCurriculumChoiceGroups(getPlannerCurriculumPlan().courses, curriculumSemesterOrder)) {
      const [grade,semester] = group.semesterKey.split('-');
      const limit = getPlannerChoiceLimit(group);
      state.plan[grade][semester].regular.push(...group.courses.filter(c => c.creditTreatment !== 'separate').slice(0,limit)
        .map(course => ({id:course.id,credits:getPlannerCourseCredits(course,grade,semester)})));
    }
    getGraduationResult();
  `);
}

test('all available cohorts can finish the six-semester plan', () => {
  const run = loadApp();
  const partial = run('getGraduationResult()');
  assert.equal(partial.ready, false);
  assert.match(partial.missing.join(' '), /2학년 1학기.*선택 A/);
  for (const [dept, year] of [['general', 2024], ['general', 2025], ['general', 2026], ['general', 2027],
    ['military', 2025], ['military', 2026], ['military', 2027]]) {
    const result = complete(run, dept, year);
    assert.equal(result.ready, true, `${dept} ${year}: ${result.missing.join(', ')}`);
    assert.equal(result.checks.find(check => check.key === 'creative').value, 18);
    assert.equal(result.checks.find(check => check.key === 'total').target, 192);
    assert.equal(result.checks.some(check => check.key === 'vocational'), dept === 'military');
  }
  assert.equal(G.rule(2024, 'general').groups.korean, 10);
  assert.equal(G.rule(2026, 'general').groups.korean, 8);
  assert.equal(G.rule(2026, 'military').groups.vocational, 80);
});

test('the graduation choice links skip completed groups and keep semester-specific group IDs', () => {
  const run = loadApp();
  const result = run(`
    state.plannerDepartment = "general";
    state.plannerPlan = "incoming2026";
    state.plan = createEmptyPlan();
    const firstTermGroups = getPlannerChoiceGroupsForGrade('2').filter(group => group.semesterKey === '2-1');
    for (const group of firstTermGroups) {
      state.plan['2']['1'].regular.push(...group.courses.slice(0, getPlannerChoiceLimit(group))
        .map(course => ({id:course.id, credits:getPlannerCourseCredits(course, '2', '1')})));
    }
    getGraduationResult();
  `);
  const [first] = result.choiceNeeds;
  assert.equal(first.term, '2-2');
  assert.equal(first.id, '2-2-choice-1');
  assert.equal(first.remaining, 1);
  assert.equal(result.choiceNeeds.some(choice => choice.term === '2-1'), false);
});

test('only recognized outside credits count, transferred terms replace plan courses and duplicates are flagged', () => {
  const run = loadApp();
  complete(run, 'general', 2026);
  const result = run(`
    Object.assign(getGraduationRecords(), {
      transferEnabled:true, transferStart:'1-2',
      transfer:[
        {term:'1-1',name:'공통국어1',group:'korean',credits:4,recognized:true},
        {term:'1-1',name:'이전 생활과학',group:'science',credits:3,recognized:false},
        {term:'1-1',name:'창체',group:'creative',credits:3,recognized:true}
      ],
      external:[
        {term:'1-1',name:'이전 학기 온라인 과목',group:'art',credits:3,recognized:true},
        {term:'2-1',name:'온라인 음악',group:'art',credits:2,recognized:true},
        {term:'2-1',name:'온라인 합창',group:'art',credits:2,recognized:false},
        {term:'2-1',name:'(온) 미술 창작',group:'art',credits:2,recognized:true}
      ]
    });
    getGraduationResult();
  `);
  assert.equal(result.ready, true);
  assert.deepEqual(Array.from(result.termRows['1-1'], item => item.origin), ['이전 학교','이전 학교','이전 학교']);
  assert.equal(result.termRows['2-1'].find(item => item.name === '온라인 음악').eligible, true);
  assert.equal(result.termRows['2-1'].find(item => item.name === '온라인 합창').eligible, false);
  assert.match(result.pending.join(' '), /이전 생활과학.*학교 확인 필요/);
  assert.match(result.pending.join(' '), /미술 창작.*중복/);
});

test('partial print remains available and the final layout puts results before the three-year plan', () => {
  const run = loadApp();
  const partial = run('buildMineCurriculumPrintDocument("99991",{display:"가상"},"부분","2-1")');
  assert.match(partial, /<h3>2학년 1학기/);
  assert.doesNotMatch(partial, /<h3>2학년 2학기|<h3>1학년 1학기|졸업 학점 점검 결과/);
  complete(run, 'military', 2026);
  const final = run('buildMineCurriculumPrintDocument("99991",{display:"가상"},"최종","all",getGraduationResult())');
  assert.match(final, /졸업 학점 점검 결과[\s\S]+직업계열[\s\S]+전문 교과[\s\S]+3년 교육과정 편성안/);
  assert.match(final, /\.graduation-plan \{ break-before: page; \}/);
});

test('switching and reloading departments preserves each plan and the original general application format', () => {
  const run = loadApp();
  const stored = run(`
    saveStudentScreenState = () => {};
    renderCoursePool = () => {};
    renderPlanner = () => {};
    const choose = name => {
      const course = getPlannerCurriculumPlan().courses.find(item => item.name === name);
      state.plan['2']['1'].regular.push({id:course.id,credits:getPlannerCourseCredits(course,'2','1')});
    };
    choose('미술 창작');
    saveState(false);
    switchPlannerDepartment('military');
    choose('실생활 영어 회화');
    saveState(false);
    loadState();
    ({
      military:state.plan['2']['1'].regular[0].snapshot.name,
      application:JSON.parse(localStorage.getItem(STORAGE_KEY)).plan['2']['1'].regular[0].snapshot.name
    });
  `);
  assert.equal(stored.military, '실생활 영어 회화');
  assert.equal(stored.application, '미술 창작');
  assert.equal(run("switchPlannerDepartment('general'); state.plan['2']['1'].regular[0].snapshot.name"), '미술 창작');
});

test('changing a planner student loads that student’s plan and graduation records only', () => {
  const run = loadApp();
  complete(run, 'general', 2026);
  const first = run(`
    renderCoursePool = () => {};
    renderPlanner = () => {};
    commitPlannerStudentNumber({value:'09901'});
    getGraduationRecords().external.push({term:'2-1',name:'기존 학생만 이수',group:'art',credits:2,recognized:true});
    saveState(false);
    getPlannedItemsForSemester('2','1').length;
  `);
  assert.ok(first > 0);
  const second = run(`
    commitPlannerStudentNumber({value:'09902'});
    loadSavedPlannerSelection();
    [state.plannerStudentNumber,getPlannedItemsForSemester('2','1').length,getGraduationRecords().external.length,
      JSON.parse(localStorage.getItem(STORAGE_KEY)).plan['2']['1'].regular.length];
  `);
  assert.deepEqual(Array.from(second), ['09902', 0, 0, 0]);
  assert.equal(run(`commitPlannerStudentNumber({value:'09901'}); loadState(); getGraduationRecords().external[0].name;`), '기존 학생만 이수');
  assert.equal(run(`getPlannedItemsForSemester('2','1').length`), first);
});

test('unreconciled source terms block final outputs and suppress inflated check totals', () => {
  const run = loadApp();
  const result = complete(run, 'general', 2024);
  assert.deepEqual(Array.from(result.unresolvedTerms), ['3-1','3-2']);
  assert.equal(result.termRows['2-1'].reduce((sum, item) => sum + (item.eligible ? item.credits : 0), 0), 32);
  const message = run('graduationResultMarkup(getGraduationResult())');
  assert.match(message, /편성표 학교 확인 필요/);
  assert.doesNotMatch(message, /총 이수 학점|기준을 충족합니다/);
  assert.throws(() => G.createSubmission({studentNumber:'09901',year:2024,department:'general',result}), /완료한 뒤/);
});

test('transfer review notices a missing common course and accepts a recognized basic alternative', () => {
  const run = loadApp();
  complete(run, 'general', 2026);
  const result = run(`
    const original = getGraduationResult();
    const records=getGraduationRecords();
    records.transferEnabled=true; records.transferStart='2-1';
    records.transfer=['1-1','1-2'].flatMap(term=>original.termRows[term].filter(item=>item.eligible).map(item=>({
      term, name:item.name.replace('공통수학1','기본수학1').replace('공통수학2','인정된 다른 수학'),
      credits:item.credits,group:item.group,recognized:true
    })));
    getGraduationResult();
  `);
  assert.equal(result.checks.find(check => check.key === 'math').gap, 0);
  assert.match(result.pending.join(' '), /공통수학2.*학교 확인 필요/);
  assert.doesNotMatch(result.pending.join(' '), /공통수학1/);
});

test('online and vacation-campus records share the semester limit without counting timetable courses', () => {
  const run = loadApp();
  complete(run, 'general', 2026);
  const result = run(`
    const outside = getGraduationRecords().external;
    outside.push(
      {term:'2-1',name:'가상 온라인 과목',group:'art',credits:4,recognized:true},
      {term:'2-1',name:'가상 꿈키움 과목',group:'science',credits:4,recognized:true,program:'campus'},
      {term:'2-2',name:'다음 학기 꿈키움 과목',group:'science',credits:2,recognized:false,program:'campus'}
    );
    const before=getGraduationResult();
    const scheduled=before.termRows['2-1'].find(row=>row.origin==='편성표'&&row.name.includes('(온)'));
    if(scheduled) outside.push({term:'2-1',name:scheduled.name,group:'science',credits:2,recognized:true});
    const withDuplicate=getGraduationResult();
    outside.push({term:'2-1',name:'세 번째 과목',group:'art',credits:2,recognized:true,program:'campus'});
    ({before,withDuplicate,after:getGraduationResult()});
  `);
  const {before, withDuplicate, after} = result;
  const online = before.termRows['2-1'].find(row => row.name === '가상 온라인 과목');
  const campus = before.termRows['2-1'].find(row => row.name === '가상 꿈키움 과목');
  assert.equal(online.origin, '방과후 온라인 공동교육과정');
  assert.equal(campus.origin, '방학 중 꿈키움캠퍼스');
  assert.equal(online.eligible && campus.eligible, true);
  assert.equal(before.checks[0].value, withDuplicate.checks[0].value);
  assert.equal(before.termRows['2-2'].find(row => row.name === '다음 학기 꿈키움 과목').eligible, false);
  assert.match(after.pending.join(' '), /세 번째 과목.*한도 2과목.*학교 확인/);
  assert.equal(after.termRows['2-1'].find(row => row.name === '가상 꿈키움 과목').eligible, false);
  assert.equal(after.checks[0].value, before.checks[0].value - 8);
});

test('legacy cohorts use credits for the outside-class limit and pending records still use capacity', () => {
  const records = G.readRecords([
    {term:'2-1',name:'가상 온라인',credits:3},
    {term:'2-1',name:'가상 방학',credits:4,program:'campus'},
    {term:'2-2',name:'다른 학기',credits:3,program:'campus'}
  ]);
  assert.deepEqual(G.externalUsage(2024, records, '2-1'), {used:7, maximum:6, unit:'학점'});
  assert.deepEqual(G.externalUsage(2026, records, '2-1'), {used:2, maximum:2, unit:'과목'});
  assert.deepEqual(G.externalUsage(2026, records, '2-2'), {used:1, maximum:2, unit:'과목'});
  assert.equal(G.externalUsage(2026, records, '2-1', ['(온) 가상 온라인']).used, 1);
});
