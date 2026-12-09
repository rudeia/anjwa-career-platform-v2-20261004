"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "..");
const summaryElement = { innerHTML: "" };
const elements = new Map([["#curriculumSummary", summaryElement]]);
function element(selector) {
  if (!elements.has(selector)) elements.set(selector, {
    value: "", innerHTML: "", textContent: "", listeners: {},
    addEventListener(name, callback) { this.listeners[name] = callback; }
  });
  return elements.get(selector);
}
const context = {
  window: {},
  console: { warn() {} },
  document: {
    addEventListener() {},
    querySelector: element,
    querySelectorAll() { return []; }
  }
};

vm.runInNewContext(fs.readFileSync(path.join(root, "curriculum-data.js"), "utf8"), context);
vm.runInNewContext(fs.readFileSync(path.join(root, "student-data-model.js"), "utf8"), context);
vm.runInNewContext(fs.readFileSync(path.join(root, "app.js"), "utf8"), context);

for (const [plan, grade] of Object.entries({
  incoming2027: "1",
  incoming2026: "1",
  incoming2025: "2",
  incoming2024: "3"
})) {
  assert.equal(vm.runInNewContext(`currentCurriculumGradeByPlan.${plan}`, context), grade);
}

for (const plan of ["incoming2027", "incoming2026", "incoming2025"]) {
  assert.doesNotThrow(() => vm.runInNewContext(
    `renderCurriculumSummary(curriculumData.plans.${plan}, ["2-1"], [])`, context
  ));
  assert.match(summaryElement.innerHTML, new RegExp(`${plan === "incoming2027" ? 30 : 29}</b>교과 이수학점`));
}

vm.runInNewContext('renderCurriculumSummary({courses: []}, ["1-1"], [])', context);
assert.match(summaryElement.innerHTML, /-<\/b>교과 이수학점/);

// Mobile input events update the table even when browser storage cannot be written.
vm.runInNewContext('saveState = () => { throw new Error("storage unavailable"); }; bindCurriculumControls();', context);
function select(id, value, event = "input") {
  const target = element("#" + id);
  target.value = value;
  target.listeners[event]({ target });
}
select("curriculumPlan", "incoming2027");
select("curriculumGrade", "2");
select("curriculumSemester", "2");
assert.equal(element("#curriculumGrade").value, "2");
assert.equal(element("#curriculumSemester").value, "2");
assert.match(element("#curriculumTableBody").innerHTML, /문학/);
assert.doesNotMatch(element("#curriculumTableBody").innerHTML, /공통국어1/);
select("curriculumGrade", "3", "change");
assert.match(element("#curriculumTableBody").innerHTML, /스포츠 문화/);
select("curriculumScope", "grade");
assert.match(element("#curriculumTableBody").innerHTML, /화법과 언어/);
assert.match(element("#curriculumTableBody").innerHTML, /스포츠 문화/);

for (const plan of ["current2026", "incoming2027", "incoming2026", "incoming2025", "incoming2024"]) {
  select("curriculumPlan", plan);
  for (const scope of ["semester", "grade", "semesterAllGrades", "plan"]) {
    select("curriculumScope", scope);
    for (const grade of ["1", "2", "3"]) {
      select("curriculumGrade", grade);
      for (const semester of ["1", "2"]) {
        select("curriculumSemester", semester);
        assert.doesNotMatch(summaryElement.innerHTML, /<b>-<\/b>/);
        assert.ok(element("#curriculumTableBody").innerHTML.includes("<tr"));
      }
    }
  }
}

context.localStorage = {
  getItem: () => JSON.stringify({activeCurriculumPlan: "incoming2027", activeCurriculumScope: "semester",
    curriculumGrade: "3", curriculumSemester: "2"})
};
vm.runInNewContext('loadState(); renderCurriculumPlanOptions(); renderCurriculum();', context);
assert.equal(element("#curriculumGrade").value, "3");
assert.equal(element("#curriculumSemester").value, "2");
assert.match(element("#curriculumTableBody").innerHTML, /스포츠 문화/);

vm.runInNewContext(
  'renderCurriculumSummary(curriculumData.plans.current2026, ["1-1"], [])', context
);
assert.match(summaryElement.innerHTML, /31<\/b>교과 이수학점/);
assert.match(summaryElement.innerHTML, /총 34학점/);

