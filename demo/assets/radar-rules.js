/* radar 로컬 분류 규칙 (radar.js 보다 먼저 불러온다)
 * - categoryRules: 카테고리별 이름, 판단 유형, 처방 문구
 * - categoryMatchers: 문장에서 카테고리를 고르는 낱말 규칙. 가장 많이 걸린 카테고리가 이긴다.
 * - evidenceFlags / evidenceStrength: 강도(strong, medium, weak)를 근거 칸으로 나눠 제안한다.
 * 규칙에 하나도 걸리지 않으면 "other"(미분류, 사람 확인 필요)로 둔다. 처방 문구를 지어내지 않는다.
 * 시험지: data/golden_inquiries.json, 측정: python tests/support/golden_eval.py
 */

/* Hold 계열 버블 색 (categoryRules.praise / .other 공용) */
const HOLD_COLOR = "#9a9288";

const categoryRules = {
  setup: {
    name: "설치 실패", color: "var(--red)", decisionType: "build", risk: 5,
    push: "첫 설치와 환경 차이에서 시작 전 이탈이 발생",
    anxiety: "내 컴퓨터만 다른 것 같고 시작도 못 한다는 불안",
    decision: "OS별 복구 체크포인트와 에러북을 먼저 만든다",
    reply: "사용 중인 OS와 에러 문구를 확인한 뒤, 해당 체크포인트부터 안내하겠습니다.",
    hold: "운영자 확인 없는 원격 디버깅 자동화"
  },
  practice_blocker: {
    name: "반복 막힘", color: "var(--red)", decisionType: "build", risk: 5,
    push: "실습 중 같은 질문이 반복되고 운영자가 수동 답변을 반복",
    anxiety: "어디서부터 다시 해야 할지 몰라 흐름이 끊김",
    decision: "체크포인트별 복구 파일과 에러 리포트 템플릿을 만든다",
    reply: "지금 막힌 단계와 화면 캡처를 기준으로 복구 체크포인트를 안내하겠습니다.",
    hold: "모든 질문을 일반 FAQ로만 처리"
  },
  concept_confusion: {
    name: "PM 사고 연결", color: "var(--red)", decisionType: "build", risk: 4,
    push: "도구 사용법과 PM 판단 사이의 연결이 약하게 느껴짐",
    anxiety: "멋진 기술을 봐도 PM 역량으로 남지 않을 수 있음",
    decision: "각 실습 앞에 PM 개념 카드와 hplan Gate 장면을 배치한다",
    reply: "이 문의는 기능 문제가 아니라 PM 판단 연결 문제로 보고 보강하겠습니다.",
    hold: "CLI 기능 설명만 더 늘리기"
  },
  output_quality: {
    name: "품질판단", color: "var(--red)", decisionType: "build", risk: 4,
    push: "AI 산출물은 나오지만 승인 기준이 없음",
    anxiety: "틀린 결과를 그대로 업무에 쓸까 봐 불안",
    decision: "good/bad 예시와 채점 루브릭을 추가한다",
    reply: "좋은 결과와 위험한 결과를 나눠 볼 수 있는 루브릭 예시를 함께 드리겠습니다.",
    hold: "예쁜 결과물 갤러리만 추가"
  },
  visualization: {
    name: "시각화 니즈", color: "var(--yellow)", decisionType: "interview", risk: 3,
    push: "텍스트 결과만으로는 임팩트와 공유성이 약함",
    anxiety: "동료나 이해관계자에게 설명하기 어려움",
    decision: "공유 가능한 PMF Radar와 evidence flow를 결과물로 만든다",
    reply: "문의 묶음이 어떤 제품 판단으로 바뀌는지 시각화 예시를 먼저 보여드리겠습니다.",
    hold: "테이블 컬럼만 늘린 대시보드"
  },
  privacy: {
    name: "개인정보", color: "var(--green)", decisionType: "guardrail", risk: 5,
    push: "실제 상담 데이터를 쓰고 싶지만 개인정보가 장벽",
    anxiety: "회사 데이터 유출과 보안 규정 위반",
    decision: "익명화 루틴과 발송 전 human review 정책을 먼저 둔다",
    reply: "실데이터 사용 전에는 익명화 샘플과 보관/삭제 기준부터 확인하겠습니다.",
    hold: "개인정보가 섞인 원문을 분석 엔진에 바로 전송"
  },
  refund_price: {
    name: "구매 불안", color: "var(--yellow)", decisionType: "interview", risk: 4,
    push: "구매 전 난이도와 결과물이 상상되지 않음",
    anxiety: "가격 대비 내 업무에 남는 것이 없을 수 있음",
    decision: "완성 결과물, 난이도 비교, 설치 없는 체험 경로를 먼저 보여준다",
    reply: "구매 전 확인할 수 있는 결과물 샘플과 난이도 기준을 먼저 안내드리겠습니다.",
    hold: "가격 할인만으로 불안 해소"
  },
  buying_trigger: {
    name: "구매 트리거", color: "var(--yellow)", decisionType: "interview", risk: 3,
    push: "내 상황에 맞는 적용 사례가 보이면 결제 의지가 생김",
    anxiety: "내 업무에 그대로 적용될지 확신 부족",
    decision: "업무별 적용 사례와 3분 데모 영상을 랜딩에 둔다",
    reply: "요청하신 업무 맥락에 맞춘 샘플 결과물을 먼저 보여드리겠습니다.",
    hold: "범용 AI 자동화라고 넓게만 말하기"
  },
  retention: {
    name: "재방문/재수강", color: "var(--yellow)", decisionType: "interview", risk: 3,
    push: "업데이트와 반복 활용 기대가 있으나 체계가 부족함",
    anxiety: "버전 변경이나 업무 적용 실패로 다시 쓰지 않을 수 있음",
    decision: "업무별 starter kit와 업데이트 알림 루틴을 검증한다",
    reply: "업데이트 기준과 다시 적용할 수 있는 starter kit 방향을 확인하겠습니다.",
    hold: "모든 업무 템플릿을 한 번에 제작"
  },
  delivery: {
    name: "배송 문제", color: "var(--yellow)", decisionType: "interview", risk: 3,
    push: "주문한 물건이 제때 오지 않거나 상태를 알 수 없음",
    anxiety: "물건이 오지 않거나 돈만 나간 것은 아닌지 하는 불안",
    decision: "같은 배송 문의가 반복되는지 확인하고 안내 문구와 조회 경로를 점검한다",
    reply: "주문번호를 확인한 뒤 현재 배송 상태와 예상 일정을 안내하겠습니다.",
    hold: "원인 확인 없이 일괄 보상부터 제안"
  },
  payment_error: {
    name: "결제 오류", color: "var(--green)", decisionType: "guardrail", risk: 5,
    push: "결제, 청구, 권한 부여가 맞지 않아 돈이나 이용에 직접 영향이 있음",
    anxiety: "돈이 잘못 나가거나 낸 값만큼 이용하지 못할 수 있다는 불안",
    decision: "결제 기록과 대조해 담당자가 직접 확인한다(자동 처리 금지)",
    reply: "결제 내역을 확인한 뒤 담당자가 직접 안내드리겠습니다.",
    hold: "확인 없이 자동 환불이나 자동 답변"
  },
  app_bug: {
    name: "앱 오류", color: "var(--red)", decisionType: "build", risk: 4,
    push: "화면이나 기능이 동작하지 않아 쓰던 일이 막힘",
    anxiety: "계속 쓸 수 있을지, 데이터가 안전한지에 대한 불안",
    decision: "재현 조건(기기, 버전, 화면)을 모아 같은 오류가 반복되는지 확인한다",
    reply: "사용 중인 기기와 앱 버전, 오류가 난 화면을 알려 주시면 확인하겠습니다.",
    hold: "재현 확인 없이 일반 안내문만 발송"
  },
  feature_request: {
    name: "기능 요청", color: "var(--yellow)", decisionType: "interview", risk: 2,
    push: "있으면 좋은 기능을 바람(아직 반복 행동은 확인되지 않음)",
    anxiety: "지금 방식으로는 일이 더디거나 번거로울 수 있음",
    decision: "지금 어떻게 해결하고 있는지(우회 방법)를 먼저 묻고 반복되면 후보로 올린다",
    reply: "의견 감사합니다. 지금은 어떻게 해결하고 계신지 알려 주시면 검토에 반영하겠습니다.",
    hold: "요청 한 건만 보고 바로 개발"
  },
  praise: {
    name: "칭찬", color: HOLD_COLOR, decisionType: "hold", risk: 1,
    push: "감탄은 있으나 반복 행동은 아직 없음",
    anxiety: "후기와 제품 증거를 혼동할 수 있음",
    decision: "후기 후보로 보관하고 build evidence로 과대해석하지 않는다",
    reply: "좋게 봐주셔서 감사합니다. 어떤 장면이 가장 도움이 됐는지도 확인하겠습니다.",
    hold: "칭찬만 보고 기능 우선순위 결정"
  },
  other: {
    name: "미분류 (사람 확인 필요)", color: HOLD_COLOR, decisionType: "hold", risk: 2,
    push: "규칙에 걸리는 낱말이 없어 분류하지 못함",
    anxiety: "원문을 읽기 전에는 무엇이 문제인지 알 수 없음",
    decision: "원문 인용을 그대로 두고 사람이 분류한다",
    reply: "내용을 조금 더 확인한 뒤 담당자가 안내드리겠습니다.",
    hold: "맥락 없이 한 줄 의견으로 바로 개발"
  }
};

