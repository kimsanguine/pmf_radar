"""사람이 확정한 강도의 저장과, 규칙과 AI 분류가 다를 때의 표시 테스트."""

from __future__ import annotations

import json
import subprocess
from pathlib import Path

PROBE = Path(__file__).resolve().parent / "support" / "radar_probe.js"


def evaluate(expr: str, *args):
    done = subprocess.run(["node", str(PROBE)], input=json.dumps({"eval": {"expr": expr, "args": list(args)}}), capture_output=True, text=True, check=True)
    return json.loads(done.stdout)


def test_confirmations_survive_a_reload():
    """새로고침하면 사람이 확정한 강도가 사라지면 같은 문의를 다시 판단해야 한다."""
    saved = evaluate("Object.fromEntries(restoreConfirmations(serializeConfirmations(new Map(args[0]))))", [["a", "weak"], ["b", "strong"]])
    assert saved == {"a": "weak", "b": "strong"}


def test_stored_text_is_never_trusted():
    """저장소 값은 사용자가 바꾸거나 깨질 수 있다. 올바르지 않은 값은 버리고 화면은 멈추지 않는다."""
    assert evaluate("Object.fromEntries(restoreConfirmations(args[0]))", '{"a":"weak","b":"super","c":5}') == {"a": "weak"}
    assert evaluate("Object.fromEntries(restoreConfirmations(args[0]))", "not json") == {}
    assert evaluate("Object.fromEntries(restoreConfirmations(args[0]))", None) == {}


def test_the_stored_text_has_no_inquiry_text():
    """저장하는 것은 id와 강도뿐이다. 문의 원문이나 이름이 이 브라우저 저장소에 남지 않는다."""
    text = evaluate("serializeConfirmations(new Map(args[0]))", [["manual-abc", "weak"]])
    assert json.loads(text) == {"manual-abc": "weak"}


SIGNALS = [
    {"id": "ai-differs", "category": "delivery", "raw": "앱이 자꾸 꺼져요. 로그인하면 바로 종료돼요.", "segment": "s"},
    {"id": "ai-agrees", "category": "app_bug", "raw": "앱이 자꾸 꺼져요. 로그인하면 바로 종료돼요.", "segment": "s"},
    {"id": "filled-by-rule", "category": "delivery", "raw": "앱이 자꾸 꺼져요.", "source": "local", "segment": "s"},
]


def test_disagreement_between_ai_and_rules_is_flagged_for_a_person():
    """AI와 규칙이 다른 답을 낸 문의는 어느 쪽도 확정하지 않고 사람 확인으로 보낸다(두 답이 같을 때는 90% 맞았다)."""
    flagged = {s["id"]: s for s in evaluate("flagDisagreements(args[0])", SIGNALS)}
    assert flagged["ai-differs"]["disagreement"] == {"rule": "app_bug", "ai": "delivery"}
    assert "disagreement" not in flagged["ai-agrees"]
    assert "disagreement" not in flagged["filled-by-rule"]  # 이미 규칙이 정한 값이라 비교 대상이 아니다


def test_flagging_does_not_change_the_category_the_ai_chose():
    flagged = {s["id"]: s for s in evaluate("flagDisagreements(args[0])", SIGNALS)}
    assert flagged["ai-differs"]["category"] == "delivery"


def test_export_notes_list_disagreements_and_human_decisions():
    signals = evaluate("flagDisagreements(args[0])", SIGNALS)
    signals.append({"id": "c", "segment": "이영희", "strength": "weak", "human_confirmed": True, "evidence_reason": "사람이 weak로 확정(규칙 제안: strong)", "category": "other"})
    notes = "\n".join(evaluate("reviewNotes(args[0])", signals))
    assert "AI=" in notes and "규칙=" in notes
    assert "사람이 확정" in notes and "이영희" in notes
