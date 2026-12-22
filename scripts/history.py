"""Exercise History against a local production preview. Requires Playwright and Chromium."""
from argparse import ArgumentParser
from shutil import which

from playwright.sync_api import sync_playwright

parser = ArgumentParser()
parser.add_argument("url", nargs="?", default="http://localhost:4173/")
args = parser.parse_args()
errors = []


def new_profile(browser):
    page = browser.new_page(accept_downloads=True)
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("dialog", lambda dialog: dialog.accept())
    page.goto(args.url, wait_until="networkidle")
    return page


def click(page, label):
    page.get_by_role("button", name=label, exact=True).click()


def export_kept(page):
    with page.expect_download() as download:
        click(page, "Export CSV (4)")
    return download.value.path().read_bytes()


def save_project(page, name):
    click(page, "Save project")
    page.get_by_label("Project name").fill(name)
    click(page, "Save locally")
    page.get_by_text("in History on this browser").wait_for()


def delete_project(page, name):
    click(page, "Delete " + name)
    click(page, "Delete project")
    page.get_by_text("No saved projects yet").wait_for()


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=which("chromium"))
    page = new_profile(browser)
    click(page, "Try sample files")
    click(page, "View results")
    click(page, "Remove ari@example.com")
    original = export_kept(page)
    save_project(page, "Sample")
    page.reload()
    click(page, "History")
    click(page, "Open")
    assert export_kept(page) == original
    click(page, "Removed")
    page.get_by_text("ari@example.com", exact=False).wait_for()
    click(page, "History")
    click(page, "Backup")
    password = "Example passphrase for synthetic data"
    page.get_by_label("Passphrase", exact=True).fill(password)
    page.get_by_label("Confirm passphrase").fill(password)
    with page.expect_download() as download:
        click(page, "Download backup")
    backup = download.value.path().read_bytes()
    assert b"ari@example.com" not in backup
    delete_project(page, "Sample")
    page.reload()
    click(page, "History")
    page.get_by_text("No saved projects yet").wait_for()
    page.close()

    page = new_profile(browser)
    page.set_viewport_size({"width": 375, "height": 812})
    click(page, "History")
    click(page, "Restore backup")
    page.get_by_label("Backup file").set_input_files({
        "name": "test.extractoriq", "mimeType": "application/octet-stream", "buffer": backup,
    })
    page.get_by_label("Passphrase", exact=True).fill("wrong")
    click(page, "Restore")
    page.get_by_text("Incorrect passphrase").wait_for()
    page.get_by_label("Passphrase", exact=True).fill(password)
    click(page, "Restore")
    page.get_by_text("Backup restored").wait_for()
    assert export_kept(page) == original
    click(page, "Duplicates")
    page.get_by_text("ARI@example.com", exact=True).wait_for()
    save_project(page, "Mobile copy")
    click(page, "History")
    assert page.evaluate("document.documentElement.scrollWidth") <= 375
    click(page, "Open")
    page.get_by_text("Working copy opened").wait_for()
    page.get_by_text("ARI@example.com", exact=True).wait_for()
    click(page, "Kept")
    assert export_kept(page) == original
    click(page, "New import")
    click(page, "History")
    delete_project(page, "Mobile copy")
    assert not errors, errors
    browser.close()
    print("Save, reload, re-export, deletion and encrypted transfer passed.")
