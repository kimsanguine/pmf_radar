"""방문이 habix.ai와 같은 GA4 속성에 쌓이는지 검사한다. 실행: python3 tests/ga_tag_contracts.py"""
from pathlib import Path

DEMO = Path(__file__).resolve().parent.parent / "demo"
TAG = '<script src="/ga.js" defer></script>'


def main() -> None:
    pages = sorted(DEMO.glob("*.html"))
    assert len(pages) >= 4, pages
    for page in pages:
        assert page.read_text(encoding="utf-8").count(TAG) == 1, page.name

    script = (DEMO / "ga.js").read_text(encoding="utf-8")
    assert "G-2Y0CL2EY4Z" in script
    assert "location.hostname === 'radar.habix.ai'" in script, "운영 주소에서만 보낸다"
    first = script.index("gtag('js', new Date())")
    for flag in ("allow_google_signals", "allow_ad_personalization_signals"):
        assert script.index(f"gtag('set', '{flag}', false);") < first, flag
    print("PASS: GA4 tag on every radar.habix.ai page")


if __name__ == "__main__":
    main()
