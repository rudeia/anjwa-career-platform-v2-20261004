(() => {
  'use strict';
  const data = window.ANJWA_CURRICULUM_DATA;
  if (!data?.plans || !data?.militaryPlans || !window.HTMLDialogElement) return;
  const storageKey = 'anjwa-campus-assistant-enabled-v1';
  const compactKey = 'anjwa-campus-assistant-compact-v1';
  let enabled = true, compact = false, lastContextView = '';
  try { enabled = localStorage.getItem(storageKey) !== 'off'; compact = localStorage.getItem(compactKey) === 'on'; } catch {}
  const frames = './assets/campus-assistant/yeongi-';
  // Recolor only the original green cloth; leave all five sprite files intact.
  const skirtFilter = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  skirtFilter.setAttribute('id', 'yeongi-color-filters');
  skirtFilter.setAttribute('width', '0');
  skirtFilter.setAttribute('height', '0');
  skirtFilter.setAttribute('aria-hidden', 'true');
  skirtFilter.innerHTML = `<defs><filter id="yeongi-lavender-skirt" x="0%" y="0%" width="100%" height="100%" color-interpolation-filters="sRGB">
    <feColorMatrix in="SourceGraphic" type="matrix" values="0 0 0 0 0   0 0 0 0 0   0 0 0 0 0   -24 24 0 0 -.22" result="clothMask"/>
    <feColorMatrix in="SourceGraphic" type="matrix" values=".17 .57 .06 0 .51   .17 .57 .06 0 .43   .17 .57 .06 0 .63   0 0 0 1 0" result="lavender"/>
    <feComposite in="lavender" in2="clothMask" operator="in" result="tintedCloth"/>
    <feComposite in="SourceGraphic" in2="clothMask" operator="out" result="originalDetails"/>
    <feComposite in="tintedCloth" in2="originalDetails" operator="arithmetic" k2="1" k3="1"/>
  </filter></defs>`;
  document.body.append(skirtFilter);

  const art = pose => '<img alt="" draggable="false" src="' + frames + pose + '.webp">';
  const node = (tag, text, cls) => {
    const element = document.createElement(tag);
    if (text != null) element.textContent = text;
    if (cls) element.className = cls;
    return element;
  };
  const launch = node('button');
  launch.id = 'campus-ask'; launch.type = 'button';
  launch.setAttribute('aria-haspopup','dialog'); launch.setAttribute('aria-controls','campus-assistant');
  launch.innerHTML = art('idle') + '<span>영이</span>';
  const nameTag=node('span','영이'); nameTag.id='campus-name-tag'; nameTag.hidden=true; nameTag.setAttribute('aria-hidden','true');
  const nudge=node('span'); nudge.id='campus-nudge'; nudge.hidden=true; nudge.setAttribute('aria-hidden','true');
  const dockMenu = node('div',null,'ca-dock-menu'); dockMenu.id = 'campus-dock-menu'; dockMenu.hidden = true;
  const shrink = node('button','오른쪽 탭으로 줄이기'); shrink.type = 'button'; dockMenu.append(shrink);
  const setting = node('button'); setting.type = 'button'; setting.id = 'campus-setting';
  const toolbar = document.getElementById('siteUtilities') || document.querySelector('.home-brand-row');
  (toolbar || document.body).append(setting);

  const dialog = node('dialog'); dialog.id = 'campus-assistant'; dialog.setAttribute('aria-labelledby','campus-title');
  const header = node('header');
  header.innerHTML = art('talk') + '<div><h2 id="campus-title">영이 · 안좌고 교육과정 비서</h2><p>우리 학교 교육과정 안에서 함께 찾아봅니다.</p></div>';
  const close = node('button','×'); close.type = 'button'; close.setAttribute('aria-label','교육과정 비서 닫기'); header.append(close);
  const context = node('details',null,'ca-context');
  const contextSummary = node('summary'); context.append(contextSummary);
  const filters = node('div',null,'ca-row'); context.append(filters);
  const label = (name, element, parent = filters) => { const l = node('label',name); l.append(element); parent.append(l); };
  const track = node('select'), cohort = node('select');
  const opt = (s, v, t) => { const o = node('option',t); o.value = v; s.append(o); };
  opt(track,'general','보통과'); opt(track,'military','부사관과');
  label('학과',track); label('입학연도',cohort);
  track.setAttribute('aria-label','학과'); cohort.setAttribute('aria-label','입학연도');
  const transcript = node('div',null,'ca-transcript');
  transcript.tabIndex = 0; transcript.setAttribute('role','log'); transcript.setAttribute('aria-label','영이와 나눈 대화'); transcript.setAttribute('aria-live','polite'); transcript.setAttribute('aria-relevant','additions');
  const toolbarActions = node('div',null,'ca-chat-actions');
  const faqToggle = node('button','질문 예시'), inPanelShrink = node('button','줄이기'), off = node('button','끄기');
  for(const el of [faqToggle,inPanelShrink,off]) el.type='button';
  faqToggle.setAttribute('aria-expanded','false'); faqToggle.setAttribute('aria-controls','campus-faq-list'); off.setAttribute('aria-label','비서 끄기');
  toolbarActions.append(faqToggle,inPanelShrink,off);
  const faqList = node('div',null,'ca-faq-list'); faqList.hidden = true; faqList.id = 'campus-faq-list'; faqList.setAttribute('aria-label','질문 예시');
  const query = node('input'); query.id='campus-message'; query.type = 'text'; query.placeholder = '영이에게 질문하기'; query.maxLength = 120; query.autocomplete = 'off';
  const lookup = node('form',null,'ca-question');
  const inputLabel=node('label','영이에게 질문하기','ca-sr');inputLabel.htmlFor=query.id;
  const submit = node('button','보내기'); submit.type = 'submit'; lookup.append(inputLabel,query,submit);
  const composer = node('div',null,'ca-composer'); composer.append(faqList,toolbarActions,lookup);
  dialog.append(header,context,transcript,composer); document.body.append(launch,nameTag,nudge,dockMenu,dialog);

  const getPlans = () => track.value === 'military' ? data.militaryPlans : data.plans;
  const currentPlan = () => getPlans()[cohort.value];
  const comparisons = new Set();
  let lastCourseId = '', started = false;
  const recommendations = window.ANJWA_RECOMMENDATION_DATA?.records || [];

  const norm = s => String(s || '').normalize('NFC').toLowerCase().replace(/\s/g,'');
  const clean = s => norm(s).replace(/[?!.,]/g,'');
  const questionBank = window.ANJWA_CAMPUS_QUESTIONS || [];
  const compactFAQ = () => faqList.querySelector('select')?.focus();
  const intentKeys = new Map(questionBank.map(([,text,intent]) => [clean(text),intent]));
  const actions = {
    curriculum:['내 교육과정 열기','curriculum'],
    planner:['선택·신청 열기','planner'],
    graduation:['졸업 학점 점검 열기','graduation'],
    career:['관심 분야 탐색 열기','courseDesigner']
  };
  const answer = (message, ...routes) => say('영이',message,routes.map(key=>[actions[key][0],()=>navigate(actions[key][1])]));
  function handleRules(q,intent) {
    const is=(...values)=>values.includes(intent);
    if (/학번|친구.{0,10}(?:성적|접수)|로그인계정|비밀번호/.test(q)) {
      answer('다른 학생의 학번·성적·접수 상태나 로그인 정보는 확인하거나 출력할 수 없어요. 개인 신청 결과는 본인이 학교 안내에서 확인해 주세요.');return true;
    }
    if (/영이.*꺼.*(?:졸업|교육과정)|비서.*꺼.*(?:졸업|교육과정)/.test(q)) {
      answer('영이를 꺼도 교육과정, 과목 선택과 졸업 학점 점검은 그대로 쓸 수 있어요.','graduation');return true;
    }
    if (is('plan_not_diploma') || /졸업.*(?:무조건|보장)|(?:무조건|보장).*졸업|192.*(?:맞으면|졸업)/.test(q)) {
      answer('총학점만 채우면 된다는 뜻은 아니에요. 내 학과·입학연도별 기준을 점검표에서 함께 확인해야 해요. 이 화면은 편성안을 확인하는 도구이고, 실제 졸업은 학교가 이수 내역을 확인해 결정해요.','graduation');return true;
    }
    if (is('graduation_pe') || /체육.*(?:한학기|없으면|비었|누락).*(?:졸업|불가)/.test(q)) {
      answer('한 학기에 체육이 없다는 사실만으로 졸업 불가라고 보지 않아요. 내 편성안에서 체육 교과의 학점과 전체 기준을 따로 확인하세요.','graduation');return true;
    }
    if (is('graduation_track','graduation_cohort','graduation_unknown','graduation_vocational') || /(?:부사관과|보통과).*(?:기준|졸업)/.test(q)) {
      answer('보통과와 부사관과는 각각 해당 학과와 입학연도 기준으로 확인해요. 부사관과에 보통과 기준을 대신 적용하지 않아요.','graduation');return true;
    }
    if (is('graduation_cluster','graduation_area_short','graduation_upper_limit','graduation_creative') || /(?:졸업|학점|과목수|10과목|16학점).*(?:예술|교양)|(?:예술|교양).*(?:부족|졸업|10과목|16학점)/.test(q)) {
      const pdf=/pdf|인쇄|출력/.test(q);
      answer('교과군 기준은 과목 수가 아니라 학점으로 확인해요. 총학점을 채워도 예술 등 따로 확인할 교과군이 있을 수 있어요. 졸업 학점 점검에서 필요한 영역과 부족한 학점을 확인하세요.'+(pdf?' 여섯 학기 선택을 모두 채웠다면 같은 화면에서 점검 결과가 포함된 PDF를 출력할 수 있어요.':''),'graduation');return true;
    }
    if (is('graduation_options','graduation_revalidate','graduation_no_autoswap','graduation_pdf') || /졸업.*(?:pdf|인쇄|출력)|(?:부족|보완).*(?:pdf|인쇄|출력)/.test(q)) {
      answer('졸업 학점 점검에서 부족한 교과군과 학점을 확인하고, 해당 학기 선택 과목을 바꿀 수 있는지 살펴보세요. 영이가 선택을 대신 바꾸지는 않아요. 여섯 학기를 다 채우면 점검 결과를 포함해 출력할 수 있어요.','graduation');return true;
    }
    if (is('transfer_duplicate','transfer_recognized','transfer_vocational','transfer_remaining_plan','transfer_partial_term','transfer_pdf_split','transfer_cohort') || /전학교|전적교|이전학교|전입생/.test(q)) {
      const pdf=/pdf|인쇄|출력/.test(q);
      answer('졸업 학점 점검에서 전입생 이수 과목을 학년·학기별로 기록할 수 있어요. 이전 학교 이수 과목과 안좌고 편제 과목을 같은 학기에 중복해서 더하지 말고, 인정 학점과 적용 입학연도는 학교에 확인하세요.'+(pdf?' 학년별·학기별 편성안만 뽑으려면 선택·신청에서 출력 범위를 고르세요.':''),...(pdf?['graduation','planner']:['graduation']));return true;
    }
    if (is('scheduled_online','not_regular_after_school') || /(?:온라인과목|온라인학교).*(?:시간표|편성|중복|따로)|(?:시간표|편성).*(?:온라인과목|온라인학교)/.test(q)) {
      answer('학교 일과에 편성된 온라인 과목은 기존 시간표에서 확인하고 외부 과정으로 다시 적지 않아요. 일과 후 온라인 공동교육과정은 학교가 안내한 학기에 별도로 기록하세요. 일반 방과후 수업을 학점 과정으로 기록하지 않아요.','graduation');return true;
    }
    if (is('external_not_substitute','external_inclusion','external_plan_vs_credit','credited_term','external_limit','external_record_type') || /(?:공동교육과정|꿈키움|외부이수).*(?:대체|인정|중복|들었던|몇개|학점)/.test(q)) {
      answer('외부 과정 수강을 기록했다고 학점이 자동 인정되거나 학교의 필수 과목을 대신하는 건 아니에요. 학교가 확인한 학기·과목·인정 학점 기준으로 입력하고, 신청 제한이나 대체 인정은 해당 과정 안내를 확인하세요.','graduation');return true;
    }
    if (/공동교육과정.*(?:적어|입력|기록)/.test(q) || is('external_record')) {
      answer('졸업 학점 점검에서 일과 후 온라인 공동교육과정으로 들어가 해당 학기에 기록하세요. 정규 일과에 편성된 온라인 수업은 따로 적지 않아요.','graduation');return true;
    }
    if (is('joint_deadline','joint_application','dream_application','external_availability','joint_eligibility','external_withdrawal','joint_dream_compare','dream_def') || /꿈키움.*(?:언제|신청|접수|열려|개설)|공동교육과정.*(?:신청|마감|접수)/.test(q)) {
      answer('우리 학교 편제에 없는 과목은 방과후 온라인 공동교육과정이나 방학 중 꿈키움캠퍼스에서 해당 과목이 열리는지 확인하세요. 이수 기록 화면에서 신청하는 것은 아니에요. 영이는 이번 모집의 개설 여부나 날짜를 확인할 수 없으니, 해당 차수의 학교 안내를 확인해 주세요.');return true;
    }
    if (is('application_deadline','application_receipt','capacity_policy','resubmit_policy','application_access')) {
      answer('영이는 신청 마감일이나 학생 개인의 접수·배정 결과를 확인할 수 없어요. 본인 입학연도의 선택과목 신청서와 학교의 해당 차수 안내를 확인하세요. 앱의 편성안을 저장한 것만으로 신청은 끝나지 않아요.','planner');return true;
    }
    if (is('application_disambiguate') || /^(?:신청|접수)(?:어디서|어디야|어케|어떻게)?$/.test(q)) {
      answer('학교 선택과목을 신청하려는 건가요, 아니면 방과후 온라인 공동교육과정이나 꿈키움캠퍼스를 찾는 건가요?','planner');return true;
    }
    if (is('opening_status') || /(?:편제표.*(?:확정|무조건)|개설미확정|개설확정)/.test(q)) {
      answer('편제표에 있는 것과 실제 개설 확정은 달라요. 내 학과·입학연도 과목 카드의 개설 상태를 확인하세요. 미확정이면 학교의 최종 안내를 확인해야 해요.','curriculum');return true;
    }
    if (is('print_term','print_year','print_device','print_plan_only') || /(?:피뎊|pdf|인쇄|출력).*(?:학기|학년)|(?:학기|학년).*(?:피뎊|pdf|인쇄|출력)/.test(q)) {
      answer('선택·신청에서 출력 범위를 학기·학년·3년 중 하나로 고른 뒤 PDF 내보내기를 누르세요. 지금 작성한 편성안만 뽑을 수 있고, 졸업 점검 결과를 포함하는 출력과는 별도예요.','planner');return true;
    }
    return false;
  }
    const faq = [
    ['우리 과 교육과정 어디서 봐요?',['교육과정','편제표','시간표','학기별과목','우리과과목'],'입학연도와 학과를 선택하면 학년·학기별 과목과 학점을 볼 수 있어요.','curriculum','교육과정 열기'],
    ['과목이 실제로 열리나요?',['개설','미확정','수강가능'],'편제표에 있는 것과 개설 확정은 달라요. 과목 카드의 개설 상태를 확인하세요.','curriculum','개설 상태 확인하기'],
    ['두 과목은 어떻게 비교해요?',['비교','두과목','과목차이'],'과목을 하나씩 검색하고 ‘비교에 담기’를 누르면 두 과목의 학기·학점·개설 상태를 나란히 볼 수 있어요.','lookup','과목 비교하기'],
    ['선택과목은 어디에서 골라요?',['선택과목','과목선택','택3','택4','선택묶음','과목고르기'],'‘선택·신청’에서 학기마다 정해진 수만큼 과목을 담고, ‘내 교육과정’에서 확인하세요.','planner','선택·신청 열기'],
    ['선택과목 신청서는 어디 있어요?',['선택과목신청서','신청서','수강신청','신청하기','과목신청'],'‘선택·신청’에서 입학연도를 확인한 뒤 ‘선택과목 신청서’ 링크를 여세요. 과목을 담거나 저장하는 것만으로 신청이 완료되는 건 아니에요.','planner','신청서 메뉴 찾기'],
    ['선택한 과목은 어디에 저장돼요?',['저장','불러오기','이어하기','초안'],'‘저장’과 ‘저장 내용 불러오기’는 같은 브라우저에서 이용하세요. 다른 기기에서는 저장 내용이 자동으로 따라오지 않아요.','planner','저장 메뉴 열기'],
    ['학기별·학년별 PDF는 어떻게 뽑아요?',['pdf','인쇄','출력','출력범위'],'‘선택·신청’에서 3년·학년·학기 중 출력 범위를 고른 다음 ‘PDF 내보내기’를 누르세요.','planner','PDF 메뉴 열기'],
    ['졸업에 필요한 학점은 어떻게 확인해요?',['졸업','이수학점','192학점','필수학점','최종점검','부족학점'],'1~3학년 여섯 학기의 필수 선택을 모두 담으면 졸업 학점 기준을 확인할 수 있어요. 기존 점검 창에서 부족한 부분을 확인하세요.','graduation','졸업 학점 확인하기'],
    ['전입생은 이전 학교 학점을 어떻게 넣어요?',['전입생','이전학교','전학','전적교'],'졸업 학점 점검의 ‘전입생 이수 과목 입력’에서 이전 학교 과목을 입력할 수 있어요. 최종 학점 인정은 학교에 확인해야 해요.','graduation','전입생 입력 메뉴 열기'],
    ['일과 후 온라인 공동교육과정은 어디에 기록해요?',['공동교육과정','일과후','방과후온라인'],'졸업 학점 점검에서 ‘일과 후 온라인 공동교육과정 기록’을 열면 학기별로 입력할 수 있어요. 학교 일과 중에 편성된 온라인 과목과는 구분하세요.','graduation','공동교육과정 기록 열기'],
    ['(온) 표시가 무슨 뜻이에요?',['온라인과목','학교편성온라인','온표시','온라인수업','온라인학교'],'(온) 표시는 온라인 수업이에요. 우리 학교 학기 편제표에 들어 있는 과목은 별도 일과 후 온라인 기록과 구분해 확인하세요.','curriculum','온라인 과목 확인하기'],
    ['학과를 바꾸거나 비교하고 싶어요.',['부사관과','보통과','학과변경','학과선택','학과비교'],'첫 화면에서 학과를 다시 고르거나, 이 창 위의 학과를 바꿔 같은 입학연도의 과목을 볼 수 있어요.','departments','학과 선택 화면 열기'],
    ['아직 진로를 모르는데 어디서 시작해요?',['진로','관심분야','과목추천','전공','적성'],'‘관심 분야 탐색’에서 좋아하는 활동이나 관심 분야부터 골라보세요. 관련 과목을 찾아볼 수 있어요.','courseDesigner','관심 분야 탐색 열기'],
    ['교과전형과 종합전형은 어디에서 비교해요?',['교과전형','종합전형','수시','대입전형','학생부전형'],'‘진로·진학’에서 교과전형과 종합전형의 평가 기준을 읽고 비교할 수 있어요. 지원 조건은 해당 대학의 모집요강을 확인하세요.','careerHub','진로·진학 열기'],
    ['탐구 주제 예시를 보고 싶어요.',['탐구','세특주제','발표주제','프로젝트주제'],'‘탐구 주제 예시’에서 과목과 관심 분야를 골라 탐구 질문과 방법을 살펴볼 수 있어요.','topicExplorer','탐구 주제 예시 열기'],
    ['자기평가서는 어디서 쓰나요?',['자기평가','활동정리','성찰','활동기록'],'‘활동 정리’에서 내가 한 일과 배운 내용을 돌아보고 자기평가서를 작성할 수 있어요.','selfEvaluation','활동 정리 열기'],
    ['부사관과의 자격증 안내를 보고 싶어요.',['자격증','자격시험'],'부사관과의 자격증 안내에서 준비할 수 있는 자격과 관련 과목을 살펴볼 수 있어요.','militaryCertificates','자격증 안내 열기'],
    ['부사관 모집 일정은 어디서 확인해요?',['모집일정','모집공고','접수기한','부사관지원'],'부사관과 모집 일정에서 관심 군의 안내를 확인하세요. 실제 접수 기한과 지원 자격은 지원할 기수의 공식 공고가 기준이에요.','militaryCalendar','부사관 모집 일정 열기'],
    ['신청한 과목을 잘못 골랐으면 어떡해요?',['잘못신청','제출후수정','신청취소','신청변경','신청서수정'],'신청서를 제출한 뒤에는 사이트에 저장한 편성안만 바꿔도 신청이 바뀌지 않아요. 제출한 신청서에 수정 기능이 있는지 확인하고, 없으면 학교 담당 선생님께 문의하세요.','planner','신청서 메뉴 찾기'],
    ['과목을 담으면 신청까지 끝난 거예요?',['담기만','신청완료','저장하면신청','담았는데신청'],'아니요. 선택과목에 담고 저장하는 건 편성안을 만드는 단계예요. 학교가 안내한 신청서를 따로 제출해야 해요.','planner','신청서 메뉴 찾기'],
    ['개설 미확정이면 수업을 못 듣나요?',['개설미확정','아직안열','개설확정','폐강'],'개설 미확정은 수업이 열리지 않는다는 뜻이 아니에요. 편제표에는 있지만 개설 여부가 아직 확인되지 않았다는 뜻이에요. 신청 전 학교 안내를 확인하세요.','curriculum','교육과정 열기'],
    ['같은 묶음에서 둘 다 골라도 돼요?',['같은묶음','둘다고르','둘다선택','몇개골라','택몇','택2'],'선택 묶음마다 고를 수 있는 개수가 달라요. 예를 들어 [택2]라면 그 묶음에서 2과목을 고르는 뜻이에요. 내 학기의 실제 묶음은 선택·신청에서 확인하세요.','planner','선택 묶음 보기'],
    ['지난번에 저장한 게 다른 기기에서 안 보여요.',['다른기기','핸드폰에서안','저장안보','저장날아'],'편성안은 입력한 기기의 브라우저에 저장돼요. 먼저 저장했던 기기와 브라우저에서 ‘저장 내용 불러오기’를 확인하세요.','planner','저장 내용 확인하기'],
    ['과목에 교양·진로·융합이라고 쓰인 건 뭐예요?',['교양진로융합','공통과목','일반선택','진로선택','융합선택'],'교양은 교과 영역이고, 일반·진로·융합 선택은 과목 유형이에요. 이름이 비슷해도 학기와 유형이 다를 수 있으니 과목 카드와 설명을 함께 보세요.','curriculum','교과군·과목 유형 보기'],
    ['집중 이수나 창체 학점은 어디서 확인해요?',['창체','창의적체험활동','교과학점','이수합계'],'학년·학기별 편제표와 졸업 학점 점검에서 확인하세요. 과목 이름 하나만으로 창체나 개인 이수 학점을 판단할 수는 없어요.','graduation','졸업 학점 확인하기'],
    ['학교에 없는 과목은 아예 못 듣나요?',['학교에없는과목','미개설과목','학교밖과목','학교에서안열','우리학교에없'],'우리 학교 정규 교육과정에 없는 과목을 이수하려면 방과후 온라인 공동교육과정이나 방학 중 꿈키움캠퍼스에서 개설되는지 확인하세요. 과목에서 무엇을 배우는지는 교육과정 도우미의 과목 설명에서 볼 수 있어요.','home','과목 검색 화면 열기'],
    ['희망 진로가 바뀌면 기존 선택을 다 바꿔야 하나요?',['진로가바뀌','진로변경','다바꿔야','전공바꾸'],'전부 바꾸기보다 지금 고른 과목이 새 관심 분야와 어떻게 연결되는지 먼저 확인하세요. 바꿀 때는 학기별 선택 묶음과 졸업에 필요한 학점도 함께 점검하세요.','courseDesigner','관심 분야 탐색 열기'],
    ['대학에서 꼭 들으라는 과목과 추천 과목은 같나요?',['필수과목','권장과목','추천필수','대학에서꼭'],'같지 않아요. 영이가 보여주는 과목은 탐색 후보예요. 특정 대학의 지원 필수인지 권장인지 여부는 해당 대학·전형·입학연도의 공식 안내를 확인하세요.','careerHub','진로·진학 자료 보기'],
    ['관심 있는 진로가 두 개면 어떻게 골라요?',['진로두개','둘다관심','진로고민','두전공','희망전공두'],'각 분야에서 공통으로 연결되는 과목과 한 분야에만 연결되는 과목을 비교해 보세요. ‘관심 분야 탐색’에서 두 분야를 골라 살펴볼 수 있어요.','courseDesigner','관심 분야 비교 열기'],
    ['내가 이 과목을 추가하면 졸업 학점이 채워져요?',['추가하면졸업','이과목들으면졸업','학점채워'],'영이가 과목 하나만 보고 졸업을 판단하지는 않아요. 그 과목을 편성안에 담은 뒤 기존 졸업 학점 점검에서 전체 기준과 부족 학점을 확인하세요.','graduation','졸업 학점 확인하기'],
    ['비서를 끄거나 숨길 수 있어요?',['비서끄기','비서숨기기','줄이기','캐릭터숨기기','영이끄기'],'영이를 길게 누르거나 우클릭하면 오른쪽 탭으로 줄일 수 있어요. 완전히 끄거나 다시 켜려면 화면 설정의 비서 버튼을 이용하세요.','shrink','오른쪽 탭으로 줄이기']
  ];
  const semesterName = s => s.split('-').map((n,i) => n + (i ? '학기' : '학년')).join(' ');
  function credits(c,s) {
    const m = String(c.markers?.[s] ?? '');
    const group = m.match(/택\s*(\d+)\s*\]?\s*\/\s*(\d+)/);
    if (group && Number(group[1]) > 0) return Number(group[2]) / Number(group[1]);
    if (/^\d+(?:\.\d+)?$/.test(m)) return Number(m);
    return c.semesters?.length === 1 && Number(c.credits) > 0 ? Number(c.credits) : null;
  }
  function status(c,s) {
    const explicit = c.openingStatusBySemester?.[s];
    if (explicit) return {'open':'개설 확정','not-open':'미개설','unconfirmed':'개설 미확정'}[explicit] || '학교 확인 필요';
    return /^학교\s*지정$/.test(c.section || '') ? '학교지정' : '학교 확인 필요';
  }
  function card(c, comparison = false) {
    const item = node('article',null,'ca-card');
    item.append(node('strong',c.name),node('p',[c.area,c.section,c.deliveryMode === 'online' ? '온라인' : '',c.creditTreatment && c.creditTreatment !== 'regular' ? '학점 인정 별도 확인' : ''].filter(Boolean).join(' · '),'ca-note'));
    for (const s of (c.semesters || [])) {
      const n = credits(c,s), marker = c.markers?.[s];
      item.append(node('p',semesterName(s) + ' · ' + (n == null ? '학점 확인 필요' : n + '학점') + ' · ' + status(c,s) + (/택/.test(marker || '') ? ' · ' + marker : '')));
    }
    const cells = (c.semesters || []).flatMap(s => c.sourceCells?.[s] || []);
    item.append(node('small','출처: ' + scopeText() + ' 편제표' + (cells.length ? ' · ' + cells.join(', ') : ' · 표 ' + (c.row || '미기재') + '행')));
    if (!comparison) {
      const pick = node('button','비교에 담기'); pick.type = 'button';
      const chosenScope=scopeText();
      pick.addEventListener('click',() => {
        if (chosenScope!==scopeText()) { say('영이','이 과목은 이전 학과·입학연도 자료예요. 지금 선택한 범위에서 과목을 다시 찾아 주세요.'); query.focus(); return; }
        if (comparisons.size >= 2) comparisons.clear();
        comparisons.add(c.id);
        const courses = currentPlan()?.courses || [];
        if(comparisons.size === 2) {
          const pair=node('div',null,'ca-compare');
          for(const id of comparisons){const entry=courses.find(x=>x.id===id);if(entry)pair.append(card(entry,true));}
          say('영이','두 과목의 편제표 정보를 나란히 정리했어요.',[],[pair]);
        } else say('영이',c.name + '을 비교에 담았어요. 비교할 다른 과목 이름을 알려 주세요.');
        query.focus();
      });
      item.append(pick);
    }
    return item;
  }
  const scopeText = () => [track.selectedOptions[0]?.textContent,cohort.selectedOptions[0]?.textContent].filter(Boolean).join(' · ');
  function showContext() { contextSummary.textContent = scopeText() + ' 기준 · 변경'; }
  const tips = () => [
    ['과목 찾기',()=>ask('과목을 어디서 찾아요?',faq[0])],
    ['신청서 위치',()=>ask('선택과목 신청서는 어디 있어요?')],
    ['졸업 학점',()=>ask('졸업 학점은 어떻게 확인해요?')]
  ];
  function say(who,message,links=[],extras=[]) {
    const row = node('div',null,who === '영이' ? 'ca-turn ca-guide' : 'ca-turn ca-student');
    if(who==='영이'){const img=node('img');img.src=frames+'talk.webp';img.alt='';img.draggable=false;row.append(img);}
    const stack=node('div',null,'ca-stack');stack.append(node('span',who,'ca-speaker'));
    const speech=node('div',null,'ca-speech');speech.append(node('p',message),...extras);
    if(links.length){
      const buttons=node('div',null,'ca-actions');
      for(const [title,callback] of links){const btn=node('button',title);btn.type='button';btn.addEventListener('click',callback);buttons.append(btn);}
      speech.append(buttons);
    }
    stack.append(speech);row.append(stack);transcript.append(row);
    while(transcript.childElementCount>61)transcript.removeChild(transcript.children[1]);
    requestAnimationFrame(()=>{transcript.scrollTop=transcript.scrollHeight;});
    return row;
  }
  function findCourses(value) {
    const q=canonical(value).replace(/[^가-힣a-z0-9]/g,'');
    const all=currentPlan()?.courses || [];
    const cname=c=>canonical(c.name).replace(/[^가-힣a-z0-9]/g,'');
    const exact=all.filter(c=>cname(c)===q);
    if(exact.length)return exact;
    const mentioned=all.filter(c=>cname(c).length>=2 && (/[0-9]$/.test(cname(c)) || /[가-힣]$/.test(cname(c)) ? q.includes(cname(c)) : new RegExp(cname(c)+'(?![a-z0-9])').test(q)));
    if(mentioned.length){ const longest=Math.max(...mentioned.map(c=>cname(c).length)); return mentioned.filter(c=>cname(c).length===longest||!mentioned.some(d=>d!==c&&cname(d).length>cname(c).length&&cname(d).includes(cname(c)))); }
    if(lastCourseId && /^(몇학점|언제들|언제배|어느학기|개설됐|그과목)/.test(q)) return all.filter(c=>c.id===lastCourseId);
    if(q.length>=2&&q.length<=12&&!/(언제|어디|어떻게|있나요|인가요|무엇)/.test(q)) return all.filter(c=>cname(c).includes(q));
    return [];
  }
  const canonical = value => norm(value).replace(/^\((?:온|고시외)\)/,'').replace(/[ⅠⅡⅢⅰⅱⅲ]/g,v=>({Ⅰ:'i',Ⅱ:'ii',Ⅲ:'iii',ⅰ:'i',ⅱ:'ii',ⅲ:'iii'}[v]));
  function detailsButton(course,label) {
    const button=node('button',label);button.type='button';
    button.addEventListener('click',()=>{dialog.close();window.openSubjectInfoPopup?.(course);});
    return button;
  }
  function subjectRecord(name){
    const model=window.ANJWA_STUDENT_MODEL;
    const preferred=cohort.value==='incoming2024'?'2015':'2022';
    const exact=[...(model?.catalogue?.values()||[])].filter(e=>canonical(e.name)===canonical(name));
    const matched=exact.find(e=>String(e.id||e.subjectId).startsWith(preferred+':')) || exact.find(e=>String(e.id||e.subjectId).startsWith('대표:'));
    const profile=Object.entries(window.ANJWA_SUBJECT_GUIDE?.subjectProfiles||{}).find(([key])=>canonical(key)===canonical(name))?.[1];
    if(matched) return {...matched,subjectId:matched.subjectId || matched.id};
    const overviewId=Object.keys(window.AnjwaSubjectOverview?.data || {}).find(id=>id.startsWith(preferred+':')&&canonical(id.split(':')[1])===canonical(name));
    if(overviewId)return {name,subjectId:overviewId,area:profile?.area||'',category:profile?.category||''};
    if(profile && (!profile.curriculum || String(profile.curriculum).includes(preferred)))return {name,area:profile.area||'',category:profile.category||'',subjectId:preferred+':'+name};
    return null;
  }
  function matchCareer(message,automatic){
    const q=norm(message);
    const score=record=>Math.max(0,...[...(record.aliases||[]),...(record.departments||[])].map(norm).filter(alias=>alias.length>=2&&(q===alias || (automatic && (/^[a-z]+$/.test(alias) ? new RegExp('(?:^|[^a-z])'+alias+'(?:$|[^a-z])').test(q) : q.includes(alias))))).map(alias=>alias.length));
    const candidates=recommendations.map(r=>[score(r),r]).filter(([n])=>n>0).sort((x,y)=>y[0]-x[0]);
    return candidates.filter(([n])=>n===candidates[0]?.[0]).slice(0,3).map(([,r])=>r);
  }
  function showCareer(record){
    const names=[...new Map([...(record.coreSubjects||[]),...(record.recommendedSubjects||[]),...(record.suggestedSubjects||[])].map(name=>[canonical(name),name])).values()];
    const plans=currentPlan()?.courses||[];
    const matching=names.flatMap(name=>plans.filter(c=>canonical(c.name)===canonical(name)));
    const unique=[...new Map(matching.map(c=>[c.id,c])).values()];
    const outside=names.filter(name=>!plans.some(c=>canonical(c.name)===canonical(name))).map(name=>[name,subjectRecord(name)]).filter(([,rec])=>rec);
    const block=node('div',null,'ca-career');
    block.append(node('strong','내 편제표에서 찾은 과목'));
    if(unique.length) for(const c of unique){
      const row=node('article',null,'ca-card');
      row.append(node('strong',c.name),node('small',(c.semesters||[]).map(t=>semesterName(t)+' · '+status(c,t)).join(' / ')),detailsButton({...c,subjectId:window.ANJWA_STUDENT_MODEL?.subjectId(c.name,cohort.value)},c.name+' 과목 설명'));
      block.append(row);
    }
    else block.append(node('p','진로 자료의 추천 과목과 정확히 일치하는 편제 과목을 찾지 못했어요.'));
    if(outside.length){
      block.append(node('strong','내 편제에 없는 관련 과목'),node('small','내 학과·입학연도의 정규 교육과정에는 없는 과목이에요. 이수하려면 방과후 온라인 공동교육과정이나 방학 중 꿈키움캠퍼스에서 해당 과목이 열리는지 확인하세요.'));
      for(const [name,course] of outside){
        const row=node('article',null,'ca-card');
        row.append(detailsButton(course,name+' 과목 설명'));
        block.append(row);
      }
    }
    say('영이',record.major+' 분야의 과목 후보를 '+scopeText()+' 자료와 대조했어요. 대학의 필수 과목이나 실제 개설 확정을 뜻하지는 않아요.',[['관심 분야 탐색 열기',()=>navigate('courseDesigner')],['내 교육과정 열기',()=>navigate('curriculum')]], [block]);
  }
  function applicationWhen(kind){
    const label=kind==='joint'?'공동교육과정':'선택과목';
    say('영이',label+' 신청 마감일은 이 앱 자료에서 확인되지 않아요. '+ (kind==='joint'?'학교의 공동교육과정 신청 안내나 담당 선생님께 확인하세요. 이수 기록 메뉴는 신청하는 곳이 아니에요.':'학교의 신청 안내와 신청서에서 기한을 확인하세요.'),kind==='joint'?[]:[['선택·신청 메뉴 열기',()=>navigate('planner')]]);
  }
  function addScope(text){
    const compact=norm(text);
    const type=compact.includes('부사관과')&&!compact.includes('부사관과말고')?'military':compact.includes('보통과')&&!compact.includes('보통과말고')?'general':'';
    const year=text.match(/(20\d{2})\s*년?(?:도)?\s*(?:입학|신입생|입학생)/)?.[1] || text.match(/(20\d{2})\s*학년도/)?.[1] || (/과목|학점|편제|부사관과|보통과/.test(text)?text.match(/\b(20\d{2})\b/)?.[1]:'');
    const key=year?'incoming'+year:cohort.value;
    const target=type||track.value;
    const plans=target==='military'?data.militaryPlans:data.plans;
    if((year||type)&&!plans[key]){
      const years=Object.keys(plans).filter(k=>/^incoming/.test(k)).sort();
      say('영이',(target==='military'?'부사관과':'보통과')+' '+(year||key.slice(8))+'학년도 입학 편제는 이 앱에서 확인되지 않아요.',years.map(k=>[k.slice(8)+'학년도 입학',()=>{track.value=target;setYears(k);say('영이',scopeText()+' 기준으로 바꿨어요. 질문을 다시 보내 주세요.');}]));
      return false;
    }
    if(target!==track.value||key!==cohort.value){track.value=target;setYears(key);}
    return true;
  }
  function ask(value,preset) {
    const message=String(value||'').trim().slice(0,120);
    const queryText=message.replace(/확통/g,'확률과 통계').replace(/미적\s*1(?![0-9])/g,'미적분Ⅰ').replace(/미적\s*2(?![0-9])/g,'미적분Ⅱ').replace(/공동교욱과정/g,'공동교육과정').replace(/학쩜/g,'학점');
    if(!message)return;
    say('나',message); query.value=''; faqList.hidden=true; faqToggle.setAttribute('aria-expanded','false');
    const q=norm(queryText);
    const intent=intentKeys.get(clean(message));
    if(!addScope(queryText)){lastCourseId='';return;}
    if (!preset && handleRules(q,intent)) {lastCourseId='';return;}
    if (!preset && /(?:그리고|알려주고|뽑고|도알려|말고|비교하고)/.test(q) && /(?:신청|개설|출력|pdf|학점)/.test(q) && /(?:비교|추천|확인|졸업)/.test(q)) {
      answer('질문에 확인할 내용이 두 가지 있어요. 과목·편제 질문과 신청·학점·출력 질문을 따로 적어 주면 각각 확인할 수 있어요.','curriculum','planner');lastCourseId='';return;
    }
    if(!preset && /신청|접수|신청서|과목선택/.test(q) && /언제|며칠|기한|마감|까지/.test(q) && !/부사관지원|부사관모집|모집공고/.test(q)){
      lastCourseId='';
      if(/공동교육|일과후|학교밖/.test(q))applicationWhen('joint');
      else if(/선택과목|신청서|과목선택/.test(q))applicationWhen('regular');
      else say('영이','어떤 신청 일정을 찾으세요?',[['선택과목 신청',()=>applicationWhen('regular')],['공동교육과정 신청',()=>applicationWhen('joint')]]);
      query.focus();return;
    }
    const career=!preset ? matchCareer(queryText,/진로|전공|학과|되려면|가고|희망|관심|진학|추천/.test(q)&&!/개설|학점|졸업|몇학기|확정|신청서|과목설명|이수기준/.test(q)) : [];
    if(career.length){
      lastCourseId='';
      if(career.length===1)showCareer(career[0]);
      else say('영이','어느 진로를 살펴볼까요?',career.map(r=>[r.major,()=>showCareer(r)]));
      query.focus();return;
    }
    const matches=preset?[]:findCourses(queryText);
    const negative=q.match(/^([가-힣]+)말고/)?.[1] || '';
    const hits=chooseFaq(message,preset).filter(entry=>!negative||!entry[1].some(k=>norm(k)===negative));
    if(matches.length){
      lastCourseId=matches.length===1?matches[0].id:'';
      const results=node('div',null,'ca-course-results');
      matches.slice(0,5).forEach(c=>results.append(card(c)));
      const regularOnline=matches.length===1&&matches[0].deliveryMode==='online'&&matches[0].creditTreatment==='regular';
      const intro=regularOnline&&/일과후|공동교육과정|온라인학교/.test(q)?'학교 일과 중에 편성된 온라인 과목이에요. 일과 후 온라인 공동교육과정 기록과는 구분해요.':scopeText()+' 편제표에서 찾았어요.';
      say('영이',intro+(matches.length>5?' 처음 다섯 개를 보여드릴게요.':''),[['교육과정 열기',()=>navigate('curriculum')]], [results]);
    } else if(!preset && /^(?:그거|그과목|몇학점|언제들|언제배|어느학기|개설됐)/.test(q)){
      lastCourseId='';answer('어느 과목이나 신청을 확인할까요? 과목 이름이나 신청 종류를 알려 주세요.');
    } else if(hits.length) {
      lastCourseId='';
      const [question,,answer,target,button]=hits[0];
      const links=[[button,()=>navigate(target)]];
      if(hits.length>1)links.push(...hits.slice(1).map(entry=>[entry[0],()=>ask(entry[0],entry)]));
      say('영이',answer,links);
    } else {
      lastCourseId='';
      const named=q.match(/^([가-힣a-z0-9]+?)(?:은|는|이|가)?(?:과목)?설명(?:해줘|보기)?$/)?.[1];
      const profile=named&&subjectRecord(named);
      if(profile)say('영이','우리 학교 편제에서 찾은 과목과 일반 과목 설명은 달라요. 아래에서 과목이 무엇을 배우는지 먼저 확인하세요.',[],[detailsButton(profile,profile.name+' 과목 설명')]);
      else say('영이','지금 선택한 학과·입학연도에서 그 질문에 맞는 내용을 찾지 못했어요. 과목 이름을 적거나 아래 메뉴를 골라 보세요.',tips());
    }
    query.focus();
  }
  function setYears(preferred) {
    cohort.replaceChildren();
    Object.keys(getPlans()).filter(k => /^incoming\d{4}$/.test(k)).sort().reverse().forEach(k => opt(cohort,k,k.slice(8) + '학년도 입학'));
    cohort.value = Array.from(cohort.options).some(o => o.value === preferred) ? preferred : cohort.options[0]?.value ?? '';
    comparisons.clear(); lastCourseId=''; showContext();
  }
  function navigate(target) {
    if (target === 'lookup') { query.focus(); return; }
    if (target === 'shrink') { setCompact(true); return; }
    const department = track.value, year = cohort.value;
    dialog.close();
    if (target === 'graduation') {
      window.openGraduationDialog?.(department,year);
    } else if (target === 'curriculum') {
      if (department === 'military') window.dispatchEvent(new CustomEvent('anjwa-military-navigate',{detail:{view:'curriculum',cohort:year}}));
      else {
        document.querySelector('.nav-button[data-view="curriculum"]')?.click();
        const dept = document.getElementById('curriculumDepartment');
        if(dept && dept.value !== department){ dept.value=department; dept.dispatchEvent(new Event('change',{bubbles:true})); }
        const plan = document.getElementById('curriculumPlan');
        if (plan && [...plan.options].some(o=>o.value===year)) { plan.value=year; plan.dispatchEvent(new Event('change',{bubbles:true})); }
      }
    } else if(target === 'planner' && typeof window.switchPlannerDepartment === 'function' && typeof window.setView === 'function') {
      window.switchPlannerDepartment(department,year); window.selectNextPlannerTarget?.(); window.setView('planner'); window.renderCoursePool?.();
    } else if (target.startsWith('military')) {
      window.dispatchEvent(new CustomEvent('anjwa-military-navigate',{detail:{view:target}}));
    } else { window.setView?.(target); }
  }
  function chooseFaq(key, explicit) {
    const normalized = norm(key).replace(/[^가-힣a-z0-9]/g,'');
    if (explicit) return [explicit];
    const matches = faq.map(entry => [entry,Math.max(0,...entry[1].filter(k=>normalized.includes(norm(k))).map(k=>norm(k).length))]).filter(x=>x[1]>0).sort((a,b)=>b[1]-a[1]);
    return matches.slice(0,3).map(x=>x[0]);
  }
  const careerExamples=['경제학과', '간호학과', '컴퓨터공학', '지리교육', '기계공학', '디자인'];
  for (const career of careerExamples) {
    const title=career+'에 관심 있으면 어떤 과목을 들으면 좋을까요?';
    const trigger=node('button',title);trigger.type='button';trigger.addEventListener('click',()=>ask(title));faqList.append(trigger);
  }
  faqToggle.textContent='질문 예시 '+(questionBank.length||faq.length+careerExamples.length)+'개';
  if(questionBank.length){
    const group=node('select');group.setAttribute('aria-label','질문 유형');
    opt(group,'','질문 유형을 골라 주세요');
    for(const name of new Set(questionBank.map(r=>r[0])))opt(group,name,name);
    const choices=node('div',null,'ca-bank');faqList.append(group,choices);
    group.addEventListener('change',()=>{
      choices.replaceChildren();
      if(!group.value)return;
      for(const [,q] of questionBank.filter(r=>r[0]===group.value)){
        const button=node('button',q);button.type='button';button.addEventListener('click',()=>ask(q));choices.append(button);
      }
    });
  }
  for(const entry of faq){
    const trigger=node('button',entry[0]);trigger.type='button';
    trigger.addEventListener('click',()=>ask(entry[0],entry));faqList.append(trigger);
  }
  faqToggle.addEventListener('click',()=>{
    faqList.hidden=!faqList.hidden;
    faqToggle.setAttribute('aria-expanded',String(!faqList.hidden));
    if (!faqList.hidden) compactFAQ();
  });
  lookup.addEventListener('submit',event=>{ event.preventDefault(); ask(query.value); });
  function setCompact(value) {
    compact = value;
    launch.querySelector('img').src = frames + 'idle.webp';
    try { localStorage.setItem(compactKey,value ? 'on' : 'off'); } catch {}
    dockMenu.hidden = true;
    if (value && dialog.open) dialog.close();
    sync(); if (!launch.hidden) launch.focus();
  }
  function openDockMenu() {
    if (!enabled || compact || launch.hidden) return;
    stopIdle(); dockMenu.hidden = false; syncNudge(); shrink.focus();
  }
  let holdTimer = 0, consumeClick = false, startX = 0, startY = 0;
  const stopHold = () => clearTimeout(holdTimer);
  launch.addEventListener('pointerdown',event=>{
    consumeClick = false;
    stopIdle();
    if (event.pointerType === 'mouse' || event.button !== 0 || compact) return;
    startX = event.clientX; startY = event.clientY; consumeClick = false; stopHold();
    holdTimer = setTimeout(()=>{consumeClick=true;openDockMenu();},500);
  });
  launch.addEventListener('pointermove',event=>{if(Math.hypot(event.clientX-startX,event.clientY-startY)>12) stopHold();});
  for (const signal of ['pointerup','pointercancel','pointerleave']) launch.addEventListener(signal,()=>{stopHold();ensureIdle();});
  launch.addEventListener('contextmenu',event=>{event.preventDefault();stopHold();openDockMenu();});
  launch.addEventListener('keydown',event=>{if(event.key==='ContextMenu'||(event.shiftKey&&event.key==='F10')){event.preventDefault();openDockMenu();}});
  document.addEventListener('pointerdown',event=>{if(!dockMenu.hidden && !dockMenu.contains(event.target) && !launch.contains(event.target)){dockMenu.hidden=true;ensureIdle();syncNudge();}});
  document.addEventListener('keydown',event=>{if(event.key==='Escape'&&!dockMenu.hidden){dockMenu.hidden=true;launch.focus();ensureIdle();syncNudge();}});
  shrink.addEventListener('click',()=>setCompact(true)); inPanelShrink.addEventListener('click',()=>setCompact(true));
  function sync() {
    const view = document.querySelector('.view.active')?.id || '';
    const available = ['home','military','curriculum'].includes(view);
    setting.hidden = !available;
    setting.textContent = enabled ? '비서 켜짐' : '비서 켜기';
    setting.setAttribute('aria-label',enabled ? '교육과정 비서 끄기' : '교육과정 비서 켜기');
    setting.setAttribute('aria-pressed',String(enabled));
    launch.hidden = !enabled || !available; launch.classList.toggle('is-compact',compact);
    launch.setAttribute('aria-label',compact ? '영이 펼치기' : '영이 교육과정 비서 열기');
    launch.setAttribute('aria-haspopup',compact ? 'false' : 'dialog');
    if (launch.hidden) { dockMenu.hidden = true; if (dialog.open) dialog.close(); }
    ensureIdle(); syncNudge();
    if (view !== lastContextView) {
      lastContextView = view;
      if (dialog.open) dialog.close();
    }
  }
  function setEnabled(value) {
    enabled = value;
    try { localStorage.setItem(storageKey,value ? 'on' : 'off'); } catch {}
    if (!value) stopIdle();
    sync(); if (value) launch.focus(); else setting.focus();
  }
  setting.addEventListener('click',() => setEnabled(!enabled));
  off.addEventListener('click',() => setEnabled(false));
  close.addEventListener('click',() => dialog.close());
  dialog.addEventListener('close',() => { if (enabled && !launch.hidden && !document.querySelector('dialog[open]')) launch.focus(); ensureIdle(); syncNudge(); });
  launch.addEventListener('click',() => {
    if (consumeClick) { consumeClick=false; return; }
    if (compact) { setCompact(false); return; }
    dockMenu.hidden = true; stopIdle();
    const view = document.querySelector('.view.active')?.id;
    const selectedTrack = view === 'military' ? 'military' : view === 'curriculum' ? document.getElementById('curriculumDepartment')?.value || 'general' : 'general';
    const selectedYear = view === 'curriculum' ? document.getElementById('curriculumPlan')?.value : document.getElementById('plannerPlanSelect')?.value;
    if (track.value !== selectedTrack || !cohort.value) { track.value = selectedTrack; setYears(selectedYear); }
    if (view === 'curriculum' && /^incoming\d{4}$/.test(selectedYear || '') && selectedYear !== cohort.value) setYears(selectedYear);
    if (!dialog.open) dialog.showModal();
    syncNudge();
    if(!started){started=true;say('영이','안녕하세요, 영이예요. 안좌고에서 어떤 과목을 들을 수 있는지 함께 찾아볼까요? 과목 이름을 적거나 아래에서 궁금한 걸 골라 보세요.',tips());}
    close.focus();
  });
  track.addEventListener('change',() => {setYears(cohort.value); if(started)say('영이',scopeText()+' 기준으로 바꿨어요.');});
  cohort.addEventListener('change',() => {comparisons.clear();lastCourseId='';showContext();if(started)say('영이',scopeText()+' 기준으로 바꿨어요.');});
  // Use original Yeongi poses inside the same fixed-size touch target.
  const sprite = launch.querySelector('img');
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const idleSequences = [
    {delay:3600,frames:[['blink',180]]},
    {delay:6200,frames:[['talk',480]]},
    {delay:7400,frames:[['ready',210],['wave',380],['ready',190]]}
  ];
  let idleTimer=0, poseTimer=0, idleCursor=0, posing=false;
  const canMove=()=>enabled&&!compact&&!launch.hidden&&!dialog.open&&dockMenu.hidden&&!document.querySelector('#graduationDialog[open]')&&!document.body.classList.contains('modal-open')&&!document.hidden&&!reduceMotion.matches;
  function setPose(pose){
    if(sprite.dataset.pose===pose)return;
    sprite.dataset.pose=pose;sprite.src=frames+pose+'.webp';
  }
  function stopIdle(){
    clearTimeout(idleTimer);clearTimeout(poseTimer);
    idleTimer=poseTimer=0;posing=false;setPose('idle');
  }
  function ensureIdle(){
    if(!canMove()){stopIdle();return;}
    if(idleTimer||posing)return;
    const sequence=idleSequences[idleCursor%idleSequences.length];
    idleTimer=setTimeout(()=>{
      idleTimer=0;if(!canMove())return;
      posing=true;idleCursor++;
      const frame=i=>{
        if(!canMove()){stopIdle();return;}
        if(i===sequence.frames.length){posing=false;poseTimer=0;setPose('idle');ensureIdle();return;}
        const [pose,duration]=sequence.frames[i];setPose(pose);
        poseTimer=setTimeout(()=>frame(i+1),duration);
      };
      frame(0);
    },sequence.delay);
  }
  const nudgeQuestions=[
    '어떤 과목을 듣고 싶어요?',
    '관심 진로에 맞는 과목을 찾아볼까요?',
    '졸업에 필요한 학점을 확인해 볼까요?'
  ];
  let nudgeIndex=0,nudgeTimer=0,nudgeHide=0;
  function syncNudge() {
    const shown=enabled&&!compact&&!launch.hidden&&!dialog.open&&dockMenu.hidden&&!document.querySelector('#graduationDialog[open],#site-share-dialog[open]')&&!document.body.classList.contains('modal-open')&&!document.hidden;
    nameTag.hidden=!shown;
    if(!shown){
      clearTimeout(nudgeTimer);clearTimeout(nudgeHide);nudgeTimer=nudgeHide=0;nudge.hidden=true;
      return;
    }
    if(nudgeTimer||nudgeHide||nudgeIndex>=nudgeQuestions.length)return;
    nudgeTimer=setTimeout(()=>{
      nudgeTimer=0;nudge.textContent=nudgeQuestions[nudgeIndex++];nudge.hidden=false;
      nudgeHide=setTimeout(()=>{nudge.hidden=true;nudgeHide=0;syncNudge();},3500);
    },nudgeIndex?55000:9000);
  }
  document.addEventListener('visibilitychange',syncNudge);
  document.addEventListener('visibilitychange',ensureIdle);
  reduceMotion.addEventListener?.('change',ensureIdle);
  const externalDialogs = ['graduationDialog','subjectInfoModal','site-share-dialog'];
  const pauseOnDialog=new MutationObserver(()=>{ensureIdle();syncNudge();});
  for(const id of externalDialogs){const e=document.getElementById(id);if(e)pauseOnDialog.observe(e,{attributes:true,attributeFilter:['open','hidden']});}
  if(!reduceMotion.matches)for(const pose of ['blink','talk','ready','wave']){const preloaded=new Image();preloaded.src=frames+pose+'.webp';}
  window.addEventListener('hashchange',sync);
  new MutationObserver(sync).observe(document.querySelector('.main-content'),{subtree:true,attributes:true,attributeFilter:['class']});
  sync();
})();