/* 카테고리별 낱말 규칙. 걸린 규칙 수가 가장 많은 카테고리가 이기고, 같으면 이 순서가 앞선 쪽이 이긴다.
 * 낱말은 "맥"처럼 다른 낱말 속에 끼는 짧은 글자를 쓰지 않는다(맥락, 맥북이 설치 실패로 분류됐던 문제). */
const categoryMatchers = [
  ["privacy", [/개인정보|법무|익명화|유출|민감 ?정보/, /보안(?!\s*코드)/, /(기록|내역|데이터|정보)(을|를)?\s*(삭제|지워)/, /보관 기간|외부 서버|학습에 (쓰|사용)|주민(등록)?번호|탈퇴|보관(되|돼)/]],
  ["payment_error", [/결제.{0,12}(두 번|이중|중복|실패|거절|금액|완료)|(두 번|이중|중복).{0,8}(결제|청구)/, /승인.{0,6}(거절|실패|됐)|청구가|영수증|쿠폰/, /수강 권한|돈이 빠져|카드 결제/]],
  ["delivery", [/배송|택배|송장|출고/, /주문한 (상품|제품|물건)|상자|도착/]],
  ["setup", [/설치|npm|pip|zsh|터미널|가상환경|command not found/, /명령어를 찾|환경 ?변수|파이썬 버전|권한 오류|permission denied/, /(맥|윈도우|맥북)(에서|으로)/]],
  ["app_bug", [/앱(이|을|에서)|꺼져|종료돼|흰 화면|오류 코드|에러 코드/, /로그인|인증 코드|비밀번호/, /반응이 없|버튼|알림이|안 보여요|화면이 잘/, /결과가 하나도 안 나|사진을 올리면/]],
  ["practice_blocker", [/실습|체크포인트/, /같은 (에러|오류)|질문 게시판/]],
  ["concept_confusion", [/PMF|JTBD|페르소나|PM 사고|사업 판단|hplan/, /개념|연결이 (약|안)|가설 검증|세그먼트|타깃/]],
  ["output_quality", [/맞는지|틀린지|믿을 만|평가 기준|루브릭|품질/, /좋은 결과|나쁜 결과|예시를 (나란히|같이)|체크리스트|빠진 게/]],
  ["visualization", [/시각화|대시보드|그래프|차트|흐름도/, /한눈에|그림이 있으면|화면으로 보여/]],
  ["retention", [/재수강|다시 수강|다음 기수|새 버전|신규 강의/, /업데이트(됐|되|된|가 있)|스타터|starter|템플릿을? 더|알림 받|템플릿/]],
  ["refund_price", [/환불|가격|요금|비용|할인/, /구매 전|분할 ?결제|자동으로 결제/]],
  ["buying_trigger", [/샘플|데모|적용 사례|사례(가|를|도)/, /보여 ?주시면|보고 싶/, /결제(하겠|할게|를 진행)|구매(하겠|할게)/]],
  ["feature_request", [/있으면 좋겠|추가해 (주|줄)|지원도 되면/, /기능이 (없|있으면|필요)|(내려받|내보내)는 기능|정렬하는 기능|초대해서|다크 ?모드/]],
  ["praise", [/좋았|감사|최고|멋지|신기|추천|친절|만족|좋아요|즐겁/]]
];

