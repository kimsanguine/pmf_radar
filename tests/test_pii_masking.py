"""개인정보 마스킹 대조 테스트.

마스킹이 서버, 브라우저, Worker 두 곳에 따로 구현돼 있어서 한 곳만 고치면 곧바로 어긋난다.
같은 입력표(data/pii_cases.json)를 네 구현에 모두 돌려, 어느 한 곳이 개인정보를 흘리거나
멀쩡한 숫자를 가리면 실패하게 한다.
"""

from __future__ import annotations

import json
import subprocess
import sys
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
sys.path.insert(0, str(ROOT / "tests" / "support"))

import server  # noqa: E402
from golden_eval import run_browser_probe  # noqa: E402

CASES = json.loads((ROOT / "data" / "pii_cases.json").read_text(encoding="utf-8"))
ALL = CASES["mask"] + CASES["keep"]
TEXTS = [c["text"] for c in ALL]

TS_MODULES = ["workers/_shared/mask-pii.ts", "workers/email-inbound/src/normalize.ts"]


def _run_ts(module: str) -> list[str]:
    done = subprocess.run(
        ["bun", str(ROOT / "tests" / "support" / "mask_probe.ts")],
        input=json.dumps({"module": module, "texts": TEXTS}), capture_output=True, text=True, check=True,
    )
    return json.loads(done.stdout)


IMPLEMENTATIONS = {
    "server.py": lambda: [server.mask_pii(t) for t in TEXTS],
    "demo/assets/radar.js": lambda: [r["masked"] for r in run_browser_probe(TEXTS)],
    **{m: (lambda m=m: _run_ts(m)) for m in TS_MODULES},
}


@pytest.fixture(scope="module", params=list(IMPLEMENTATIONS))
def masked_outputs(request):
    return request.param, dict(zip((c["id"] for c in ALL), IMPLEMENTATIONS[request.param]()))


@pytest.mark.parametrize("case", CASES["mask"], ids=lambda c: c["id"])
def test_personal_data_does_not_survive_masking(masked_outputs, case):
    name, outputs = masked_outputs
    result = outputs[case["id"]]
    leaked = [s for s in case["must_not_contain"] if s in result]
    assert not leaked, f"{name}: {case['id']} 에서 {leaked} 가 남았습니다 -> {result!r}"


@pytest.mark.parametrize("case", CASES["keep"], ids=lambda c: c["id"])
def test_ordinary_numbers_are_not_masked(masked_outputs, case):
    name, outputs = masked_outputs
    result = outputs[case["id"]]
    lost = [s for s in case["must_keep"] if s not in result]
    assert not lost, f"{name}: {case['id']} 에서 {lost} 가 가려졌습니다 -> {result!r}"


def test_segment_is_masked_before_it_is_sent_to_the_model():
    """"[채널톡] 이영희 younghee@example.com: ..." 형식에서는 콜론 앞 이름과 이메일이 segment 로 들어간다.
    message 만 가리면 이 값이 그대로 서버와 OpenAI 요청에 실린다."""
    records = server.normalize_records([{"message": "결제가 두 번 됐어요", "segment": "이영희 younghee@example.com 010-2345-6789"}])
    segment = records[0]["segment"]
    assert "younghee" not in segment and "2345" not in segment, segment
