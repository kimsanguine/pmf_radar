"""radar 첫 페이지의 구조 테스트.

페이지는 세 묶음이다: 1 해보기(입력과 결과), 2 알아보기(설명, 접힘), 3 이어서 쓰기(플러그인 연결).
처음 온 사람이 설명 열 화면을 지나지 않고 바로 문의를 붙여 넣을 수 있어야 하고,
화면 스크립트가 찾는 요소가 구조를 바꾼 뒤에도 모두 있어야 한다.
"""

from __future__ import annotations

import re
from pathlib import Path

DEMO = Path(__file__).resolve().parents[1] / "demo"
HTML = (DEMO / "index.html").read_text(encoding="utf-8")
SCRIPT = (DEMO / "assets" / "radar.js").read_text(encoding="utf-8")


def position(marker: str) -> int:
    found = HTML.find(marker)
    assert found >= 0, f"{marker} 이(가) 페이지에 없습니다"
    return found


def test_the_three_groups_come_in_order_try_learn_continue():
    assert position('id="lab"') < position('id="learn"') < position('id="continue"')


def test_try_group_comes_before_any_explanation():
    """첫 화면 아래에 설명 섹션(용어, 작동 흐름, 사용 예시)이 먼저 나오면 입력창까지 11화면이 걸렸다."""
    try_start = position('id="lab"')
    for explanation in ['class="hx-glossary"', 'id="workflow"', 'id="use-cases"', 'id="signals"']:
        assert try_start < position(explanation), explanation


def test_explanations_are_inside_the_collapsed_learn_group():
    learn = HTML[position('id="learn"'):position('id="continue"')]
    for explanation in ['class="hx-glossary"', 'id="workflow"', 'id="use-cases"', 'id="signals"', "radar 를 안 써도 되는 때"]:
        assert explanation in learn, explanation
    assert re.search(r'<details[^>]*id="learn"', HTML) and "open" not in re.search(r'<details[^>]*id="learn"[^>]*>', HTML).group(0)


def test_continue_group_tells_how_to_take_the_result_further():
    block = HTML[position('id="continue"'):position("<footer")]
    for needed in ["import-pmf-radar", "/plugin marketplace add kimsanguine/signal-to-growth", "/plugin marketplace add kimsanguine/hplan"]:
        assert needed in block, needed


def test_every_element_the_script_looks_up_still_exists():
    """구조를 옮기면서 radar.js 가 id 로 찾는 요소가 사라지면 버튼이 조용히 동작하지 않는다."""
    wanted = set(re.findall(r'getElementById\("([^"]+)"\)', SCRIPT)) | set(re.findall(r'getElementById\(`([^`$]+)`\)', SCRIPT))
    present = set(re.findall(r'\bid="([^"]+)"', HTML))
    dynamic = {"confirm-strong", "confirm-medium", "confirm-weak"}  # 템플릿 문자열로 만든 id
    missing = sorted(w for w in wanted - present if w not in dynamic)
    assert not missing, missing
    assert all(f'id="{d}"' in HTML for d in dynamic)
