"""화면 입력과 사람 확정 테스트(브라우저 스크립트를 화면 없이 불러 확인한다)."""

from __future__ import annotations

import json
import subprocess
from pathlib import Path

PROBE = Path(__file__).resolve().parent / "support" / "radar_probe.js"


def probe(request: dict):
    done = subprocess.run(["node", str(PROBE)], input=json.dumps(request), capture_output=True, text=True, check=True)
    return json.loads(done.stdout)


PASTE = "[채널톡] 이영희 younghee@example.com 010-2345-6789: 결제가 두 번 됐어요. 카드 4111-1111-1111-1111 입니다."


def test_pasted_lines_are_masked_before_they_reach_the_screen():
    """콜론 앞이 segment 로 들어가 검토 큐 제목에 이름과 이메일이 그대로 보이던 문제. 메시지도 같은 규칙으로 가린다."""
    record = probe({"parse": {"kind": "manual", "text": PASTE}})[0]
    shown = record["segment"] + " " + record["message"]
    for secret in ["younghee", "2345-6789", "4111"]:
        assert secret not in shown, shown


def test_csv_and_json_imports_are_masked_too():
    csv_text = "id,channel,segment,message\nc1,manual,김민지 님 younghee@example.com,전화는 010-2345-6789 입니다"
    json_text = json.dumps([{"id": "j1", "segment": "younghee@example.com", "message": "카드 4111-1111-1111-1111"}])
    for kind, text in (("csv", csv_text), ("json", json_text)):
        record = probe({"parse": {"kind": kind, "text": text}})[0]
        shown = record["segment"] + " " + record["message"]
        for secret in ["younghee", "2345-6789", "4111"]:
            assert secret not in shown, (kind, shown)


def test_pressing_analyze_twice_does_not_duplicate_the_same_line():
    """같은 줄은 같은 id 를 받아야 한다. 누를 때마다 새 id 가 생기면 같은 문의가 쌓여 집계가 부풀려진다."""
    first = probe({"parse": {"kind": "manual", "text": PASTE}})[0]["id"]
    second = probe({"parse": {"kind": "manual", "text": PASTE}})[0]["id"]
    assert first == second


def test_human_confirmation_overrides_the_rule_suggestion():
    signals = [
        {"id": "a", "strength": "strong", "priority": 5, "evidence_reason": "strong 제안: 시간 손실"},
        {"id": "b", "strength": "weak", "priority": 1, "evidence_reason": "weak 제안"},
    ]
    result = probe({"confirm": {"signals": signals, "pairs": [["a", "weak"]]}})
    a, b = result
    assert a["strength"] == "weak" and a["human_confirmed"] is True
    assert "사람이" in a["evidence_reason"] and "strong" in a["evidence_reason"]  # 규칙이 뭐라고 제안했는지 남긴다
    assert b == signals[1]  # 확정하지 않은 신호는 그대로
