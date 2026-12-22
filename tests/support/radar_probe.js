// radar.js(브라우저 스크립트)를 화면 없이 불러와 분류 결과만 돌려주는 시험용 진입점.
// 입력(stdin): {"messages": ["문의 문장", ...], "label_hint": "other"(선택)}
// 출력(stdout): [{"category", "strength", "masked", "reason", "label", "ruleName", "decision"}, ...]
const fs = require("fs");
const path = require("path");
const vm = require("vm");

// 어떤 속성을 읽어도, 호출해도, 대입해도 문제없는 가짜 DOM 요소
function stub() {
  const fn = function () {};
  return new Proxy(fn, {
    get(_t, key) {
      if (key === Symbol.iterator) return function* () {};
      if (key === "then") return undefined;
      if (key === "classList") return { add() {}, remove() {}, toggle() {} };
      return stub();
    },
    set() { return true; },
    apply() { return stub(); },
  });
}

const sandbox = {
  document: new Proxy({}, { get: () => stub() }),
  window: {},
  console: { log() {}, warn() {}, error() {} },
  localStorage: { getItem: () => null, setItem() {} },
  fetch: () => Promise.reject(new Error("no network in probe")),
  setTimeout: () => 0,
  clearTimeout() {},
  URL, Blob: function () {}, FormData: function () {},
  crypto: require("crypto").webcrypto,
  TextEncoder,
};
sandbox.window = sandbox;
vm.createContext(sandbox);

const assetDir = path.join(__dirname, "..", "..", "demo", "assets");
// 분류 규칙이 별도 파일로 분리돼 있으면 먼저 불러온다
const rulesFile = path.join(assetDir, "radar-rules.js");
if (fs.existsSync(rulesFile)) vm.runInContext(fs.readFileSync(rulesFile, "utf8"), sandbox);
vm.runInContext(fs.readFileSync(path.join(assetDir, "radar.js"), "utf8"), sandbox);

const probe = vm.runInContext(
  `(messages, labelHint) => messages.map((message) => {
     const item = labelHint === undefined ? { message } : { message, label_hint: labelHint };
     const category = inferCategory(item);
     const rule = categoryRules[category] || categoryRules.other;
     const signal = toSignal(item, 0);
     return {
       category,
       strength: evidenceStrength(item, rule),
       masked: ocClientMaskPii(message),
       reason: signal.evidence_reason,
       label: decisionLabel(rule.decisionType),
       ruleName: rule.name,
       decision: rule.decision,
     };
   })`,
  sandbox,
);

let input = "";
process.stdin.on("data", (chunk) => (input += chunk));
process.stdin.on("end", () => {
  const request = JSON.parse(input);
  if (request.list_categories) {
    process.stdout.write(JSON.stringify(vm.runInContext("Object.keys(categoryRules)", sandbox)));
    return;
  }
  if (request.eval) {
    // 시험 전용: 브라우저 스크립트 안에서 식을 계산한다. args 는 JSON 으로 받은 값이다.
    const run = vm.runInContext(`(args) => (${request.eval.expr})`, sandbox);
    Promise.resolve(run(request.eval.args || [])).then((value) => process.stdout.write(JSON.stringify(value)));
    return;
  }
  if (request.parse) {
    const run = vm.runInContext(
      `(kind, text) => (kind === "manual" ? parseManualImport(text) : kind === "csv" ? parseCsvText(text) : parseJsonRecords(text))`,
      sandbox,
    );
    process.stdout.write(JSON.stringify(run(request.parse.kind, request.parse.text)));
    return;
  }
  if (request.confirm) {
    const run = vm.runInContext(
      `(signals, pairs) => applyConfirmations(signals, new Map(pairs), (signal) => 3)`,
      sandbox,
    );
    process.stdout.write(JSON.stringify(run(request.confirm.signals, request.confirm.pairs)));
    return;
  }
  if (request.fill_missing) {
    const { records, api_ids: apiIds } = request.fill_missing;
    const run = vm.runInContext(
      `(records, apiIds) => fillMissingSignals(records, apiIds.map((id) => ({ id })), toSignal)`,
      sandbox,
    );
    process.stdout.write(JSON.stringify(run(records, apiIds)));
    return;
  }
  process.stdout.write(JSON.stringify(probe(request.messages, request.label_hint)));
});
