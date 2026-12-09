(async()=>{
'use strict';const D=AnjwaDemand,F=AnjwaDemandFiles,$=id=>document.getElementById(id),e=D.esc,teacher=document.body.hasAttribute('data-demand-teacher');let ctx,answers={},candidates=new Map(),resolved=new Map(),generation=0,legacyCtx,activeBatch='';const batches=new Map();
const planSubmissions = new Map();
const model=window.ANJWA_STUDENT_MODEL.curriculum,plans=model.plans;
function message(s){$('demandMessage').textContent=s;}
function selectedRecords(){return [...candidates].flatMap(([key,items])=>items.length===1?[items[0]]:resolved.has(key)?[items[resolved.get(key)]]:[]);}
function conflicts(){return [...candidates].filter(([key,items])=>items.length>1&&!resolved.has(key)).length;}
const isConditional=c=>c.deliveryMode==='online'||c.offeringStatus==='review';
const DRAFT_KEY='anjwa.courseDemand.tabDraft.v1';
let draftStore={entries:{}},dirty=false,downloadedSignature='',contextBusy=false;
if(!teacher){try{const saved=JSON.parse(sessionStorage.getItem(DRAFT_KEY)||'null');if(saved&&saved.entries&&typeof saved.entries==='object')draftStore=saved;}catch{message('이 탭의 임시저장 내용을 읽지 못했습니다. 저장한 엑셀이 있으면 불러오세요.');}}
function draftKey(context){return JSON.stringify([context.planKey,context.grade,context.version]);}
function studentSignature(){return JSON.stringify([ctx?.round,$('demandNumber').value,$('demandName').value,$('demandStatus').value,answers]);}
function hasStudentInput(){return !!($('demandNumber').value||$('demandName').value||$('demandStatus').value==='withdrawn'||Object.values(answers).some(a=>a.decision!=='unknown'||a.primary.length||a.alternative.length));}
function clearPreview(){ $('applicationPreview').innerHTML='';if($('printOnly'))$('printOnly').innerHTML=''; }
function rememberDraft(){
 if(teacher||!ctx)return;
 dirty=hasStudentInput()&&studentSignature()!==downloadedSignature;
 const entry={number:$('demandNumber').value,name:$('demandName').value,status:$('demandStatus').value,answers:structuredClone(answers),context:D.snapshot(ctx),downloadedSignature};
 draftStore.entries[draftKey(ctx)]=entry;draftStore.current={planKey:ctx.planKey,grade:ctx.grade,round:ctx.round};
 try{sessionStorage.setItem(DRAFT_KEY,JSON.stringify(draftStore));if($('draftStatus'))$('draftStatus').textContent=dirty?'이 탭에 임시 보관 중입니다. 제출하려면 엑셀을 내려받아 학교에 전달하세요.':'학교 접수와 최종 수강 확정은 별도입니다. 임시저장은 이 탭에서만 유지됩니다.';}
 catch{if($('draftStatus'))$('draftStatus').textContent='임시저장을 사용할 수 없습니다. 화면을 닫기 전에 엑셀을 내려받으세요.';}
}
function studentChanged(){clearPreview();rememberDraft();}
function renderPreviousDrafts(){
 const el=$('previousDrafts');if(!el)return;
 const archived=Object.entries(draftStore.entries).filter(([key])=>{try{const [planKey,grade,version]=JSON.parse(key);return planKey===ctx.planKey&&grade===ctx.grade&&version!==ctx.version;}catch{return false;}});
 el.hidden=!archived.length;
 el.innerHTML=archived.length?'<summary>교육과정 변경 전 임시 입력 보기</summary><p>이전 선택은 따로 보관했습니다. 현재 편성과 조건이 달라 자동 적용하지 않았습니다. 아래 내용을 참고하여 지금 신청할 과목을 다시 골라 주세요.</p>'+archived.map(([,entry])=>{
  const courses=(entry.context?.groups||[]).flatMap(g=>g.courses),find=id=>courses.find(c=>c.id===id)?.name||plans[ctx.planKey].courses.find(c=>c.id===id)?.name||'현재 편성에서 이름을 확인할 수 없는 과목';
  return `<p>${e(entry.number||'학번 미입력')} · ${e(entry.name||'이름 미입력')}</p><ul>${Object.values(entry.answers||{}).map(a=>`<li>우선 희망: ${(a.primary||[]).map(find).map(e).join(', ')||'미정'}${a.alternative?.length?'<br>대체 희망: '+a.alternative.map(find).map(e).join(', '):''}</li>`).join('')}</ul>`;
 }).join(''):'';
}

function renderContextLabel(){
 $('demandContext').textContent=`${ctx.planKey.replace('incoming','')} 입학생 · ${ctx.grade}학년 1·2학기 · ${Number(ctx.planKey.replace('incoming',''))+Number(ctx.grade)-1}학년도 수강 · ${Number(ctx.planKey.replace('incoming',''))+Number(ctx.grade)-2}학년도 2학기 수합 · 차수 ${ctx.round||'미입력'}`;
 if(ctx.planKey==='incoming2024')$('demandContext').textContent+=' · 원자료 불일치 확인이 필요하여 신청 파일 출력을 제한합니다.';
}
async function contextChanged(){
 const token=++generation,planKey=$('demandPlan').value,grade=$('demandGrade').value,round=$('demandRound').value.trim();
 if(!teacher&&ctx){
  if((planKey!==ctx.planKey||grade!==ctx.grade)&&dirty&&!confirm('신청 대상이 달라집니다. 지금 입력은 이 탭에 임시 보관하고 다른 입학생·학년으로 이동할까요?')){
   $('demandPlan').value=ctx.planKey;$('demandGrade').value=ctx.grade;$('demandRound').value=ctx.round;contextBusy=false;for(const id of ['studentXlsx','studentPdf'])$(id).disabled=false;return;
  }
  rememberDraft();
 }
 if(!teacher){contextBusy=true;for(const id of ['studentXlsx','studentPdf'])$(id).disabled=true;clearPreview();}
 try{
  const plan=plans[planKey];
  // Keep existing request files and tab drafts compatible when only the opening badges change.
  const courses = plan.courses.map(course => /^학교\s*지정/.test(course.section) ? {
    ...course, openingStatusBySemester: Object.fromEntries(course.semesters.map(term => [term, 'open'])),
    openingBasis: 'school-designated'
  } : course);
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify({courses,summary:plan.summary})));if(token!==generation)return;
  const version=[...new Uint8Array(digest)].map(x=>x.toString(16).padStart(2,'0')).join(''),surveyId=`${planKey}-grade${grade}-year${Number(planKey.replace('incoming',''))+Number(grade)-2}`;
  const next={planKey,grade,round:teacher?round:$('demandRound').value.trim(),version,surveyId,groups:D.groups(plan,grade)};
  const same=!teacher&&ctx&&draftKey(ctx)===draftKey(next),previousAnswers=answers;
  if(teacher){legacyCtx=next;if(!batches.size)ctx=next;}else ctx=next;
  answers=Object.fromEntries(ctx.groups.map(g=>[g.id,{groupId:g.id,decision:'unknown',primary:[],alternative:[],conditions:{}}]));
  let restored=false;
  if(!teacher){
   const saved=draftStore.entries[draftKey(ctx)];
   if(same)answers=previousAnswers;
   else if(saved&&saved.answers){
    for(const g of ctx.groups){const a=saved.answers[g.id],ids=new Set(g.courses.map(c=>c.id));if(a&&['unknown','decided','considering','help'].includes(a.decision)&&Array.isArray(a.primary)&&Array.isArray(a.alternative)&&a.primary.every(id=>ids.has(id))&&a.alternative.every(id=>ids.has(id))&&a.conditions&&typeof a.conditions==='object')answers[g.id]=structuredClone(a);}
    $('demandNumber').value=String(saved.number||'');$('demandName').value=String(saved.name||'');$('demandStatus').value=saved.status==='withdrawn'?'withdrawn':'active';downloadedSignature=String(saved.downloadedSignature||'');restored=true;
   }else{downloadedSignature='';}
  }
  if(teacher){const original=ctx;ctx=next;renderContextLabel();ctx=original;renderTeacher();}else{renderContextLabel();renderGroups();renderPreviousDrafts();rememberDraft();}
  message(restored?'이 탭에 임시 보관한 신청 내용을 불러왔습니다.':!teacher&&same?'신청 내용은 유지했습니다. 조사 차수를 확인하세요.':'');
 }finally{if(token===generation&&!teacher){contextBusy=false;for(const id of ['studentXlsx','studentPdf'])$(id).disabled=false;}}
}