/* label_hint 가 쓸모 있으려면 사람이 실제로 고른 구체적인 카테고리여야 한다.
 * 붙여넣기 화면의 기본값 "other"(또는 빈 값)는 "고르지 않음"이므로 규칙으로 분류한다. */
function inferCategory(item) {
  const hint = item.label_hint;
  if (hint && hint !== "other" && Object.hasOwn(categoryRules, hint)) return hint;
  const message = item.message || item.raw_message || "";
  let best = "other";
  let bestScore = 0;
  for (const [category, patterns] of categoryMatchers) {
    const score = patterns.filter((pattern) => pattern.test(message)).length;
    if (score > bestScore) {
      best = category;
      bestScore = score;
    }
  }
  return best;
}

/* 강도를 근거 칸으로 나눈다. hplan evidence-rubric과 data/signal_schema.json 의 기준을 따른다.
 *   money_or_churn: 환불, 이탈, 돈이 잘못 나감, 구매 의사 명시
 *   time_loss: 시간 손실(두 시간째, 열흘째 등)
 *   repeat: 반복(매번, 세 번째 등)
 *   workaround: 이미 쓰고 있는 임시방편(복사해서 붙이기, 일일이 캡처 등)
 *   blocked: 지금 막혀 있음
 *   recent: 최근에 일어난 일(어제, 오늘 등)
 * 각 칸은 원문에서 찾은 낱말을 quote 로 함께 돌려준다. */
