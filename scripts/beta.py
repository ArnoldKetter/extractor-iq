"""Run against a local production preview. Uses only synthetic data and isolated profiles."""
import csv
from argparse import ArgumentParser
from io import StringIO
from shutil import which
from playwright.sync_api import sync_playwright, expect

parser = ArgumentParser()
parser.add_argument("url", nargs="?", default="http://localhost:4173/")
url = parser.parse_args().url.rstrip("/") + "/"
errors = []


def start(browser, init=None):
    page = browser.new_context(reduced_motion="reduce", accept_downloads=True).new_page()
    page.set_default_timeout(10000)
    page.on("pageerror", lambda error: errors.append(str(error)))
    if init:
        page.add_init_script(init)
    page.goto(url)
    page.get_by_text("Import email lists", exact=True).wait_for()
    return page


def click(page, label):
    page.get_by_role("button", name=label, exact=True).click()


def upload(page, *lists):
    page.locator("input[multiple]").set_input_files([
        {"name": f"{i}.csv", "mimeType": "text/csv", "buffer": content.encode()}
        for i, content in enumerate(lists)
    ])


def download(page, button):
    with page.expect_download() as data:
        click(page, button)
    return list(csv.DictReader(StringIO(data.value.path().read_text(encoding="utf-8-sig"))))