function renderGroups(){
 const container = $('demandGroups');
 const openGroups = new Set(Array.from(container.querySelectorAll?.('[data-group] details[open]') || [], details => details.closest('[data-group]').dataset.group));
 container.innerHTML='<div class="semester-grid">'+['1','2'].map(sem=>`<section class="panel"><h2>${ctx.grade}학년 ${sem}학기</h2>${ctx.groups.filter(g=>g.term.endsWith('-'+sem)).map(g=>{const a=answers[g.id];return `<section class="choice" data-group="${e(g.id)}"><h3>${g.courses.length}과목 중 ${g.count}과목 선택 · ${g.credits}학점</h3><p class="choice-category">${e(g.section.includes('학교지정') ? '학교지정 선택 묶음' : g.section)}</p><label>결정 상태<select data-decision="${e(g.id)}">${[['unknown','미정'],['decided','결정함'],['considering','고민 중'],['help','설명이 더 필요함']].map(([v,label])=>`<option value="${v}" ${a.decision===v?'selected':''}>${label}</option>`).join('')}</select></label><h4>우선 희망 (${g.count}개)</h4>${g.courses.map(c=>`<label class="check"><input type="checkbox" data-course="${e(c.id)}" data-role="primary" ${a.primary.includes(c.id)?'checked':''}><span>${e(c.name)} · ${e(c.area)} · ${g.credits/g.count}학점 · ${e(window.ANJWA_STUDENT_MODEL.label(c))}</span></label>${a.primary.includes(c.id)&&isConditional(c)?`<label class="condition">${e(c.name)} 참여 의향<select data-condition="${e(c.id)}"><option value="">조건 확인이 필요합니다</option>${[['possible','안내 조건으로 참여 가능'],['conditional','시간·기기 등 조건 확인 후 결정'],['unavailable','참여 어려움 · 대안 필요']].map(([v,l])=>`<option value="${v}" ${a.conditions[c.id]===v?'selected':''}>${l}</option>`).join('')}</select></label>`:''}`).join('')}<details ${openGroups.has(g.id) ? 'open' : ''}><summary>대체 희망 (선택 사항 · 2개까지)</summary>${g.courses.map(c=>`<label class="check"><input type="checkbox" data-course="${e(c.id)}" data-role="alternative" ${a.alternative.includes(c.id)?'checked':''}>${e(c.name)}</label>`).join('')}</details></section>`}).join('')||'<p>이 학기의 선택 묶음이 없습니다. 교육과정 담당자에게 확인하세요.</p>'}</section>`).join('')+'</div>';
 $('demandGroups').onchange=event=>{const el=event.target,gid=el.closest('[data-group]')?.dataset.group;if(!gid)return;const a=answers[gid];if(el.dataset.decision){a.decision=el.value;if(el.value==='unknown'){a.primary=[];a.conditions={};}renderGroups();document.querySelector(`[data-decision="${CSS.escape(gid)}"]`)?.focus();}else if(el.dataset.course){const role=el.dataset.role,id=el.dataset.course;a[role]=el.checked?[...a[role],id]:a[role].filter(x=>x!==id);if(role==='primary'){if(el.checked){a.alternative=a.alternative.filter(x=>x!==id);if(a.decision==='unknown')a.decision='considering';}else delete a.conditions[id];}renderGroups();document.querySelector(`[data-course="${CSS.escape(id)}"][data-role="${role}"]`)?.focus();}else if(el.dataset.condition)a.conditions[el.dataset.condition]=el.value;studentChanged();};
}

 function selectedPlanImport() {
  if (contextBusy) throw Error('신청 대상을 바꾸고 있습니다. 잠시 뒤 다시 가져오세요.');
  const key = 'anjwa-career-platform-plan-v1';
  const number = $('demandNumber').value.trim();
  const current = JSON.parse(localStorage.getItem(key) || 'null');
  const savedNumber = number || String(current?.plannerStudentNumber || '').trim();
  const saved = (savedNumber && JSON.parse(localStorage.getItem(`${key}:student:${savedNumber}`) || 'null')) ||
    (String(current?.plannerStudentNumber || '').trim() === savedNumber ? current : null);
  const savedPlan = saved?.plannerPlans?.[ctx.planKey] || (saved?.plannerPlan === ctx.planKey ? saved.plan : null);
  if (!savedPlan) throw Error('같은 학번과 입학 학년도의 저장 계획이 없습니다. 과목 설계에서 학번을 확인하고 저장하세요.');
  const validated = AnjwaPlannerValidation.revalidate(savedPlan, plans[ctx.planKey], ['2','3'].flatMap(grade => D.groups(plans[ctx.planKey], grade)));
  const skipped = Object.values(validated).flatMap(grade => Object.values(grade)).reduce((sum, term) => sum + term.review.length, 0);
  const groups = ctx.groups.flatMap(group => {
   const [grade, semester] = group.term.split('-');
   const plan = validated[grade][semester];
   const ids = new Set([...plan.regular, ...plan.joint].map(item => item.id));
   const proposed = group.courses.filter(course => ids.has(course.id)).map(course => course.id);
   if (!proposed.length) return [];
   const current = answers[group.id];
   const hasInput = current.decision !== 'unknown' || current.primary.length || current.alternative.length || Object.keys(current.conditions).length;
   return [{group, current, proposed, hasInput}];
  });
  return {groups, savedNumber, skipped, signature: studentSignature(), context: ctx};
 }

 function previewPlanImport() {
  const preview = $('plannerImportPreview');
  preview.hidden = true;
  try {
   const plan = selectedPlanImport();
   const note = plan.skipped ? `편성 확인이 필요한 ${plan.skipped}건은 가져오기에서 제외했습니다. 과목 설계에서 확인하세요.` : '';
   if (!plan.groups.length) {
    message(`이 신청서에 가져올 희망 과목이 없습니다. ${note}`.trim());
    return;
   }
   const describe = (group, ids) => ids.map(id => group.courses.find(course => course.id === id)?.name).filter(Boolean).map(e).join(', ') || '없음';
   const items = plan.groups.map(({group, current, proposed, hasInput}) => {
    const [grade, semester] = group.term.split('-');
    return `<li><b>${grade}학년 ${semester}학기 · ${e(group.section)}</b><br>현재 우선 희망: ${describe(group, current.primary)} · 현재 대체 희망: ${describe(group, current.alternative)}<br>가져올 우선 희망: ${describe(group, proposed)} · ${hasInput ? '기존 입력 있음' : '빈 묶음'}</li>`;
   });
   preview.innerHTML = `<h3>가져올 과목 확인</h3><p>계획에 저장한 학번 ${e(plan.savedNumber || '미입력')}</p><ul>${items.join('')}</ul><p>빈 묶음만 채우면 입력해 둔 내용은 그대로 남습니다. 위 묶음을 계획대로 바꾸면 대체 희망과 참여 조건을 다시 입력해야 합니다.</p>${note ? `<p>${e(note)}</p>` : ''}<div class="actions"><button type="button" id="mergePlannerImport" class="primary">기존 입력 유지 · 빈 묶음만 채우기</button>${plan.groups.some(item => item.hasInput) ? '<button type="button" id="replacePlannerImport">위 묶음을 계획으로 바꾸기</button>' : ''}<button type="button" id="cancelPlannerImport">취소</button></div>`;
   preview.hidden = false;
   message('');
   const apply = replace => {
    if (contextBusy || ctx !== plan.context || studentSignature() !== plan.signature) {
     preview.hidden = true;
     message('신청서 입력이 바뀌었습니다. 가져올 과목을 다시 확인하세요.');
     return;
    }
    const changes = plan.groups.filter(item => replace || !item.hasInput);
    if (!changes.length) {
     message('채울 빈 묶음이 없어 기존 입력을 그대로 두었습니다.');
     preview.hidden = true;
     $('importPlanner')?.focus();
     return;
    }
    for (const {group, proposed} of changes) {
     answers[group.id] = {groupId: group.id, primary: proposed, decision: 'considering', alternative: [], conditions: {}};
    }
    if (!$('demandNumber').value.trim() && plan.savedNumber) $('demandNumber').value = plan.savedNumber;
    renderGroups();
    studentChanged();
    preview.hidden = true;
    message(`${changes.reduce((sum, item) => sum + item.proposed.length, 0)}개 희망 과목을 가져왔습니다. 선택 개수와 참여 조건을 확인하세요.`);
    $('importPlanner')?.focus();
   };
   $('mergePlannerImport').onclick = () => apply(false);
   const replaceButton = $('replacePlannerImport');
   if (replaceButton) replaceButton.onclick = () => apply(true);
   $('cancelPlannerImport').onclick = () => { preview.hidden = true; $('importPlanner')?.focus(); };
   $('mergePlannerImport').focus();
  } catch (error) {
   message(error.message);
  }
 }