const evidencePatterns = [
  ["money_or_churn", "돈 또는 이탈", /환불(하고|해 ?주|해 ?달|받고|요청)|환불이? 안|이의 제기|카드 취소|해지|이탈|돈(이|은) 빠졌|돈이 빠져|두 번 (결제|됐)|이중 결제|청구가 나|(결제|구매)(하겠|할게|할 테니|를 진행|진행)/],
  ["time_loss", "시간 손실", /(\d+|한|두|세|네)\s*(분|시간|주)\s*(째|동안|넘게)|열흘째|며칠째|일주일째|날렸|미뤘|밀렸|(일주일|열흘|이틀|사흘|보름|\d+일|\d+주)\s*(이|째|동안|넘게)?\s*(지났|째|넘게|동안)/],
  ["repeat", "반복", /반복|매번|매주|자꾸|\d+번째|(두|세|네|다섯|여섯|여러) ?번째?|다시 문의|또 (문의|연락)/],
  ["workaround", "임시방편", /복사(해서|해)|캡처|일일이|다시 (깔|설치|읽)|직접 (옮|입력)|물어보고|감으로/],
  ["blocked", "지금 막힘", /못 ?(하고|했|써|쓰|열|넘어)|막혔|막혀|안 열(려|립)|멈췄|안 와요|답이 (없|안)|막아|안 나와|안 돼요|꺼져|종료돼|흰 화면|찾을 수 없/],
  ["recent", "최근", /어제|오늘|아침|점심|방금|이번 (주|달)/]
];

function evidenceFlags(message) {
  return evidencePatterns.flatMap(([kind, label, pattern]) => {
    const found = pattern.exec(message);
    return found ? [{ kind, label, quote: found[0] }] : [];
  });
}

/* strong: 돈/이탈 명시, 시간 손실, 반복+(막힘|최근|임시방편), 막힘+최근, 임시방편+최근
 * weak: 칭찬, 기능 요청, 미분류처럼 증거가 약한 카테고리이거나 20자 이하의 짧은 한 줄(strong 근거가 없을 때)
 * medium: 나머지(불편은 분명하지만 근거가 일부만 있음)
 * 이 값은 규칙이 내는 제안이다. 사람이 확정하기 전까지 근거로만 쓴다. */
/* 막연한 희망이나 급하지 않다는 표현. 근거 칸이 없을 때만 weak 로 내린다. */
const vagueWish = /불편한 건 아니|나중에 생각|그냥 궁금|예쁘겠|좋긴 하겠|언젠가/;

function evidenceStrength(item, rule, flags) {
  const message = item.message || item.raw_message || "";
  const found = new Set((flags || evidenceFlags(message)).map((flag) => flag.kind));
  const strong = found.has("money_or_churn") || found.has("time_loss")
    || (found.has("repeat") && (found.has("blocked") || found.has("recent") || found.has("workaround")))
    || (found.has("blocked") && found.has("recent"))
    || (found.has("workaround") && found.has("recent"));
  if (strong) return "strong";
  const weakCategory = rule.risk <= 2;
  if (weakCategory || message.length <= 20 || vagueWish.test(message)) return "weak";
  return "medium";
}

function evidenceQuote(flags, kind) {
  const found = flags.find((flag) => flag.kind === kind);
  return found ? `"${found.quote}"` : "";
}

