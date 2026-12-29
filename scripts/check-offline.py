"""Run after building Pages: python scripts/check-offline.py [dist-site]
Requires Python with Playwright and its Chromium browser installed separately.
"""
import re
import sys
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Event, Thread

from playwright.sync_api import TimeoutError as PlaywrightTimeout
from playwright.sync_api import expect, sync_playwright


class OfflineServer(ThreadingHTTPServer):
    # A cold install can queue more than five connections while the picture waits.
    request_queue_size = 48


class StaticFiles(SimpleHTTPRequestHandler):
    first_voice = Event()

    def do_GET(self):
        # In warm_save, start saving before the opening picture has a currentSrc.
        # Release the real image on the first clip request, without a fixed delay.
        if self.path.startswith("/voices/"):
            self.first_voice.set()
        elif self.path.startswith("/scenes/chai/poster-mobile."):
            self.first_voice.wait(timeout=5)
        super().do_GET()

    def log_message(self, *_):
        pass


def check_auto_drawing(page):
    # This browser has no fast graphics, so it shows the finished drawing.
    # A fast first save can race the new service worker taking control.
    image = page.locator(".stage-still[data-painting=auto] img")
    expect(image).to_be_visible(timeout=9000)
    image.evaluate("img => img.decode()")
    assert image.evaluate("img => img.naturalWidth > 0 && img.currentSrc.includes('/scenes/auto/')")


def warm_save(page, home):
    page.goto(home)
    page.locator("#saveOfflineAction").click()
    expect(page.locator("#notice")).to_contain_text("All 35 clips are ready", timeout=20000)
    page.context.set_offline(True)
    page.get_by_role("tab", name="Auto Stand").click()
    expect(page.locator("#play .subtitle-native")).to_have_attribute("lang", "hi")
    page.locator("#play").click()
    expect(page.locator("#play")).to_contain_text("Stop voice")
    check_auto_drawing(page)


def save_chennai(page, home):
    page.goto(home + "?scene=pocket&city=chennai&hints=kn")
    page.locator("#saveCityOfflineBtn").click()
    expect(page.locator(".pocket-save-state")).to_contain_text("41/41", timeout=20000)


def saved_pair(page, home):
    save_chennai(page, home)
    for offline in (False, True):
        page.context.set_offline(offline)
        page.goto(home + "?scene=pocket")
        expect(page.locator("#pocketCitySelect")).to_have_attribute("data-value", "chennai")
        expect(page.locator("#pocketHintSelect")).to_have_attribute("data-value", "kn")
        expect(page.get_by_role("button", name="Kannada to Tamil")).to_be_visible()


def explicit_hints(page, home):
    save_chennai(page, home)
    page.context.set_offline(True)
    page.goto(home + "?scene=pocket&hints=en")
    expect(page.locator("#pocketCitySelect")).to_have_attribute("data-value", "chennai")
    expect(page.locator(".pocket-save-state")).to_contain_text("35/35")
    expect(page.locator("#pocketHintSelect")).to_have_attribute("data-value", "en")


def listen_first(page, home):
    save_chennai(page, home)
    page.context.set_offline(True)
    page.get_by_role("button", name="Listen first").click()
    question = page.locator(".listen-question")
    choices = question.locator(".listen-choices button")
    play = question.get_by_role("button", name="Play prompt")
    expect(play).to_be_visible()
    expect(choices).to_have_count(0)

    # Stop only after playback starts. Loading alone cannot exercise this path.
    play.click()
    started = re.compile("Listen to the full prompt|Choose the meaning")
    expect(question.locator(".recall-status")).to_have_text(started)
    question.get_by_role("button", name="Stop audio").click()
    expect(play).to_be_visible()
    expect(choices).to_have_count(0)

    play.click()
    expect(choices).to_have_count(2)
    expect(play).to_be_visible()
    page.reload()
    read = question.get_by_role("button", name="Read prompt")
    expect(read).to_be_visible()
    expect(choices).to_have_count(0)
    read.click()
    expect(question.locator(".listen-transcript")).to_be_visible()
    expect(choices).to_have_count(2)
    check_auto_drawing(page)


def run(browser, home):
    def restrict(route):
        if route.request.method == "GET" and route.request.url.startswith(home):
            route.continue_()
        else:
            route.abort()

    failed = []
    for case in (warm_save, saved_pair, explicit_hints, listen_first):
        context = browser.new_context(viewport={"width": 390, "height": 844}, reduced_motion="reduce")
        context.route("**/*", restrict)
        try:
            case(context.new_page(), home)
            print("PASS", case.__name__)
        except (AssertionError, PlaywrightTimeout) as error:
            print("FAIL", case.__name__, error)
            failed.append(case.__name__)
        finally:
            context.close()
    if failed:
        raise SystemExit("Failed checks: " + ", ".join(failed))


def main():
    site = Path(sys.argv[1] if len(sys.argv) > 1 else "dist-site").resolve()
    if not all((site / name).is_file() for name in ("index.html", "sw.js")):
        raise SystemExit("Build the Pages site first or pass its directory.")
    handler = partial(StaticFiles, directory=str(site))
    with OfflineServer(("127.0.0.1", 0), handler) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        try:
            with pw.chromium.launch(args=[
                "--mute-audio", "--disable-background-networking", "--no-proxy-server",
                "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1",
            ]) as browser:
                run(browser, f"http://127.0.0.1:{server.server_port}/")
        finally:
            server.shutdown()


if __name__ == "__main__":
    main()
