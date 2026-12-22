"""radar 로컬 분류기 품질 테스트.

시험지는 data/golden_inquiries.json(정답 라벨을 감춘 합성 문의)이다. 숫자는 규칙을 고칠 때 떨어지지
않게 하는 하한선이고, 하한선이 의미 있으려면 시험지가 규칙과 독립이어야 한다. items 와 holdout 은
작성자가 규칙을 짜면서 본 문장이라 낙관적이다. 독립 수치는 blind2(규칙을 한 번도 보지 못한 작성자가
쓰고 튜닝 없이 한 번만 측정)를 보고한다.
"""

from __future__ import annotations

import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent / "support"))

from golden_eval import evaluate, run_browser_probe  # noqa: E402

SPLITS = ["items", "holdout", "blind1", "blind2"]

# 분류 정확도 하한선. 규칙을 맞춰 본 세트는 높고, 한 번도 맞춰 보지 않은 blind2 는 측정값(55%) 아래로만 내려가지 않게 한다.
# blind2 의 55% 는 키워드 규칙의 일반화 한계다. 규칙을 더 늘려 이 숫자를 올리려 하지 말고 새 독립 시험지로 다시 잰다.
FLOOR = {"items": 0.85, "holdout": 0.85, "blind1": 0.85, "blind2": 0.5}


def _available(split: str) -> bool:
    from golden_eval import load_items

    try:
        load_items(split)
        return True
    except KeyError:
        return False


@pytest.mark.parametrize("split", [s for s in SPLITS if _available(s)])
def test_pasted_inquiries_are_classified_not_dumped_into_other(split):
    """붙여넣기 화면은 모든 줄에 label_hint="other"를 붙여 보낸다. 예전에는 이 값이 규칙을 건너뛰게 해서
    붙여 넣은 문의가 전부 "기타 신호"가 되고 결과 화면이 샘플 데이터 그대로였다."""
    report = evaluate(split, "other")
    assert report["category_correct"] / report["total"] >= FLOOR[split], report["category_misses"]


@pytest.mark.parametrize("split", [s for s in SPLITS if _available(s)])
def test_strong_is_not_handed_out_without_evidence(split):
    """strong은 우선순위와 "개선 후보" 표시를 끌어올린다. 근거 없이 strong이 나오면 운영자가 엉뚱한 일을 먼저 한다."""
    report = evaluate(split, "other")
    assert len(report["strong_wrong"]) <= 2, report["strong_wrong"]


def test_an_explicit_category_choice_is_still_honored():
    """사람이 분류를 직접 골랐다면 규칙이 그것을 뒤집지 않는다."""
    result = run_browser_probe(["가격이 궁금해요"], "setup")[0]
    assert result["category"] == "setup"


def test_words_inside_other_words_do_not_trigger_a_category():
    """"맥락"의 "맥"이 설치 실패로 잡혀 OS별 복구 처방이 붙던 문제."""
    result = run_browser_probe(["제품 사용 맥락을 잘 모르겠어요."], "other")[0]
    assert result["category"] == "other"
    assert "설치" not in result["decision"] and "OS" not in result["decision"]


def test_unclassified_is_labeled_for_human_review_without_a_made_up_prescription():
    result = run_browser_probe(["네."], "other")[0]
    assert result["category"] == "other"
    assert "사람" in result["ruleName"]


def test_strength_comes_with_evidence_quotes_from_the_message():
    """strong 옆에 왜 strong인지 원문 낱말이 붙는다."""
    result = run_browser_probe(["어제 결제가 두 번 됐어요. 카드 알림이 두 건 와서 취소해 주셔야 합니다."], "other")[0]
    assert result["strength"] == "strong"
    assert "두 번 됐" in result["reason"]


def test_a_message_without_evidence_says_so_instead_of_claiming_it():
    result = run_browser_probe(["다크 모드가 있으면 좋겠어요."], "other")[0]
    assert result["strength"] == "weak"
    assert "근거" in result["reason"]


def test_build_is_not_shown_as_a_confirmed_decision():
    """hplan은 build 결정에 인터뷰 근거를 요구한다. 문의 묶음만으로 "BUILD"라고 보이게 하지 않는다."""
    result = run_browser_probe(["실습 4번에서 같은 에러가 세 번째예요."], "other")[0]
    assert result["label"] != "BUILD"
    assert "인터뷰" in result["label"]


def test_inquiries_the_server_dropped_are_filled_by_local_rules():
    """모델이 문의 몇 건을 응답에서 빠뜨리는 일이 실제로 있었다(60건 중 2건). 빠진 문의가 화면에서 조용히
    사라지면 운영자는 그 문의가 있었는지도 모른다."""
    import json
    import subprocess

    records = [
        {"id": "r1", "message": "결제가 두 번 됐어요"},
        {"id": "r2", "message": "택배가 열흘째 안 와요"},
        {"id": "r3", "message": "앱이 자꾸 꺼져요"},
    ]
    done = subprocess.run(
        ["node", str(Path(__file__).resolve().parent / "support" / "radar_probe.js")],
        input=json.dumps({"fill_missing": {"records": records, "api_ids": ["r1", "r3"]}}),
        capture_output=True, text=True, check=True,
    )
    result = json.loads(done.stdout)
    assert [s["id"] for s in result["signals"]] == ["r1", "r3", "r2"]
    assert result["filledIds"] == ["r2"]
    filled = next(s for s in result["signals"] if s["id"] == "r2")
    assert filled["source"] == "local" and filled["category"] == "delivery"