/* 강도를 왜 그렇게 제안했는지 원문 낱말과 함께 적는다. 근거 칸이 하나도 없으면 없다고 적는다. */
function evidenceReason(strength, flags) {
  if (!flags.length) return `${strength} 제안: 원문에서 근거 낱말을 찾지 못함`;
  return `${strength} 제안: ${flags.map((flag) => `${flag.label} ${evidenceQuote(flags, flag.kind)}`).join(", ")}`;
}

/* 판단 유형 표시. 내부 값(build, interview, guardrail, hold)은 그대로 두고 화면 글자만 바꾼다.
 * hplan 은 build 결정에 인터뷰 근거를 요구하므로, 문의 묶음만으로는 "BUILD" 라고 확정해 보이지 않게 한다. */
const decisionLabels = {
  build: "개선 후보(인터뷰 확인 전)",
  interview: "인터뷰 후보",
  guardrail: "GUARDRAIL(사람 확인)",
  hold: "HOLD"
};

function decisionLabel(type) {
  return decisionLabels[type] || String(type).toUpperCase();
}

/* 서버(모델)가 응답에서 빠뜨린 문의를 로컬 규칙으로 채운다. 빠진 문의가 화면에서 조용히 사라지지 않게 한다.
 * 채운 신호에는 source: "local" 을 붙여 서버 분석과 구분한다. */
function fillMissingSignals(records, apiSignals, toLocal) {
  const have = new Set(apiSignals.map((signal) => signal.id));
  const filled = records
    .filter((record) => !have.has(record.id))
    .map((record, index) => ({ ...toLocal(record, index), source: "local" }));
  return { signals: [...apiSignals, ...filled], filledIds: filled.map((signal) => signal.id) };
}

/* 사람이 확정한 강도를 규칙 제안 위에 덮어쓴다. 규칙이 뭐라고 제안했는지는 근거 문구에 남긴다.
 * repriority(signal)는 바뀐 강도로 우선순위를 다시 계산하는 함수다. */
function applyConfirmations(signals, confirmed, repriority) {
  return signals.map((signal) => {
    const level = confirmed.get(signal.id);
    if (!["strong", "medium", "weak"].includes(level)) return signal;
    const next = {
      ...signal,
      strength: level,
      human_confirmed: true,
      evidence_reason: `사람이 ${level}로 확정(규칙 제안: ${signal.strength})`
    };
    return repriority ? { ...next, priority: repriority(next) } : next;
  });
}

/* 사람이 확정한 강도를 브라우저에 저장하고 불러온다. 저장하는 것은 id 와 강도뿐이라 문의 원문은 남지 않는다.
 * 저장소의 값은 믿지 않는다: 올바른 강도만 받고, 깨진 값은 빈 목록으로 본다. */
function serializeConfirmations(confirmed) {
  return JSON.stringify(Object.fromEntries(confirmed));
}

function restoreConfirmations(text) {
  const restored = new Map();
  try {
    const data = JSON.parse(text);
    if (data && typeof data === "object") {
      Object.entries(data).forEach(([id, level]) => {
        if (["strong", "medium", "weak"].includes(level)) restored.set(id, level);
      });
    }
  } catch (error) {
    // 저장된 값이 없거나 깨졌으면 빈 목록으로 시작한다
  }
  return restored;
}

/* AI(서버)가 고른 카테고리와 브라우저 규칙이 고른 카테고리가 다르면 표시만 한다.
 * 어느 쪽도 확정하지 않으므로 category 는 AI 값 그대로 두고, 사람이 확인하도록 disagreement 를 붙인다.
 * 규칙이 대신 채운 신호(source: local)는 비교 대상이 아니다. */
function flagDisagreements(signals) {
  return signals.map((signal) => {
    if (signal.source === "local" || !signal.raw) return signal;
    const rule = inferCategory({ message: signal.raw });
    return rule === signal.category ? signal : { ...signal, disagreement: { rule, ai: signal.category } };
  });
}

/* 내보내기와 화면에서 쓰는 사람 확인 목록: AI와 규칙이 다른 문의, 사람이 강도를 확정한 문의 */
function reviewNotes(signals) {
  const name = (category) => (categoryRules[category] || categoryRules.other).name;
  return signals.flatMap((signal) => {
    const lines = [];
    if (signal.disagreement) {
      lines.push(`- ${signal.segment}: AI=${name(signal.disagreement.ai)}, 규칙=${name(signal.disagreement.rule)} (사람이 분류를 확인)`);
    }
    if (signal.human_category) {
      const before = signal.original_category && signal.original_category !== signal.category ? ` (이전: ${name(signal.original_category)})` : "";
      lines.push(`- ${signal.segment}: 분류 ${name(signal.category)}(사람이 확정)${before}`);
    }
    if (signal.human_confirmed) {
      lines.push(`- ${signal.segment}: 강도 ${signal.strength}(사람이 확정) / ${signal.evidence_reason}`);
    }
    return lines;
  });
}

