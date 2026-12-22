"""골든셋(data/golden_inquiries.json)으로 radar 분류기와 마스킹을 재는 도구. 테스트와 수동 측정이 함께 쓴다."""

from __future__ import annotations

import json
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))

import server  # noqa: E402


def load_items(split: str = "items") -> list[dict]:
    """split: items(튜닝에 쓴 60건) 또는 holdout(규칙을 맞추는 데 쓰지 않은 24건)"""
    return json.loads((ROOT / "data" / "golden_inquiries.json").read_text(encoding="utf-8"))[split]


def run_browser_probe(messages: list[str], label_hint: str | None = None) -> list[dict]:
    """label_hint: 붙여넣기 화면은 분류 힌트 기본값 "other"를 모든 줄에 붙여 보낸다. 그 경로를 재현하려면 "other"를 넘긴다."""
    payload = {"messages": messages} if label_hint is None else {"messages": messages, "label_hint": label_hint}
    done = subprocess.run(
        ["node", str(ROOT / "tests" / "support" / "radar_probe.js")],
        input=json.dumps(payload), capture_output=True, text=True, check=True,
    )
    return json.loads(done.stdout)


def evaluate(split: str = "items", label_hint: str | None = None) -> dict:
    items = load_items(split)
    results = run_browser_probe([i["message"] for i in items], label_hint)
    correct = 0
    strong_wrong = []   # 정답은 strong이 아닌데 strong으로 판정
    strong_missed = []  # 정답은 strong인데 strong이 아님
    misses = []
    for item, got in zip(items, results):
        if got["category"] == item["expected_category"]:
            correct += 1
        else:
            misses.append((item["id"], item["expected_category"], got["category"]))
        if got["strength"] == "strong" and item["expected_strength"] != "strong":
            strong_wrong.append(item["id"])
        if got["strength"] != "strong" and item["expected_strength"] == "strong":
            strong_missed.append(item["id"])
    pii_cases = [(i, r) for i, r in zip(items, results) if i.get("pii")]
    browser_leaks = [(i["id"], p) for i, r in pii_cases for p in i["pii"] if p in r["masked"]]
    server_leaks = [(i["id"], p) for i, _ in pii_cases for p in i["pii"] if p in server.mask_pii(i["message"])]
    strong_expected = sum(1 for i in items if i["expected_strength"] == "strong")
    strong_got = sum(1 for r in results if r["strength"] == "strong")
    return {
        "total": len(items),
        "category_correct": correct,
        "category_misses": misses,
        "strong_expected": strong_expected,
        "strong_got": strong_got,
        "strong_wrong": strong_wrong,
        "strong_missed": strong_missed,
        "browser_pii_leaks": browser_leaks,
        "server_pii_leaks": server_leaks,
    }


def print_report(title: str, report: dict, detail: bool = False) -> None:
    n = report["total"]
    print(f"[{title}]")
    print(f"  분류 정확도: {report['category_correct']}/{n} ({report['category_correct'] / n:.0%})")
    print(f"  strong 정답 {report['strong_expected']}건 중 놓침 {len(report['strong_missed'])}건, strong 과잉 판정 {len(report['strong_wrong'])}건 (판정 총 {report['strong_got']}건)")
    print("  브라우저 마스킹 누출:", report["browser_pii_leaks"])
    print("  서버 마스킹 누출:", report["server_pii_leaks"])
    if detail:
        for miss in report["category_misses"]:
            print("    오분류", miss)


if __name__ == "__main__":
    detail = "--detail" in sys.argv
    print_report("튜닝용 60건, 힌트 없음", evaluate("items"), detail)
    print_report("튜닝용 60건, 붙여넣기 화면 기본값(label_hint=other)", evaluate("items", "other"), detail)
    print_report("홀드아웃 24건, 힌트 없음", evaluate("holdout"), detail)
    print_report("홀드아웃 24건, 붙여넣기 화면 기본값(label_hint=other)", evaluate("holdout", "other"), detail)