function record(){return {...ctx,groups:undefined,format:D.format,schema:D.schema,studentNumber:$('demandNumber').value.trim(),name:$('demandName').value.trim(),status:$('demandStatus').value,responseId:crypto.randomUUID(),exportedAt:new Date().toISOString(),answers:ctx.groups.map(g=>structuredClone(answers[g.id]))};}
function checkedRecord(){if(contextBusy)throw Error('신청 대상을 바꾸고 있습니다. 잠시 후 다시 저장하세요.');if(!ctx.round||!ctx.groups.length||ctx.planKey==='incoming2024')throw Error('조사 차수와 선택군을 확인하세요. 2024 원자료는 학교 확인 후 사용할 수 있습니다.');const r=record(),errors=D.validate(r,ctx);if(errors.length)throw Error(errors.join('\n'));return r;}
function preview(r){return `<div class="print-sheet"><h1>안좌고 선택과목 신청 희망서</h1><p><strong>학번 ${e(r.studentNumber)} · 이름 ${e(r.name)}</strong>　${r.planKey.replace('incoming','')} 입학생 · ${r.grade}학년 과정 · 차수 ${e(r.round)}</p><p class="print-note">${r.status==='withdrawn'?'기존 신청 희망 철회':'신청 희망'} · 학교 접수와 최종 수강 확정은 별도 확인합니다.</p><table><thead><tr><th>1학기</th><th>2학기</th></tr></thead><tbody><tr>${['1','2'].map(sem=>`<td>${ctx.groups.filter(g=>g.term.endsWith('-'+sem)).map(g=>{const a=r.answers.find(a=>a.groupId===g.id);const names=a.primary.map(id=>{const c=g.courses.find(c=>c.id===id);return e(c.name)+(a.conditions[id]==='conditional'?' (조건 확인)':a.conditions[id]==='unavailable'?' (참여 어려움)':'');});return `<p><b>${e(g.section)} · ${g.count}과목 / ${g.credits}학점</b><br>${a.decision==='unknown'?'미정':names.join(', ')}${a.decision==='help'?' · 설명 필요':a.decision==='considering'?' · 고민 중':''}${a.alternative.length?'<br>대체: '+a.alternative.map(id=>e(g.courses.find(c=>c.id===id).name)).join(', '):''}</p>`}).join('')}</td>`).join('')}</tr></tbody></table><small>편성 확인번호 ${e(r.version.slice(0,12))}<br>작성 ${e(F.displayDate(r.exportedAt))} · 온라인/공동교육과정의 실제 참여 조건과 시간표는 학교 확인이 필요합니다.</small></div>`;}
function renderTeacher(){renderBatchPicker();const records=selectedRecords(),a=D.aggregate(records,ctx);$('teacherSummary').innerHTML=`<h2>현재 유효본</h2><div class="stats-badges"><span>신청 희망 <b>${a.active}명</b></span><span>철회 <b>${a.withdrawn}명</b></span><span>미정 포함 <b>${a.undecided}명</b></span><span>설명 필요 <b>${a.help}명</b></span><span class="${conflicts()?'needs-attention':''}">유효본 선택 필요 <b>${conflicts()}명</b></span></div><p>동일 학생의 다른 응답은 유효본을 고르기 전까지 통계에서 제외합니다. 접수 완료를 보장하는 중앙 시스템은 아닙니다.</p>`;
 $('teacherConflicts').innerHTML=[...candidates].filter(([,items])=>items.length>1).map(([key,items],i)=>`<article class="conflict"><h3>${e(items[0].studentNumber)} · ${e(items[0].name)} — 응답 비교</h3><label>통계에 사용할 유효본<select data-conflict="${i}"><option value="">선택 필요</option>${items.map((r,j)=>`<option value="${j}" ${resolved.get(key)===j?'selected':''}>${e(r.name)} · ${e(F.displayDate(r.exportedAt))} · ${r.status==='withdrawn'?'철회':'신청 희망'} · 후보${j+1}</option>`).join('')}</select></label>${items.map((r,j)=>`<details><summary>후보 ${j+1}의 희망 과목</summary>${r.answers.map(a=>`<p>${e(a.groupId)}: ${a.decision==='unknown'?'미정':a.primary.map(id=>e(ctx.groups.find(g=>g.id===a.groupId).courses.find(c=>c.id===id).name)).join(', ')}</p>`).join('')}</details>`).join('')}</article>`).join('')||'<p>수정본 충돌 없음</p>';
 const entries=[...candidates].filter(([,items])=>items.length>1);$('teacherConflicts').onchange=event=>{if(!event.target.dataset.conflict)return;const key=entries[Number(event.target.dataset.conflict)][0];if(event.target.value==='')resolved.delete(key);else resolved.set(key,Number(event.target.value));renderTeacher();};
 $('teacherConflicts').classList.toggle('no-conflicts',![...candidates.values()].some(items=>items.length>1));
 renderTeacherStats(a,records.length);
 $('teacherStudents').innerHTML='<table><thead><tr><th>학번</th><th>이름</th><th>상태</th><th>1학기 희망</th><th>2학기 희망</th></tr></thead><tbody>'+records.sort((a,b)=>a.studentNumber.localeCompare(b.studentNumber)).map(r=>`<tr><td>${e(r.studentNumber)}</td><td>${e(r.name)}</td><td>${r.status==='withdrawn'?'철회':'신청 희망'}</td>${['1','2'].map(sem=>`<td>${r.answers.filter(a=>a.groupId.startsWith(ctx.grade+'-'+sem)).map(a=>a.decision==='unknown'?'미정':a.primary.map(id=>e(ctx.groups.find(g=>g.id===a.groupId).courses.find(c=>c.id===id).name)).join(', ')).join('<br>')}</td>`).join('')}</tr>`).join('')+'</tbody></table>';if(!records.length)$('teacherStudents').innerHTML='<div class="teacher-empty">엑셀을 불러오면 학생별 유효 응답이 표시됩니다.</div>';$('teacherXlsx').disabled=!records.length||conflicts()>0;
}
function teacherGroupLabel(id){const g=ctx.groups.find(g=>g.id===id);if(!g)return id;const index=ctx.groups.filter(x=>x.term===g.term).findIndex(x=>x.id===id)+1;return `${g.section} · 묶음 ${index}`;}
function renderTeacherStats(a,recordCount){
 const term=$('teacherTermFilter')?.value||'all',query=($('teacherCourseSearch')?.value||'').trim().toLocaleLowerCase('ko');
 const rows=a.stats.filter(s=>(term==='all'||s.term.endsWith('-'+term))&&s.name.toLocaleLowerCase('ko').includes(query));
 if($('teacherStatsNote'))$('teacherStatsNote').textContent=recordCount?`표시 ${rows.length}과목 / 전체 ${a.stats.length}과목 · 단위: 명`:'아직 불러온 유효 응답이 없습니다.';
 if(!recordCount){$('teacherStats').innerHTML='<div class="teacher-empty">학생 신청 엑셀을 불러오면 과목별 희망 인원이 표시됩니다.</div>';return;}
 if(!rows.length){$('teacherStats').innerHTML='<div class="teacher-empty">조회 조건에 맞는 과목이 없습니다.</div>';return;}
 let previousTerm='';
 $('teacherStats').innerHTML='<table><thead><tr>'+['학기','선택 묶음','과목','일반 희망','조건 확인 후','참여 어려움','대체 희망'].map((x,i)=>`<th scope="col" class="${i>=3?'numeric':''}">${x}</th>`).join('')+'</tr></thead><tbody>'+rows.map(s=>{const start=previousTerm&&previousTerm!==s.term;previousTerm=s.term;return `<tr class="${start?'term-start':''}"><td>${e(s.term.split('-')[1])}학기</td><td>${e(teacherGroupLabel(s.groupId))}</td><td>${e(s.name)}</td>${[s.primary,s.conditional,s.unavailable,s.alternative].map(n=>`<td class="numeric">${n? n:'<span class="zero-count">0</span>'}</td>`).join('')}</tr>`;}).join('')+'</tbody></table>';
}
function batchLabel(batch){const c=batch.context;return `${c.planKey.replace('incoming','')} 입학생 · ${c.grade}학년 · 차수 ${c.round} · 편성 ${c.version.slice(0,12)} · ${batch.candidates.size}명`;}
function renderBatchPicker(){if(!$('teacherBatch'))return;const keys=[...batches.keys()];$('teacherBatch').innerHTML=keys.length?keys.map((key,i)=>`<option value="${i}" ${key===activeBatch?'selected':''}>${e(batchLabel(batches.get(key)))}</option>`).join(''):'<option value="">파일을 불러오면 편성을 선택할 수 있습니다.</option>';$('teacherBatch').disabled=!keys.length;if($('teacherBatchNote'))$('teacherBatchNote').textContent=keys.length?`총 ${keys.length}개 조사·편성. 현재 선택한 편성만 집계·저장합니다. 다른 편성의 같은 학생도 별도 응답으로 표시됩니다.`:'새 형식은 파일에 포함된 전체 과목과 선택 조건을 기준으로 수합합니다. 구형 파일만 아래 기준 편성으로 확인합니다.';}
function activateBatch(key){const batch=batches.get(key);if(!batch)return;activeBatch=key;ctx=batch.context;candidates=batch.candidates;resolved=batch.resolved;renderTeacher();}
function renderTeacherPlanSubmissions() {
  $('teacherPlanSubmissions').hidden = planSubmissions.size === 0;
  $('teacherPlanFiles').innerHTML = [...planSubmissions.values()].map(({name, url, plan}) => {
    if (url) return `<p><a href="${e(url)}" target="_blank" rel="noopener noreferrer">${e(name)} (PDF 열기)</a></p>`;
    const department = plan.department === 'military' ? '부사관과' : '보통과';
    const checks = plan.checks.map(row => `<li>${e(row.name)} ${row.value}/${row.target}학점${row.maximum ? ' (상한)' : ''}${row.gap ? ` · ${row.gap}학점 ${row.maximum ? '초과' : '부족'}` : ''}</li>`).join('');
    const notices = plan.pending.length ? `<h4>학교 확인 필요</h4><ul>${plan.pending.map(note => `<li>${e(note)}</li>`).join('')}</ul>` : '';
    const suggestions = plan.suggestions.flatMap(group => group.candidates.slice(0, 5).map(item =>
      `<li>${e(group.name)} · ${window.AnjwaGraduation.termLabel(item.term)} · ${e(item.label)} · ${e(item.name)} ${item.credits}학점${item.swaps.length ? ` · ${e(item.swaps.join(', '))} 대신 선택 검토` : ''}</li>`)).join('');
    const terms = window.AnjwaGraduation.terms.map(term => {
      const courses = plan.termRows[term].map(row => `<li>${e(row.name)} · ${row.credits}학점 · ${e(row.origin)}${row.eligible ? '' : ' · 합산 제외'}${row.note ? ` · ${e(row.note)}` : ''}</li>`).join('');
      return `<section><h4>${window.AnjwaGraduation.termLabel(term)}</h4>${courses ? `<ul>${courses}</ul>` : '<p>기록 없음</p>'}</section>`;
    }).join('');
    return `<details class="teacher-storage-note"><summary>학번 ${e(plan.studentNumber)} · ${department} · ${plan.year}학년도 입학생 · ${e(F.displayDate(plan.exportedAt))}</summary>
      <h3>졸업 점검 결과</h3><p>${e(plan.criteria)}</p><ul>${checks}</ul>
      ${notices}${suggestions ? `<h4>보완할 과목</h4><ul>${suggestions}</ul>` : ''}
      <h3>3년 편성안</h3>${terms}</details>`;
  }).join('');
}