/* 사람이 고친 분류. 저장 형식은 강도 확정과 같고(id 와 값만), 알려진 카테고리만 받는다. */
function restoreCategoryOverrides(text) {
  const restored = new Map();
  try {
    const data = JSON.parse(text);
    if (data && typeof data === "object") {
      Object.entries(data).forEach(([id, category]) => {
        if (typeof category === "string" && Object.hasOwn(categoryRules, category)) restored.set(id, category);
      });
    }
  } catch (error) {
    // 저장된 값이 없거나 깨졌으면 빈 목록으로 시작한다
  }
  return restored;
}

/* 사람이 고른 카테고리를 AI와 규칙의 제안 위에 덮어쓴다. 묶음 이름, 판단 유형, 처방 문구, 우선순위가 함께 따라온다.
 * AI가 고른 카테고리를 그대로 확정한 경우에도 사람이 확인한 것이므로 사람 확인 표시를 지운다. */
function applyCategoryOverrides(signals, overrides, repriority) {
  return signals.map((signal) => {
    const category = overrides.get(signal.id);
    if (!category || !Object.hasOwn(categoryRules, category)) return signal;
    const { disagreement, ...rest } = signal;
    if (category === signal.category) return { ...rest, human_category: true };
    const rule = categoryRules[category];
    const next = {
      ...rest,
      original_category: signal.original_category || signal.category,
      category,
      clusterName: rule.name,
      decisionType: rule.decisionType,
      push: rule.push,
      anxiety: rule.anxiety,
      decision: rule.decision,
      reply: rule.reply,
      hold: rule.hold,
      human_category: true
    };
    return repriority ? { ...next, priority: repriority(next) } : next;
  });
}

/* signal-to-growth 가 가져오는 pmf-radar.stg.v1 레코드(브라우저 쪽).
 * workers/_shared/stg-bridge-export.ts 의 manual_import 경로와 같은 모양이어야 한다
 * (tests/test_category_and_bridge.py 가 같은 입력으로 두 구현을 대조한다).
 * customer_ref_hmac 은 내보낼 때마다 새로 만든 임의 키로 계산한다. 키는 저장하지 않으므로 내보내기끼리
 * 고객을 이어 붙일 수 없고, 문장에서 값을 추측할 수도 없다. */
async function bridgeSha256Hex(input) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input));
  return Array.from(new Uint8Array(digest)).map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function bridgeHmacHex(secret, input) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(input));
  return Array.from(new Uint8Array(signature)).map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function toBridgeRecord(row, secret) {
  const idHex = await bridgeSha256Hex(`${row.source}:${row.message_id}`);
  const eventId = `CSE-${idHex.slice(0, 32)}`;
  const messageRefHex = await bridgeSha256Hex(`msg:${row.source}:${row.message_id}`);
  const customerRefHex = await bridgeHmacHex(secret, `${row.source}:${row.message_id}`);
  return {
    export_version: "pmf-radar.stg.v1",
    source_record_ref: `ref:pmf_radar_inbox_${row.id}`,
    product_scope: row.product_scope,
    ...(row.segment ? { segment: row.segment } : {}),
    event: {
      event_id: eventId,
      provider: "manual_import",
      provider_event_id: row.message_id,
      channel: "other",
      direction: "inbound",
      event_type: "message_received",
      occurred_at: row.created_at,
      received_at: row.created_at,
      conversation_ref: `ref:${idHex.slice(0, 32)}`,
      message_ref: `ref:${messageRefHex.slice(0, 32)}`,
      customer_ref_hmac: `hmac:${customerRefHex}`,
      content_redacted: row.masked_message,
      attachment_metadata: [],
      raw_payload_ref: null,
      privacy: { classification: "restricted", redaction_status: "redacted", pii_types_removed: [] },
      consent_or_processing_basis_ref: "POL-PMF-RADAR-INBOX",
      idempotency_key: eventId,
      auth_verified: false,
      verification_assurance: "none",
      provider_status: null,
      canonical_status: "normalized",
      source_evidence_ids: []
    }
  };
}
