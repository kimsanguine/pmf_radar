"""사람이 분류를 고치는 기능과 signal-to-growth JSONL 내보내기 테스트."""

from __future__ import annotations

import json
import re
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PROBE = ROOT / "tests" / "support" / "radar_probe.js"


def evaluate(expr: str, *args):
    done = subprocess.run(["node", str(PROBE)], input=json.dumps({"eval": {"expr": expr, "args": list(args)}}), capture_output=True, text=True, check=True)
    return json.loads(done.stdout)


REPRIORITY = "(s) => priorityOf(categoryRules[s.category] || categoryRules.other, s.strength)"
AI_SIGNAL = {
    "id": "a", "segment": "s", "raw": "앱이 자꾸 꺼져요", "category": "delivery", "clusterName": "배송 문제",
    "decisionType": "interview", "strength": "strong", "priority": 3,
    "disagreement": {"rule": "app_bug", "ai": "delivery"},
}


def test_a_person_can_correct_the_category_and_everything_derived_from_it_follows():
    """분류가 틀리면 묶음 이름, 판단 유형, 처방, 우선순위가 모두 틀린 채로 백로그에 들어간다."""
    [fixed] = evaluate(f"applyCategoryOverrides(args[0], new Map(args[1]), {REPRIORITY})", [AI_SIGNAL], [["a", "app_bug"]])
    assert fixed["category"] == "app_bug" and fixed["clusterName"] == "앱 오류"
    assert fixed["decisionType"] == "build" and fixed["human_category"] is True
    assert fixed["original_category"] == "delivery"
    assert "disagreement" not in fixed  # 사람이 정했으므로 사람 확인 표시는 해소된다
    assert fixed["priority"] == 4  # 앱 오류(risk 4) + strong


def test_confirming_the_category_the_ai_chose_also_clears_the_warning():
    [kept] = evaluate("applyCategoryOverrides(args[0], new Map(args[1]))", [AI_SIGNAL], [["a", "delivery"]])
    assert kept["category"] == "delivery" and kept["human_category"] is True
    assert "disagreement" not in kept


def test_unknown_categories_are_ignored():
    [same] = evaluate("applyCategoryOverrides(args[0], new Map(args[1]))", [AI_SIGNAL], [["a", "hack"]])
    assert same == AI_SIGNAL


def test_stored_category_overrides_are_validated():
    restored = evaluate("Object.fromEntries(restoreCategoryOverrides(args[0]))", '{"a":"app_bug","b":"hack","c":1}')
    assert restored == {"a": "app_bug"}
    assert evaluate("Object.fromEntries(restoreCategoryOverrides(args[0]))", "not json") == {}


def test_export_notes_record_the_human_category_decision():
    [fixed] = evaluate(f"applyCategoryOverrides(args[0], new Map(args[1]), {REPRIORITY})", [AI_SIGNAL], [["a", "app_bug"]])
    notes = "\n".join(evaluate("reviewNotes(args[0])", [fixed]))
    assert "앱 오류" in notes and "배송 문제" in notes and "사람이" in notes


ROW = {
    "id": "manual-1i6vqhd", "source": "manual_import", "message_id": "manual-1i6vqhd", "channel": "manual_import",
    "segment": "이영희", "masked_message": "결제가 두 번 됐어요. 카드 [카드번호]입니다.",
    "hitl_required": False, "product_scope": "other", "created_at": "2026-12-22T01:00:00.000Z",
}


def browser_record(row=ROW, secret="test-only-secret"):
    return evaluate("toBridgeRecord(args[0], args[1])", row, secret)


def worker_record(row=ROW, secret="test-only-secret"):
    done = subprocess.run(["bun", str(ROOT / "tests" / "support" / "bridge_probe.ts")], input=json.dumps({"row": row, "secret": secret}), capture_output=True, text=True, check=True)
    return json.loads(done.stdout)


def test_browser_export_matches_the_worker_export_for_the_same_row():
    """브라우저 구현과 Worker 구현이 따로 있다. 한쪽만 고치면 signal-to-growth 가 받는 모양이 어긋난다."""
    assert browser_record() == worker_record()


def test_record_has_the_shape_signal_to_growth_imports():
    record = browser_record()
    assert record["export_version"] == "pmf-radar.stg.v1"
    assert re.fullmatch(r"ref:[A-Za-z0-9_-]{8,192}", record["source_record_ref"])
    assert record["segment"]
    event = record["event"]
    assert re.fullmatch(r"hmac:[0-9a-f]{64}", event["customer_ref_hmac"])
    assert event["privacy"]["redaction_status"] == "redacted"
    assert event["content_redacted"] == ROW["masked_message"]


def test_customer_reference_is_keyed_so_it_cannot_be_guessed_from_the_text():
    first = browser_record(secret="key-one")["event"]["customer_ref_hmac"]
    second = browser_record(secret="key-two")["event"]["customer_ref_hmac"]
    again = browser_record(secret="key-one")["event"]["customer_ref_hmac"]
    assert first != second and first == again