function clearTeacherPlanSubmissions() {
  for (const {url} of planSubmissions.values()) if (url) URL.revokeObjectURL(url);
  planSubmissions.clear();
}

async function importTeacher(files){let added=0,duplicates=0,plansAdded=0,planDuplicates=0;const errors=[],fallback=legacyCtx,importToken=generation;for(const file of files){try{
 if(file.size>5*1024*1024)throw Error('5MB 이하 파일만 가능합니다.');
 const bytes = await file.arrayBuffer();
 if (/\.(?:anjwaplan|pdf)$/i.test(file.name)) {
   const pdf = /\.pdf$/i.test(file.name);
   const decoder = new TextDecoder();
   if (pdf && decoder.decode(bytes.slice(0, 5)) !== '%PDF-') throw Error('PDF 파일 형식을 확인하세요.');
   const plan = pdf ? null : window.AnjwaGraduation.readSubmission(decoder.decode(bytes));
   const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)).join(',');
   if (generation !== importToken) throw Error('불러오기가 취소되었습니다.');
   if (planSubmissions.has(hash)) { planDuplicates++; continue; }
   const url = pdf ? URL.createObjectURL(new Blob([bytes], {type:'application/pdf'})) : '';
   planSubmissions.set(hash, {name:file.name, plan, url});
   plansAdded++;
   continue;
 }
 const bundle=F.readBundle(bytes,fallback),records=bundle.records,context=D.snapshot(bundle.context);
 if(generation!==importToken)throw Error('구형 기준이 바뀌었거나 불러오기가 취소되었습니다.');if(bundle.source==='legacy'&&(fallback.planKey==='incoming2024'||!fallback.round))throw Error('구형 파일의 학교 원자료와 조사 차수를 확인하세요.');
 const batchKey=D.contextKey(context);
 for(const batch of batches.values()){const sameIdentity=['surveyId','round','planKey','grade','version'].every(k=>batch.context[k]===context[k]);if(sameIdentity&&D.contextKey(batch.context)!==batchKey)throw Error('같은 편성 번호의 과목/선택 조건이 서로 다릅니다. 원본 파일을 확인하세요.');for(const r of records)if([...batch.candidates.values()].flat().some(x=>x.responseId===r.responseId&&D.signature(x)!==D.signature(r)))throw Error('같은 응답 ID의 내용이 달라 불러오지 않았습니다.');}
 let batch=batches.get(batchKey);if(!batch){batch={context,candidates:new Map(),resolved:new Map()};batches.set(batchKey,batch);}
 for(const r of records){const key=D.key(r),items=batch.candidates.get(key)||[];if(items.some(x=>D.signature(x)===D.signature(r))){duplicates++;continue;}items.push(r);batch.candidates.set(key,items);batch.resolved.delete(key);added++;}
 if(!activeBatch){activeBatch=batchKey;ctx=batch.context;candidates=batch.candidates;resolved=batch.resolved;}
 }catch(error){errors.push(`${file.name}: ${error.message}`);}}
 renderTeacher();renderTeacherPlanSubmissions();
 message(`새 응답 ${added}건 · 동일 응답 제외 ${duplicates}건 · 조사·편성 ${batches.size}개${plansAdded || planDuplicates ? `\n새 졸업 점검·과목 계획 ${plansAdded}건 · 동일 파일 제외 ${planDuplicates}건` : ''}${errors.length?'\n불러오지 않은 파일:\n'+errors.join('\n'):''}`);
}
for(const key of Object.keys(plans).filter(k=>/^incoming/.test(k)).sort().reverse())$('demandPlan').add(new Option(key.replace('incoming','')+'학년도 입학생',key));$('demandPlan').value='incoming2026';
if(!teacher){const params=new URLSearchParams(location.search);const last=draftStore.current;if(last){if(plans[last.planKey])$('demandPlan').value=last.planKey;if(['2','3'].includes(last.grade))$('demandGrade').value=last.grade;$('demandRound').value=String(last.round||'1');}if(/^incoming\d{4}$/.test(params.get('plan')||'')&&plans[params.get('plan')])$('demandPlan').value=params.get('plan');if(['2','3'].includes(params.get('grade')))$('demandGrade').value=params.get('grade');}
for(const id of ['demandPlan','demandGrade','demandRound'])$(id).addEventListener('change',contextChanged);
if(!teacher)$('demandRound').addEventListener('input',()=>{if(ctx){ctx.round=$('demandRound').value.trim();renderContextLabel();studentChanged();}});
await contextChanged();
if(teacher){
 if($('teacherBatch'))$('teacherBatch').onchange=event=>activateBatch([...batches.keys()][Number(event.target.value)]);
 if($('teacherTermFilter'))$('teacherTermFilter').onchange=()=>renderTeacher();
 if($('teacherCourseSearch'))$('teacherCourseSearch').oninput=()=>renderTeacher();
 $('teacherFiles').onchange=async event=>{event.target.disabled=true;try{await importTeacher([...event.target.files]);}finally{event.target.value='';event.target.disabled=false;}};
 $('teacherXlsx').onclick=()=>{try{if(conflicts())throw Error('수정본의 유효 응답을 먼저 고르세요.');F.download(F.workbook(selectedRecords().map(r=>({...r,schema:D.schema})),ctx,true),`${ctx.surveyId}_차수${ctx.round}_편성${ctx.version.slice(0,12)}_수합.xlsx`);message('현재 편성의 유효본과 전체 후보 과목을 수합 엑셀로 저장했습니다. 다음에 다시 불러올 수 있습니다. 이전 수정본은 원본 파일로 별도 보관하세요.');}catch(err){message(err.message);}};
 $('clearDemand').onclick=()=>{if(confirm('현재 편성의 불러온 자료를 비울까요? 다른 편성의 자료는 유지됩니다.')){generation++;batches.delete(activeBatch);activeBatch='';candidates=new Map();resolved=new Map();if(batches.size)activateBatch(batches.keys().next().value);else{ctx=legacyCtx;renderTeacher();}message('현재 편성의 자료를 비웠습니다. 원본 엑셀은 삭제하지 않았습니다.');}};
 window.addEventListener('beforeunload',event=>{if(batches.size || planSubmissions.size){event.preventDefault();event.returnValue='';}});
 window.addEventListener('pagehide',event=>{if(!event.persisted)clearTeacherPlanSubmissions();});
 $('lockDemand').onclick=()=>{batches.clear();candidates.clear();resolved.clear();clearTeacherPlanSubmissions();sessionStorage.removeItem('anjwa.teacherDashboard.unlocked');location.reload();};
}else{
 for(const id of ['demandNumber','demandName','demandStatus'])$(id).addEventListener('input',studentChanged);
 window.addEventListener('beforeunload',event=>{if(dirty){event.preventDefault();event.returnValue='';}});
 $('studentXlsx').onclick=()=>{try{const r=checkedRecord();F.download(F.workbook([r],ctx),`${r.studentNumber}_선택과목_${ctx.grade}학년.xlsx`);$('applicationPreview').innerHTML=preview(r);downloadedSignature=studentSignature();rememberDraft();message('엑셀을 내려받았습니다. 학교가 안내한 방법으로 전달하고 접수 여부를 확인하세요.');}catch(err){message(err.message);}};
 $('studentPdf').onclick=()=>{try{const r=checkedRecord();$('applicationPreview').innerHTML=preview(r);let print=$('printOnly');if(!print){print=document.createElement('div');print.id='printOnly';print.hidden=true;document.body.append(print);}print.innerHTML=preview(r);window.print();message('인쇄 창에서 PDF로 저장할 수 있습니다. 엑셀을 수합용으로 함께 전달하세요.');}catch(err){message(err.message);}};
 $('finishDemand').onclick=()=>{if(!confirm('이 화면의 학번·이름·희망 과목을 지울까요?'))return;for(const id of ['demandNumber','demandName'])$(id).value='';$('applicationPreview').innerHTML='';$('demandStatus').value='active';dirty=false;downloadedSignature='';draftStore={entries:{}};try{sessionStorage.removeItem(DRAFT_KEY);}catch{}ctx=undefined;contextChanged();};
 $('importPlanner').onclick=previewPlanImport;
 $('studentFile').onchange=async event=>{try{const file=event.target.files[0];if(!file)return;if(file.size>5*1024*1024)throw Error('5MB 이하 파일만 가능합니다.');const r=F.read(await file.arrayBuffer(),ctx);if(r.length!==1)throw Error('학생 한 명의 신청 엑셀을 선택하세요.');if(!confirm(`학번 ${r[0].studentNumber} · ${r[0].name} 신청서를 불러올까요?`))return;const data=r[0];$('demandNumber').value=data.studentNumber;$('demandName').value=data.name;$('demandStatus').value=data.status;answers=Object.fromEntries(data.answers.map(a=>[a.groupId,a]));renderGroups();clearPreview();downloadedSignature=studentSignature();rememberDraft();message('기존 신청서를 불러왔습니다. 수정한 파일은 학교에 다시 전달하세요.');}catch(err){message(err.message);}finally{event.target.value='';}};
}
})().catch(error=>{const el=document.getElementById('demandMessage');if(el)el.textContent='화면을 열지 못했습니다: '+error.message;});
