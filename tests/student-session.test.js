"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

function memory() {
  const values = new Map();
  return {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: key => values.delete(key)
  };
}
function load(files, localStorage) {
  const context = vm.createContext({
    localStorage, window: {dispatchEvent() {}}, CustomEvent: class {},
    document: { addEventListener() {}, querySelector() {return null}, querySelectorAll() {return []} }
  });
  for (const file of files) vm.runInContext(fs.readFileSync(path.join(__dirname, "..", file), "utf8"), context);
  return context;
}
const store = storage => load(["consultation-card-store.js"], storage).window.ConsultationCardStore;
const designer = storage => {
  const ctx = load(["curriculum-data.js","student-data-model.js","course-designer-data.js","app.js"], storage);
  return source => vm.runInContext(source, ctx);
};

test("switching students separates consultation fields, grades, backups, correction and file data", () => {
  const storage = memory();
  const card = store(storage);
  card.selectStudent("30171");
  card.updateDocument({overallOpinion:"A"});
  card.updateConsultation(0, {notes:"A note"});
  card.setReferenceGrade("3.30");
  card.backupBeforeTeacherFeedback();
  card.selectStudent("30172");
  assert.equal(card.exportData().overallOpinion,"");
  assert.equal(card.read().consultations[0].notes,"");
  assert.equal(card.feedbackBackups().length,0);
  assert.ok(!card.referenceGrade());
  card.updateDocument({overallOpinion:"B"});
  assert.throws(() => card.selectStudent("30171", true));
  assert.throws(() => card.importData({slots:[], studentNumber:"30171"}));
  assert.equal(card.read().overallOpinion,"B");
  card.selectStudent("30173", true);
  assert.equal(card.hasStudent("30172"),false);
  assert.equal(card.read().overallOpinion,"B");
  card.clear();
  assert.equal(card.hasStudent("30173"),false);
  const next = store(storage);
  assert.equal(next.read().studentNumber,"");
  next.selectStudent("30171");
  assert.equal(next.read().overallOpinion,"A");
  assert.equal(next.read().consultations[0].notes,"A note");
  assert.equal(next.feedbackBackups().length,1);
  assert.equal(next.referenceGrade(),"3.30");
});
test("legacy consultation drafts require an explicit match and unnamed drafts are never auto-opened", () => {
  const storage = memory(), card=store(storage);
  storage.setItem(card.STORAGE_KEY,JSON.stringify({studentNumber:"30111",overallOpinion:"legacy"}));
  assert.equal(store(storage).read().overallOpinion,"");
  card.selectStudent("30112");
  assert.equal(card.read().overallOpinion,"");
  card.selectStudent("30111");
  assert.equal(card.read().overallOpinion,"legacy");
  storage.setItem(card.STORAGE_KEY,JSON.stringify({studentNumber:"",overallOpinion:"unassigned"}));
  card.selectStudent("");
  assert.equal(card.read().overallOpinion,"");
  card.selectStudent("",false,true);
  assert.equal(card.read().overallOpinion,"unassigned");
});
test("changing career owner clears interests and reasons and preserves named drafts across reloads", () => {
  const storage=memory(), run=designer(storage);
  const id=run('courseDesignerData.interests[0].id');
  storage.setItem(run('COURSE_DESIGNER_STORAGE_KEY'), JSON.stringify({
    studentNumber:"10171", status:"clear", interests:[id], generated:true, decisions:{a:{reason:"A"}}
  }));
  assert.equal(run("state.courseDesignerStudentNumber"),"");
  run('openDesignerDraft("10171")');
  assert.equal(run('state.courseDesignerDecisions.a.reason'),"A");
  run('openDesignerDraft("10172")');
  assert.equal(run('state.courseDesignerInterests.length'),0);
  assert.equal(run('Object.keys(state.courseDesignerDecisions).length'),0);
  run('state.courseDesignerDecisions.b={reason:"B"}; saveCourseDesignerState()');
  assert.throws(()=>run('openDesignerDraft("10171",true)'));
  run('openDesignerDraft("10173",true)');
  assert.equal(run('readDesignerDraft("10172")'),null);
  const reopen=designer(storage);
  assert.equal(reopen('state.courseDesignerInterests.length'),0);
  reopen('openDesignerDraft("10173")');
  assert.equal(reopen("state.courseDesignerDecisions.b.reason"),"B");
  reopen('openDesignerDraft("10171")');
  assert.equal(reopen("state.courseDesignerDecisions.a.reason"),"A");
  assert.equal(reopen('state.courseDesignerInterests[0]'),id);
});
