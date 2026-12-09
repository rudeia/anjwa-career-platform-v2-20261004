(function (root, factory) {
  const api = factory();
  if (typeof module === 'object') module.exports = api;
  else root.AnjwaGraduation = api;
})(globalThis, function () {
  'use strict';
  const terms = ['1-1', '1-2', '2-1', '2-2', '3-1', '3-2'];
  const labels = {
    korean: '국어', math: '수학', english: '영어', history: '한국사', social: '사회', science: '과학',
    pe: '체육', art: '예술', elective: '기술·가정/정보/제2외국어/한문/교양', vocational: '전문 교과', creative: '창의적 체험활동'
  };
  const bases = {
    old: 'https://www.goe.go.kr/resource/goe/na/bbs_2638/2025/05/5d70c60c-3049-4d26-889c-9f8e55fceb16.pdf#page=44',
    current: 'https://www.goe.go.kr/resource/old/BBSMSTR_000000030136/BBS_202410310111492621.pdf#page=7'
  };
  const basic = ['korean', 'math', 'english'];
  const basicLabel = '국어·수학·영어 합계';
  const legacyBasic = [...basic, 'history'];

  function rule(year, department) {
    if (!/^20(24|25|26|27)$/.test(String(year)) || (department === 'military' && +year < 2025)) return null;
    const legacy = +year === 2024;
    const groups = department === 'military'
      ? {basic: 24, history: 6, socialScience: 12, pe: 8, art: 6, elective: 8, vocational: 80}
      : {korean: legacy ? 10 : 8, math: legacy ? 10 : 8, english: legacy ? 10 : 8, history: 6,
        social: legacy ? 10 : 8, science: legacy ? 12 : 10, pe: 10, art: 10, elective: 16};
    return {name: `${legacy ? '2015' : '2022'} 개정 · ${department === 'military' ? '직업계열' : '일반고'}`,
      source: legacy ? bases.old : bases.current, groups, legacy, general: department !== 'military'};
  }

  function courseGroup(course) {
    const area = String(course.area || '').replace(/\s/g, '');
    if (/전문|^전공/.test(course.category || '') || /^(전문공통|경영|기계|정보·통신)/.test(area)) return 'vocational';
    if (/^한국사[12]?$/.test(subjectName(course.name)) || area === '한국사') return 'history';
    if (/^국어/.test(area)) return 'korean';
    if (/^수학/.test(area)) return 'math';
    if (/^영어/.test(area)) return 'english';
    if (/^사회/.test(area)) return 'social';
    if (/^과학/.test(area)) return 'science';
    if (/^체육/.test(area)) return 'pe';
    if (/^예술/.test(area)) return 'art';
    if (/^(기술|정보$|제2외국어|한문|교양)/.test(area)) return 'elective';
    if (/^창의적체험활동$|^창체$/.test(area)) return 'creative';
    return '';
  }

  function subjectName(name) {
    return String(name || '').normalize('NFC').replace(/^\s*\(온\)\s*/, '').replace(/\s/g, '').toLowerCase();
  }

  function readRecords(records) {
    return (Array.isArray(records) ? records : []).filter(record =>
      record && terms.includes(record.term) && typeof record.name === 'string' && record.name.trim() &&
      Number.isSafeInteger(record.credits) && record.credits > 0 && record.credits <= 192)
      .map(record => ({term: record.term, name: record.name.trim().slice(0, 70), credits: record.credits,
        group: Object.hasOwn(labels, record.group) ? record.group : '', recognized: record.recognized === true}));
  }

  function evaluate({year, department, plan, selected, groups, fixed, credits, records = {}, dataWarnings = []}) {
    const criteria = rule(year, department);
    const startIndex = terms.indexOf(records.transferStart);
    const transfer = readRecords(records.transfer);
    const external = readRecords(records.external);
    const totals = Object.fromEntries(Object.keys(labels).map(key => [key, 0]));
    const missing = [];
    const pending = [...dataWarnings];
    const options = [];
    const termRows = {};
    let courseCredits = 0;
    if (!criteria) return {criteria, ready: false, missing: ['이 학과의 해당 입학연도 편성표는 학교에서 확인하세요.']};
    if (records.transferEnabled && startIndex < 1) missing.push('전입 후 안좌고에서 이수할 첫 학기를 고르세요.');
    const moved = records.transferEnabled && startIndex > 0;
    for (const [index, term] of terms.entries()) {
      const previous = moved && index < startIndex;
      const existing = new Set();
      const entries = [];
      const planned = new Set(selected(term).map(item => item.id));
      const add = (name, group, value, origin, recognized = true) => {
        const key = subjectName(name);
        const duplicate = existing.has(key);
        if (key) existing.add(key);
        const eligible = !duplicate && recognized && value > 0 && (!!group || origin === '편성표');
        const note = duplicate ? '같은 학기 중복 · 합계에서 제외' : eligible ? (group ? '' : '교과군 학교 확인 필요') : '학교 확인 필요';
        entries.push({name, group, credits: value, origin, eligible, note});
        if (note) pending.push(`${termLabel(term)} ${name} · ${note}`);
        if (!eligible) return;
        if (group) totals[group] += value;
        if (group !== 'creative') courseCredits += value;
      };

      if (previous) {
        const items = transfer.filter(record => record.term === term);
        if (!items.length) missing.push(`${termLabel(term)} 이전 학교 이수 과목을 입력하세요.`);
        for (const item of items) add(item.name, item.group, item.credits, '이전 학교', item.recognized);
      } else {
        const seen = new Set();
        for (const course of plan.courses.filter(course => course.semesters.includes(term))) {
          if (course.creditTreatment === 'separate' || (!fixed(course) && !planned.has(course.id)) || seen.has(course.id)) continue;
          seen.add(course.id);
          add(course.name, courseGroup(course), credits(course, term), '편성표');
        }
        const creative = Number(plan.summary?.[term]?.creativeCredits || 0);
        if (creative > 0) add('창의적 체험활동', 'creative', creative, '편성표');
        const termGroups = groups.filter(group => group.semesterKey === term);
        for (const group of termGroups) {
          const count = Number(String(group.choiceText).match(/\d+/)?.[0]);
          const choices = group.courses.filter(course => course.creditTreatment !== 'separate');
          const selection = choices.filter(course => planned.has(course.id));
          if (!count) {
            missing.push(`${termLabel(term)} ${group.shortLabel}의 선택 과목 수를 학교에서 확인하세요.`);
            continue;
          }
          if (selection.length !== count) {
            missing.push(`${termLabel(term)} ${group.shortLabel} · ${selection.length}/${count}과목 선택`);
          }
          for (const course of choices) {
            if (planned.has(course.id) || existing.has(subjectName(course.name))) continue;
            options.push({term, label: group.shortLabel, course, replace: selection.length >= count ? selection : []});
          }
        }
        for (const item of external.filter(record => record.term === term)) add(item.name, item.group, item.credits, '일과 후 온라인 공동교육과정', item.recognized);
      }
      termRows[term] = entries;
    }
    const sumGroups = keys => keys.reduce((total, key) => total + totals[key], 0);
    const groupTotals = {...totals, basic: sumGroups(basic), socialScience: sumGroups(['social', 'science'])};
    const names = {...labels, basic: basicLabel, socialScience: '사회·과학 합계'};
    const row = (key, name, value, target, maximum = false) => ({key, name, value, target, maximum,
      gap: maximum ? Math.max(0, value - target) : Math.max(0, target - value)});
    const checks = [row('total', '총 이수 학점', courseCredits + totals.creative, 192),
      row('courses', '교과', courseCredits, 174), row('creative', labels.creative, totals.creative, 18),
      ...Object.entries(criteria.groups).map(([key, value]) => row(key, names[key], groupTotals[key], value))];
    if (criteria.general) {
      const cap = criteria.legacy ? Math.floor(courseCredits / 2) : 81 + Math.floor(Math.max(0, courseCredits - 174) / 2);
      checks.push(row('cap', criteria.legacy ? '기초 교과 상한' : '국어·수학·영어 상한',
        sumGroups(criteria.legacy ? legacyBasic : basic), cap, true));
    }
    const belongs = (group, key) => group === key || key === 'courses' || key === 'total' ||
      (key === 'basic' && basic.includes(group)) || (key === 'socialScience' && ['social', 'science'].includes(group));
    const suggestions = checks.filter(check => check.gap > 0 && !check.maximum && check.key !== 'creative').map(check => {
      const candidates = options.flatMap(({term, label, course, replace}) => {
        if (termRows[term].some(entry => entry.eligible && subjectName(entry.name) === subjectName(course.name))) return [];
        const group = courseGroup(course);
        if (!belongs(group, check.key)) return [];
        const value = credits(course, term);
        const swaps = replace.filter(item => value > (belongs(courseGroup(item), check.key) ? credits(item, term) : 0));
        if (replace.length && !swaps.length) return [];
        return [{term, label, name: course.name, credits: value, swaps: swaps.map(item => item.name)}];
      });
      return {key: check.key, name: check.name, candidates};
    });
    return {criteria, ready: missing.length === 0, missing, pending: [...new Set(pending)], checks, suggestions, termRows};
  }

  function termLabel(term) {
    return `${term[0]}학년 ${term[2]}학기`;
  }

  return {terms, labels, rule, readRecords, termLabel, evaluate};
});
