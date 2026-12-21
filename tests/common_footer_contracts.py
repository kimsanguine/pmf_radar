"""radar의 연락 창구가 개인 이메일과 옛 Tally 폼이 아니라 habix.ai 문의 폼으로 이어지는지 검사한다.
실행: python3 tests/common_footer_contracts.py"""
import re
from pathlib import Path

DEMO = Path(__file__).resolve().parent.parent / "demo"
PAGES = ("index.html", "cases.html", "intro.html")
CONTACT = "https://habix.ai/contact?source=radar"
MODULE = "https://habix.ai/_shared/site-system.v1.js"


def footer_of(html: str) -> str:
    start = html.index('<footer class="hx-site-footer"')
    return html[start:html.index("</footer>", start)]


def main() -> None:
    for name in PAGES:
        html = (DEMO / name).read_text(encoding="utf-8")
        # 공유 렌더러의 옛 푸터(개인 Gmail, Tally)가 다시 그려지면 안 된다.
        assert "data-hx-footer" not in html, f"{name}: 공유 렌더러 푸터 자리가 남아 있다"
        assert html.count('<footer class="hx-site-footer"') == 1, name
        assert "kimsanguine@gmail.com" not in html, f"{name}: 개인 이메일 노출"
        assert "tally.so" not in html, f"{name}: 옛 Tally 폼 링크"
        foot = footer_of(html)
        assert foot.count(CONTACT) == 2, f"{name}: 문의 링크는 푸터 두 곳(문의하기, 하단 문의)"
        assert 'href="mailto:cs@habix.ai"' in foot, name
        # 헤더의 "첫 Loop 진단" 버튼을 덮는 스크립트가 공유 모듈 뒤에 실려야 렌더된 헤더를 고친다.
        assert 0 <= html.index(MODULE) < html.index("assets/radar-cta.js"), f"{name}: radar-cta.js 순서"

    script = (DEMO / "assets" / "radar-cta.js").read_text(encoding="utf-8")
    assert CONTACT in script, "헤더 CTA가 habix.ai 문의 폼으로 가야 한다"
    assert "tally.so" not in script
    assert re.search(r"\.hx-site-header\s+\.hx-cta", script), "공유 헤더의 CTA를 가리켜야 한다"
    print("PASS: radar contact entries go to the habix.ai inquiry form")


if __name__ == "__main__":
    main()
