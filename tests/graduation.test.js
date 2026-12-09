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
    localStorage: {getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value)},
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