// Independent semester toggles retain one selection and update mobile rows immediately.
vm.runInNewContext('state.activeCurriculumPlan="incoming2027"; state.activeCurriculumScope="semester"; state.curriculumGrade="1"; state.curriculumSemesters=["1"]; toggleCurriculumSemester("2");', context);
assert.equal(vm.runInNewContext('state.curriculumSemesters.join(",")', context), "1,2");
assert.match(summaryElement.innerHTML, /63학점/);
assert.match(element("#curriculumMobileList").innerHTML, /공통국어1/);
assert.match(element("#curriculumMobileList").innerHTML, /공통국어2/);
vm.runInNewContext('toggleCurriculumSemester("1");', context);
assert.equal(vm.runInNewContext('state.curriculumSemesters.join(",")', context), "2");
assert.doesNotMatch(element("#curriculumMobileList").innerHTML, /공통국어1/);
assert.match(element("#curriculumMobileList").innerHTML, /공통국어2/);
vm.runInNewContext('toggleCurriculumSemester("2");', context);
assert.equal(vm.runInNewContext('state.curriculumSemesters.join(",")', context), "2");
vm.runInNewContext('state.activeCurriculumScope="semesterAllGrades"; renderCurriculum();', context);
assert.equal((summaryElement.innerHTML.match(/v2-credit-line/g) || []).length, 3);
assert.match(summaryElement.innerHTML, /32학점/);
assert.match(summaryElement.innerHTML, /32학점/);
// Persisted two-semester selection survives reload.
context.localStorage.getItem = () => JSON.stringify({activeCurriculumPlan: "incoming2027", activeCurriculumScope: "semester", curriculumGrade: "2", curriculumSemesters: ["1", "2"]});
vm.runInNewContext('loadState(); renderCurriculum();', context);
assert.equal(vm.runInNewContext('state.curriculumSemesters.join(",")', context), "1,2");
assert.match(summaryElement.innerHTML, /65학점/);
console.log("curriculum filter tests passed");

// Searching a cohort across all grades leaves the normal view at its original term.
vm.runInNewContext('state.activeCurriculumScope="semester"; state.curriculumGrade="1"; state.curriculumSemesters=["1"]; state.curriculumSemester="1";', context);
select("curriculumPlan", "incoming2027");
select("curriculumSearchScope", "all", "change");
select("curriculumSearch", "생태와 환경");
assert.match(element("#curriculumSearchStatus").textContent, /2027학년도 입학생.*1~3학년 전체.*1과목/);
assert.match(element("#curriculumMobileList").innerHTML, /3학년 2학기.*생태와 환경/);
assert.equal(element("#curriculumGrade").value, "1");
assert.equal(element("#curriculumSemester").value, "1");
select("curriculumSearchScope", "view", "change");
assert.match(element("#curriculumMobileList").innerHTML, /해당 조건에 맞는 과목이 없습니다/);
assert.equal(element("#curriculumSearchAll").hidden, false);
element("#curriculumSearch").focus = () => {};
element("#curriculumSearchAll").listeners.click();
assert.match(element("#curriculumMobileList").innerHTML, /생태와 환경/);
select("curriculumPlan", "incoming2026");
assert.match(element("#curriculumMobileList").innerHTML, /해당 조건에 맞는 과목이 없습니다/);
assert.match(element("#curriculumSearchStatus").textContent, /2026학년도 입학생/);
select("curriculumPlan", "incoming2027");
select("curriculumSearch", "");
assert.equal(element("#curriculumGrade").value, "1");
assert.equal(element("#curriculumSemester").value, "1");
assert.doesNotMatch(element("#curriculumMobileList").innerHTML, /생태와 환경/);

function followups(planKey, fieldNames) {
  return JSON.parse(vm.runInNewContext(`
    state.plannerDepartment = "general";
    state.plannerPlan = ${JSON.stringify(planKey)};
    state.plan = createEmptyPlan();
    for (const name of ${JSON.stringify(fieldNames)}) {
      const course = getPlannerCurriculumPlan().courses.find(item => item.name === name);
      const [grade, semester] = course.semesters[0].split("-");
      state.plan[grade][semester].regular.push({id:course.id});
    }
    JSON.stringify(getPlannerScienceFollowups().map(({base, candidates}) =>
      [base.name, candidates.map(({course, term}) => [course.name, term])]));
  `, context));
}

const recommendations = Object.fromEntries(followups("incoming2027", ["(온) 물리학", "(온) 화학", "생명과학", "지구과학"]));
assert.deepEqual(recommendations["(온) 물리학"], [["(온) 역학과 에너지", "2-2"], ["(온) 전자기와 양자", "3-1"]]);
assert.deepEqual(recommendations["(온) 화학"], [["(온) 물질과 에너지", "2-2"], ["(온) 화학 반응의 세계", "3-1"]]);
assert.deepEqual(recommendations["생명과학"], [["세포와 물질대사", "3-1"]]);
assert.deepEqual(recommendations["지구과학"], [["지구시스템과학", "2-2"], ["행성우주과학", "3-2"]]);
assert.deepEqual(followups("incoming2025", ["(온) 물리학"]), [["(온) 물리학", [["(온) 역학과 에너지", "3-1"]]]]);
assert.deepEqual(followups("incoming2024", ["화학Ⅰ"]), [["화학Ⅰ", [["화학Ⅱ", "3-1"]]]]);
assert.deepEqual(followups("incoming2027", []), []);
