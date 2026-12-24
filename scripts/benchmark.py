"""Run after npm run build. Requires Python Playwright and Chromium."""
from argparse import ArgumentParser
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from shutil import which
from tempfile import TemporaryDirectory
from threading import Thread
from time import monotonic

from playwright.sync_api import sync_playwright

parser = ArgumentParser()
parser.add_argument("--history", action="store_true", help="Save a local project, reload and reopen before exporting.")
parser.add_argument("count", type=int, nargs="?", default=1_000_000)
args = parser.parse_args()
size = args.count
if size < 50_000:
    parser.error("Choose at least 50,000 rows to exercise direct file saving.")

dist = Path(__file__).resolve().parents[1] / "dist"
if not (dist / "index.html").exists():
    parser.error("Build the app first.")
handler = partial(SimpleHTTPRequestHandler, directory=str(dist))
with TemporaryDirectory() as tmp, ThreadingHTTPServer(("127.0.0.1", 0), handler) as server, sync_playwright() as pw:
    Thread(target=server.serve_forever, daemon=True).start()
    source = Path(tmp) / "benchmark.csv"
    with source.open("w", encoding="utf-8") as f:
        f.write("Email\n")
        for i in range(size):
            f.write(f"person{i}@example.org\n")

    browser = pw.chromium.launch_persistent_context(
        str(Path(tmp) / "profile"), executable_path=which("chromium")
    )
    try:
        page = browser.new_page()
        page.set_default_timeout(600_000)
        page.goto(f"http://127.0.0.1:{server.server_port}")
        def click(name):
            page.get_by_role("button", name=name, exact=True).click()

        start = monotonic()
        page.locator('input[type=file]').first.set_input_files(source)
        click("Pause")
        click("Resume")
        click("View results")
        print(f"Imported in {monotonic()-start:.1f}s", flush=True)
        if args.history:
            click("Save project")
            page.get_by_label("Project name").fill("Scale test")
            click("Save locally")
            page.get_by_text("in History on this browser", exact=False).wait_for()
            print(f"Project saved in {monotonic()-start:.1f}s total", flush=True)
            page.reload()
            page.on("dialog", lambda dialog: dialog.accept())
            click("History")
            click("Open")
            page.get_by_text("Working copy opened", exact=False).wait_for()
            print(f"Reopened in {monotonic()-start:.1f}s total", flush=True)
        # Substitute only the native dialog with a real, private file handle.
        page.evaluate("""() => {
          window.showSaveFilePicker = async () => window.output =
            await (await navigator.storage.getDirectory()).getFileHandle('out.csv', {create:true})
        }""")
        click(f"Export CSV ({size:,})")
        page.get_by_text("CSV saved.", exact=True).wait_for()
        notice = page.locator(".alert").inner_text()
        assert notice == "CSV saved.", notice
        print(f"Saved in {monotonic()-start:.1f}s total", flush=True)
        result = page.evaluate("""async size => {
          const file = await window.output.getFile()
          const stream = file.stream().pipeThrough(new TextDecoderStream()).getReader()
          const seen = new Uint8Array(size)
          let carry = '', count = 0, header = true
          while (true) {
            const {value,done} = await stream.read()
            const rows = (carry + (value || '')).split('\\n')
            if (!done) carry = rows.pop()
            for (const row of rows) {
              if (header) {
                if (!row.startsWith('extractedEmail,Email,')) throw Error('Unexpected header')
                header = false
                continue
              }
              const [email, original] = row.split(',',2)
              const id = Number(email.slice(6,-12))
              if (email !== original || email !== 'person'+id+'@example.org' ||
                  seen[id] || id<0 || id>=size || !Number.isInteger(id)) throw Error(row)
              seen[id] = 1
              count++
            }
            if (done) return { bytes:file.size,count }
          }
        }""", size)
        assert result["count"] == size
        print("Verified", result)
        if args.history:
            click("New import")
            click("History")
            click("Delete Scale test")
            click("Delete project")
            page.get_by_text("No saved projects yet").wait_for()
        else:
            click("Edit imports")
            with page.expect_event("dialog") as confirmation:
                page.once("dialog", lambda dialog: dialog.accept())
                click("Clear all")
            assert "Clear this batch" in confirmation.value.message
        page.wait_for_function("""async () => !(await indexedDB.databases())
          .some(db => db.name.startsWith('extractor-iq-batch-'))""")
    finally:
        browser.close()
        server.shutdown()
