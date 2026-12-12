/* Merge separately reviewed topic collections without changing their source data. */
(function(root,factory){
 'use strict';
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;
 root.AnjwaTopicDataLoader=api;
 if(root.ANJWA_TOPIC_DATA){
  root.ANJWA_TOPIC_DATA=api.combineTopicData(
   root.ANJWA_TOPIC_DATA,
   root.ANJWA_TOPIC_STEM_SOCIETY_DATA,
   root.ANJWA_TOPIC_EXTENSION_DATA
  );
 }
})(typeof window==='object'?window:globalThis,function(){
 'use strict';
 function copyTopicValue(value){
  if(Array.isArray(value))return value.map(copyTopicValue);
  if(value&&Object.prototype.toString.call(value)==='[object Object]'){
   return Object.fromEntries(Object.entries(value).map(([key,item])=>[key,copyTopicValue(item)]));
  }
  return value;
 }
 function rows(source){return Array.isArray(source)?source:Array.isArray(source?.topics)?source.topics:[];}
 // The baseline owns collection metadata and research sources. The first topic
 // with an ID wins, preserving existing IDs when extensions repeat an entry.
 function combineTopicData(base,...extensions){
  const metadata=base&&typeof base==='object'&&!Array.isArray(base)?base:{};
  const seen=new Set(),topics=[];
  for(const source of [base,...extensions])for(const topic of rows(source)){
   if(!topic||typeof topic.id!=='string'||!topic.id.trim()||seen.has(topic.id))continue;
   seen.add(topic.id);
   topics.push(copyTopicValue(topic));
  }
  return {...metadata,topics};
 }
 // Keep the shared course-to-topic links in the profile layer. Index them in
 // reverse here so the explorer and the subject library agree without copying data.
 function explorerTopics(source, classroom, curriculum, profile) {
  const key = profile?.norm || (v=>String(v||'').replace(/\s+/g,''));
  const courses = new Map();
  for(const group of [curriculum?.plans, curriculum?.militaryPlans]){
   for(const [plan,table] of Object.entries(group||{})){
    if(!plan.startsWith('incoming') || plan==='incoming2024')continue;
    for(const c of table.courses||[])if(!courses.has(key(c.name)))courses.set(key(c.name),c);
   }
  }
  const areas = new Map(rows(source).map(t=>[key(t.subject),t.area]));
  const activityAreas = {'한국사1':'사회','한국사2':'사회','군리더십(광주)':'전문 교과','생태와환경':'과학','진로와직업':'교양'};
  const advanced = new Set(['공통수학2','통합사회2','통합과학2','과학탐구실험1','한국사2','대수','사회와문화','생태와환경']);
  const extra = Object.entries(classroom||{}).flatMap(([id,entry])=>{
   const short = id.split(':')[1], course=courses.get(short);
   const subject=short==='진로와직업'?'진로와 직업':(course?.name||short).replace(/^\s*\(온\)\s*/,'');
   const area=activityAreas[short] || areas.get(short) || course?.area || '수업 활동';
   return (entry.activityPlans||[]).map((plan,index)=>({
    ...plan,id:`class-${id}-${index}`,subject,area,classroom:true,
    level:advanced.has(short)?'심화':'기초',method:plan.method||plan.steps?.[0]||plan.question,
    gradeBasis:'2022 개정 교육과정 수업 예시'
   }));
  });
  return [...rows(source),...extra].map(t=>{
   const related=profile?.relatedTopicSubjects?.(t)||t.relatedSubjects||[];
   const subjects=[...new Map([t.subject,...related].filter(Boolean).map(s=>[key(s),s])).values()];
   const sources=(t.sourceIds||[]).map(id=>source.researchSources?.[id]?.title).filter(Boolean);
   return {...t,subjects,sourceTitles:sources};
  });
 }
 return {combineTopicData,explorerTopics};
});
