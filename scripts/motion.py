"""Check the desktop theme with Python Playwright against a Vite preview."""
from argparse import ArgumentParser
from shutil import which

from playwright.sync_api import sync_playwright

parser = ArgumentParser()
parser.add_argument("url", nargs="?", default="http://localhost:4173/")
url = parser.parse_args().url.rstrip("/") + "/"
errors = []


def open_page(browser, path="", **options):
    page = browser.new_page(**options)
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.set_default_timeout(7000)
    # Record short animations so assertions don't depend on the machine's frame rate.
    page.add_init_script("""
        window.effects = []
        document.addEventListener('animationstart', e => effects.push(e.animationName))
        window.addEventListener('click', e => {
          const control = e.target.closest('button, a, summary')
          if (control?.getAnimations().some(a => a.effect.getKeyframes()[0].translate === '0px 2px'))
            effects.push('bounce')
        })
        new MutationObserver(records => {
          for (const {target} of records)
            if (target.classList.contains('typing')) effects.push(target.id || target.localName)
        }).observe(document, {subtree: true, attributeFilter: ['class']})
    """)
    page.goto(url + path, wait_until="networkidle")
    return page


def settled(page):
    page.wait_for_function("""() => !document.querySelector('.typing') &&
        !CSS.highlights.get('untyped')?.size && !CSS.highlights.get('caret')?.size""")
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=which("chromium"))
    page = open_page(browser)
    assert page.locator("h1").inner_text() == "Import email lists"
    paste = page.get_by_role("button", name="Paste text")
    paste.hover()
    page.wait_for_function("effects.includes('hop') && effects.includes('icon-hop')")
    paste.click()
    page.locator("#paste-title").wait_for()
    page.keyboard.press("Escape")
    paste.press("Enter")
    page.locator("#paste-title").wait_for()
    settled(page)
    assert page.evaluate("effects.filter(e => e === 'bounce').length >= 2"), page.evaluate("effects")
    assert page.evaluate("effects.filter(e => e === 'paste-title').length >= 2")
    page.keyboard.press("Escape")
    page.get_by_text("Try sample files").click()
    page.get_by_text("View results").click()
    page.locator(".review").wait_for()
    assert page.evaluate("effects.filter(e => e === 'h1').length >= 2")
    assert not page.locator("table .typing, .metric .typing").count()
    settled(page)
    page.close()

    phone = open_page(browser, "landing/", viewport={"width": 375, "height": 812}, has_touch=True)
    assert phone.evaluate("effects.includes('h1')")
    phone.locator("summary").first.tap()
    phone.locator("details[open] p").wait_for()
    phone.wait_for_function("effects.includes('bounce')")
    settled(phone)
    phone.close()

    for route in ["", "landing/"]:
        page = open_page(browser, route, reduced_motion="reduce")
        page.locator("summary").first.hover()
        page.locator("summary").first.click()
        page.locator("details[open] p").first.wait_for()
        settled(page)
        assert page.evaluate("effects.length === 0"), page.evaluate("effects")
        page.close()
    browser.close()
    assert not errors, errors
    print("Typing, hover, mouse, keyboard, touch and reduced motion passed.")
