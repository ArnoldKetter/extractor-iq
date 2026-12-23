"""Check the interactive landing page artwork against a Vite preview."""
from argparse import ArgumentParser
from shutil import which

from playwright.sync_api import expect, sync_playwright

parser = ArgumentParser()
parser.add_argument("url", nargs="?", default="http://localhost:4173/")
url = parser.parse_args().url.rstrip("/") + "/landing/"
errors = []


def visit(browser, **options):
    page = browser.new_page(**options)
    page.set_default_timeout(6000)
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.add_init_script("""
        window.starts = []
        new MutationObserver(records => {
          for (const {target} of records) {
            if (target.hasAttribute('data-playing'))
              starts.push([target.parentElement.className, !!document.querySelector('h1.typing')])
          }
        }).observe(document, {subtree:true, attributeFilter:['data-playing']})
    """)
    page.goto(url)
    page.locator(".heroSprite.folder").wait_for()
    return page


def finished(page):
    expect(page.locator(".heroSprite [data-playing]")).to_have_count(0)
    page.wait_for_timeout(650)  # Wait beyond the 500 ms rest in a hover loop.
    expect(page.locator(".heroSprite [data-playing]")).to_have_count(0, timeout=100)


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=which("chromium"))
    page = visit(browser)
    page.locator(".envelope [data-playing]").wait_for()
    finished(page)
    assert page.evaluate("starts") == [["heroSprite envelope", False]]
    page.reload()
    page.wait_for_selector("h1:not(.typing)")
    page.wait_for_timeout(350)
    assert page.evaluate("starts") == []

    for kind in ("envelope", "folder"):
        sprite = page.locator(".heroSprite." + kind)
        playing = sprite.locator("span[data-playing]")
        sprite.hover()
        playing.wait_for()
        playing.wait_for(state="detached")
        playing.wait_for()
        page.mouse.move(1, 1)
        expect(playing).to_have_count(1)
        finished(page)
    assert len(page.evaluate("starts")) == 4

    page.locator(".heroSprite.folder").press("Enter")
    page.locator(".folder [data-playing]").wait_for()
    page.evaluate("scrollTo({top:document.body.scrollHeight, behavior:'instant'})")
    paused = page.locator(".folder [data-playing][data-paused]")
    paused.wait_for(state="attached")
    assert paused.evaluate("""el => el.shadowRoot.querySelector('.bounce')
        .getAnimations()[0].playState === 'paused'""")
    page.evaluate("scrollTo({top:0, behavior:'instant'})")
    page.locator(".folder [data-playing]:not([data-paused])").wait_for()
    finished(page)
    page.close()

    for width in (390, 768):
        page = visit(browser, viewport={"width": width, "height": 850},
                     has_touch=True, is_mobile=True, reduced_motion="reduce")
        expect(page.locator(".heroSprite:disabled")).to_have_count(2)
        assert page.evaluate("starts") == []
        page.emulate_media(reduced_motion="no-preference")
        for kind in ("envelope", "folder"):
            page.locator(".heroSprite." + kind).tap()
            page.locator("." + kind + " [data-playing]").wait_for()
        finished(page)
        assert len(page.evaluate("starts")) == 2
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        page.close()
    browser.close()
    assert not errors, errors
    print("Intro, hover loops, leave, keyboard, pause, touch and reduced motion passed.")