def fits(page):
    for width in (1440, 1024, 881, 768, 701, 390, 375, 320):
        page.set_viewport_size({"width": width, "height": 850})
        assert page.evaluate("document.documentElement.scrollWidth === innerWidth"), width
        assert page.get_by_text("V2.2 Beta", exact=True).is_visible()


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=which("chromium"))
    p = start(browser)
    fits(p)
    expect(p.get_by_label("Recover unfinished work")).not_to_be_checked()
    click(p, "Try sample files")
    p.get_by_text("DEMO MODE").wait_for()
    click(p, "Exit demo")
    click(p, "Try sample files")
    click(p, "View results")
    click(p, "Edit imports")
    upload(p, "one@example.org,One\ntwo@example.org,Two", "Email,City\nthree@example.org,Paris")
    p.get_by_text("The first row looks like contact data").wait_for()
    assert not p.get_by_text("DEMO MODE").count()
    assert not p.get_by_text("View results").count()
    fits(p)
    p.get_by_label("First row for 0.csv").select_option("data")
    click(p, "View results")
    rows = download(p, "Export CSV (3)")
    assert [row["extractedEmail"] for row in rows] == ["one@example.org", "two@example.org", "three@example.org"]
    assert rows[0]["Column 2"] == "One" and rows[2]["City"] == "Paris"
    p.close()
    p = start(browser)
    click(p, "Try sample files")
    click(p, "Paste text")
    p.get_by_label("Email addresses", exact=True).fill("only@example.org")
    click(p, "Add list")
    click(p, "View results")
    assert download(p, "Export CSV (1)")[0]["extractedEmail"] == "only@example.org"
    p.close()
    print("Demo replacement, header confirmation and mixed-file export passed.")

    p = start(browser)
    p.locator(".rules summary").click()
    p.get_by_label("Suppression list", exact=True).fill("last@example.org first@example.net example.net")
    click(p, "Apply rules")
    upload(p, "Email\n" + "".join(f"p{i}@example.org\n" for i in range(20)) +
           "first@example.net\nsecond@example.net\nlast@example.org\nbad\nfirst@example.net")
    click(p, "View results")
    click(p, "Export CSV (23)")
    expect(p.locator(".exportWarning dd")).to_have_text(["23", "−2", "−1", "20"])
    fits(p)
    click(p, "Cancel")
    click(p, "Export CSV (23)")
    rows = download(p, "Export 20 contacts")
    assert {row["extractedEmail"] for row in rows} == {f"p{i}@example.org" for i in range(20)}
    click(p, "Export CSV (23)")
    assert len(download(p, "Include all 23")) == 23
    click(p, "Review")
    click(p, "Export CSV (3)")
    expect(p.get_by_role("button", name="Export 0 contacts")).to_be_disabled()
    click(p, "Cancel")
    click(p, "Duplicates")
    assert download(p, "Export CSV (1)")[0]["list_status"] == "Duplicate"
    click(p, "Kept")
    click(p, "Remove p0@example.org")
    click(p, "Edit imports")
    p.once("dialog", lambda dialog: dialog.dismiss())
    p.get_by_label("First row for 0.csv").select_option("data")
    click(p, "View results")
    expect(p.get_by_text("1 removed by you", exact=False)).to_be_visible()
    p.close()
    print("Suppression, overlapping flags, cancellation, audit and reset protection passed.")

    p = start(browser, """window.showSaveFilePicker = async () => { throw Error('No file picker') }""")
    p.locator(".rules summary").click()
    p.get_by_label("Suppression list", exact=True).fill("p50000@example.org")
    click(p, "Apply rules")
    upload(p, "Email"+ "".join(f"\np{i}@example.org" for i in range(50001)))
    click(p, "View results")
    click(p, "Export CSV (50,001)")
    click(p, "Export 50,000 contacts")
    kept = download(p, "Download")
    assert len(kept) == 50000 and all(r["extractedEmail"] != "p50000@example.org" for r in kept)
    p.close()
    print("Large-file fallback preserved exclusions.")

    p = start(browser, """navigator.storage.estimate = async () => ({quota:100,usage:99})""")
    notices = []
    p.on("dialog", lambda d: (notices.append(d.message), d.dismiss() if len(notices) == 1 else d.accept()))
    upload(p, "Email\nsmall@example.org")
    click(p, "Retry")
    click(p, "View results")
    assert len(notices) == 2 and "Low browser storage" in notices[0]
    p.close()

    p = start(browser)

    def interrupt_third_write(route):
        response = route.fetch()
        prefix = """let writes = 0
          const putRecovery = IDBObjectStore.prototype.put
          IDBObjectStore.prototype.put = function(value, ...args) {
            if (this.name === 'sessions' && value.blob && ++writes === 3) {
              this.transaction.abort()
              return
            }
            return putRecovery.call(this, value, ...args)
          };"""
        route.fulfill(response=response, body=prefix + response.text())

    p.route("**/*emailWorker*", interrupt_third_write)
    events = []
    p.on("dialog", lambda d: (events.append(d.type), d.accept()))
    p.get_by_label("Recover unfinished work").check()
    expect(p.get_by_label("Recover unfinished work")).to_be_checked()
    click(p, "Try sample files")
    click(p, "View results")
    p.wait_for_timeout(950)
    assert not p.locator(".recoveryStatus").count()
    click(p, "Exit demo")
    upload(p, "Email\na@example.org\nb@example.org\nc@example.org")
    click(p, "View results")
    p.get_by_text("Recovery copy saved.").wait_for()
    click(p, "Remove a@example.org")
    p.get_by_text("Recovery copy saved.").wait_for()
    other = p.context.new_page()
    other.goto(url)
    expect(other.get_by_label("Recover unfinished work")).to_be_checked()
    assert not other.get_by_text("Restore session").count()
    other.close()
    p.bring_to_front()
    click(p, "Remove b@example.org")
    p.get_by_text("Recovery update failed.", exact=False).wait_for()
    p.reload()
    assert "beforeunload" in events, events
    click(p, "Restore session")
    assert len(download(p, "Export CSV (2)")) == 2
    click(p, "Save project")
    p.get_by_label("Project name").fill("Kept separately")
    click(p, "Save locally")
    p.get_by_text("in History on this browser", exact=False).wait_for()
    events.clear()
    p.reload()
    p.get_by_text("Import email lists", exact=True).wait_for()
    assert not events, events
    expect(p.get_by_label("Recover unfinished work")).to_be_checked()
    assert not p.get_by_text("Restore session").count()
    upload(p, "Email\nnew@example.org")
    click(p, "View results")
    p.get_by_text("Recovery copy saved.").wait_for()
    p.reload()
    click(p, "Discard session")
    expect(p.locator(".session")).to_have_count(0)
    click(p, "History")
    click(p, "Open")
    assert len(download(p, "Export CSV (2)")) == 2
    p.close()
    p = start(browser)
    p.on("dialog", lambda dialog: dialog.accept())
    upload(p, "Email\noriginal@example.org")
    click(p, "View results")
    click(p, "Save project")
    p.get_by_label("Project name").fill("Before quota error")
    click(p, "Save locally")
    p.get_by_text("in History on this browser", exact=False).wait_for()
    click(p, "Edit imports")
    click(p, "Clear all")

    def fail_batch_write(route):
        response = route.fetch()
        prefix = """const originalPut = IDBObjectStore.prototype.put
          IDBObjectStore.prototype.put = function(...args) {
            if (this.name === 'blocks') throw new DOMException('Full', 'QuotaExceededError')
            return originalPut.apply(this, args)
          };"""
        route.fulfill(response=response, body=prefix + response.text())

    p.route("**/*emailWorker*", fail_batch_write)
    upload(p, "Email\nnew@example.org")
    p.get_by_text("Browser storage is full.", exact=False).wait_for()
    p.unroute("**/*emailWorker*", fail_batch_write)
    click(p, "History")
    click(p, "Open")
    assert download(p, "Export CSV (1)")[0]["extractedEmail"] == "original@example.org"
    p.close()
    p = start(browser)
    p.goto(url + "landing/")
    p.locator(".hero").wait_for()
    fits(p)
    browser.close()
    assert not errors, errors
    print("Storage warning, recovery rollback, restore, discard, History and beta layouts passed.")
