"""Run against a Pages build with Python Playwright and Chromium installed.
From the project root, run python scripts/check-first-turn.py [dist-site].
"""
import sys
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread
from urllib.parse import quote

from playwright.sync_api import expect, sync_playwright


class LessonServer(ThreadingHTTPServer):
    request_queue_size = 48  # Allow parallel downloads on a fresh page.


class StaticFiles(SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass


def activate(control, keyboard):
    if keyboard:
        control.press("Enter")
    else:
        control.tap()


def preview(page, index, keyboard=False):
    selected = page.locator('#replyOptions [aria-selected="true"]')
    native = selected.locator(".col-native").inner_text()
    play = page.locator("#hearChoice")
    with page.expect_response(f"**/voices/hi-{index}-model-clear.wav") as response:
        if keyboard:
            page.keyboard.press("Tab")
            expect(play).to_be_focused()
            page.keyboard.press("Enter")
        else:
            play.tap()
    if not response.value.ok:
        raise AssertionError(f"Missing recording for line {index + 1}")
    expect(play).to_have_accessible_name("Stop example")
    expect(page.locator("#play .subtitle-quote")).to_have_text(native)
    # Let all three touch previews finish. On keyboard, return mid-preview.
    if not keyboard:
        expect(play).to_have_accessible_name("Play example")
    expect(page.locator(".lesson-progress")).to_have_text("Turn 1 of 3")
    expect(page.locator("#result")).to_have_count(0)


def try_lines(page):
    preview(page, 0)
    for index in (1, 2):
        page.locator("#chooseReply").tap()
        lines = page.locator("#replyOptions [role=option]")
        expect(lines.first).to_contain_text("Turn 1 · Now")
        lines.nth(index).tap()
        preview(page, index)


def keyboard_pick(page):
    # Enter on the selected line opens the list. Space selects without sending.
    selected = page.locator('#replyOptions [aria-selected="true"]')
    selected.press("Enter")
    expect(page.locator("#chooseReply")).to_have_attribute("aria-expanded", "true")
    page.keyboard.press("ArrowDown")
    page.keyboard.press("Space")
    expect(selected).to_be_focused()
    expect(selected).to_contain_text("Turn 2")
    preview(page, 1, keyboard=True)


def return_and_answer(page, keyboard):
    reply = page.locator("#reply")
    expect(reply).to_have_text("Back to turn 1")
    if keyboard:
        page.keyboard.press("Tab")
        expect(reply).to_be_focused()
    activate(reply, keyboard)
    expect(page.locator("#result")).to_have_count(0)
    expect(page.locator(".lesson-progress")).to_have_text("Turn 1 of 3")
    expect(page.locator("#play .subtitle-native")).to_be_visible()
    expect(reply).to_have_text("Use this reply")
    phrase = page.locator('#replyOptions [aria-selected="true"] .col-phrase')
    expect(phrase).to_have_text("Ek cutting chai, please.")

    activate(reply, keyboard)
    expect(page.locator("#outcome")).to_have_text("Ek cutting chai, please.")
    expect(page.locator("#result summary")).to_have_text("Checked against saved phrases")
    next_turn = page.locator("#next")
    expect(next_turn).to_have_text("Continue to turn 2")
    activate(next_turn, keyboard)
    expect(page.locator(".lesson-progress")).to_have_text("Turn 2 of 3")
    expect(page.locator("#title")).to_be_focused()
    expect(phrase).to_have_text("Cheeni thodi kam rakhiye.")


def run(browser, home, keyboard):
    blocked = []
    online = not keyboard

    def restrict(route):
        request = route.request
        if request.method != "GET" or not request.url.startswith(home):
            blocked.append(request.method)
            route.abort()
        elif request.url == home + "api/status":
            route.fulfill(json={"ready": online, "mode": "local" if online else "offline"})
        else:
            route.continue_()

    size = {"width": 320, "height": 640} if keyboard else {"width": 390, "height": 844}
    # Disable the worker so the route guard sees every request, including previews.
    context = browser.new_context(viewport=size, has_touch=not keyboard,
                                  reduced_motion="reduce", service_workers="block")
    context.route("**/*", restrict)
    try:
        page = context.new_page()
        page.goto(home + "?api=" + quote(home, safe=""))
        expect(page.locator(".live-status:visible")).to_have_text("Live" if online else "Offline")
        if keyboard:
            keyboard_pick(page)
        else:
            try_lines(page)
        return_and_answer(page, keyboard)
    finally:
        context.close()
        if blocked:
            raise AssertionError(f"Unexpected external or non-GET request(s): {blocked}")


def main():
    site = Path(sys.argv[1] if len(sys.argv) > 1 else "dist-site").resolve()
    if not all((site / name).is_file() for name in ("index.html", "sw.js")):
        raise SystemExit("Build the Pages site first or pass its directory.")
    handler = partial(StaticFiles, directory=str(site))
    with LessonServer(("127.0.0.1", 0), handler) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        try:
            with pw.chromium.launch(args=[
                "--mute-audio", "--disable-background-networking", "--no-proxy-server",
                "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1",
            ]) as browser:
                for keyboard in (False, True):
                    run(browser, f"http://127.0.0.1:{server.server_port}/", keyboard)
                    print("PASS", "320px keyboard" if keyboard else "390px touch, mock live status")
        finally:
            server.shutdown()


if __name__ == "__main__":
    main()
