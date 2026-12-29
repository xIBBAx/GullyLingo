"""Play "Did Mohan get the bill right?" against a Pages build.
Needs Python Playwright and Chromium. Run python scripts/check-bill.py [dist-site].
"""
import sys
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread

from playwright.sync_api import expect, sync_playwright

ORDERS = [("both", "No, it’s wrong", "₹10", "₹20"), ("one", "Yes, it’s right", "₹10", "₹10"),
          ("split", "Yes, it’s right", "₹20", "₹20")]


class Server(ThreadingHTTPServer):
    request_queue_size = 48

    def handle_error(self, *client):
        # The browser drops a video request whenever the scene changes.
        if not isinstance(sys.exception(), ConnectionError):
            super().handle_error(*client)


class Files(SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass


def place(page):
    # Where they are on the page, wherever the page has been scrolled to.
    return page.evaluate("""() => ['.bill-counter', '.order-caption'].map(s => { const b = document.querySelector(s).getBoundingClientRect()
      return { x: b.x + scrollX, y: b.y + scrollY, width: b.width, height: b.height } })""")


def still(page, before, label):
    # The bill and the caption must not move while an answer appears.
    for old, new in zip(before, place(page)):
        moved = max(abs(old[k] - new[k]) for k in ("x", "y", "width", "height"))
        if moved > 1:
            raise AssertionError(f"{label}: layout moved {moved:.1f}px")


def answer(page, order, listen):
    tea, choice, quoted, due = order
    slip = page.locator(".bill-slip td")
    expect(slip).to_have_text(["₹10", "?", "?"])
    before = place(page)
    if listen:
        page.get_by_role("button", name="Hear the order").last.click()
    else:
        page.get_by_role("button", name="Read it instead").click()
        expect(page.locator("#billScript li").first).to_be_visible()
    decide = page.get_by_role("button", name=choice)
    decide.wait_for(timeout=40000)
    expect(slip).to_have_text(["₹10", quoted, "?"])
    expect(page.locator("#billTitle")).to_be_focused()
    still(page, before, tea + " question")
    # The question and both answers are in view without looking for them.
    for part in (page.locator("#billTitle"), decide):
        expect(part).to_be_in_viewport(ratio=.99)
    decide.click()
    expect(slip).to_have_text(["₹10", quoted, due])
    expect(page.locator("#billTitle")).to_be_focused()
    expect(page.locator(".tea-cup[data-gone]")).to_have_count(1 if tea == "one" else 0)
    still(page, before, tea + " answer")


def run(browser, home, size, listen, block_audio=False, speak="hi", name="Hindi", question="do chai ke bees", **options):
    unexpected = []

    def restrict(route):
        request = route.request
        if request.method != "GET" or (not request.url.startswith(home) and "/api/status" not in request.url):
            unexpected.append(request.method + " " + request.url)
        if not request.url.startswith(home) or (block_audio and request.url.endswith(".wav")):
            route.abort()
        else:
            route.continue_()

    context = browser.new_context(viewport={"width": size[0], "height": size[1]}, service_workers="block", **options)
    context.route("**/*", restrict)
    try:
        page = context.new_page()
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto(home + "?scene=chai&speak=" + speak)
        page.locator("#billChallenge").click()
        expect(page.locator("#billTitle [data-on]")).to_have_text("Did Mohan get the bill right?")
        expect(page.locator(".order-source")).to_have_text("Order 1 of 3 in " + name)
        if page.evaluate("document.documentElement.scrollWidth > innerWidth"):
            raise AssertionError("Sideways scroll")
        if block_audio:
            # A failed voice falls back to the written order.
            page.get_by_role("button", name="Hear the order").last.click()
            expect(page.get_by_role("alert")).to_be_visible()
            expect(page.locator("#billScript li").first).to_be_visible()
            page.get_by_role("button", name=ORDERS[0][1]).click()
            expect(page.locator(".bill-slip td")).to_have_text(["₹10", "₹10", "₹20"])
        else:
            for i, order in enumerate(ORDERS):
                answer(page, order, listen and i == 0)
                if i == 0:
                    ask = page.get_by_role("button", name="Ask him to check")
                    ask.click()
                    expect(page.locator(".bill-lines > [data-on]")).to_contain_text(question)
                    expect(page.locator(".bill-lines > [data-on]")).to_contain_text("Two teas come to twenty rupees, right?")
                page.get_by_role("button", name="Next order" if i < 2 else "See all three").click()
            expect(page.locator(".bill-words li")).to_have_count(3)
            page.reload()
            expect(page.locator("#billTitle [data-on]")).to_have_text("Last order. Is this bill right?")
            # Changing the language keeps the learner at the same order.
            page.locator(".lang-trigger:visible").click()
            page.locator('.tea-signs [data-lang="bn"]').click()
            expect(page.locator(".order-source")).to_have_text("Order 3 of 3 in Bengali")
            expect(page.locator(".bill-lines > [data-on]")).to_contain_text("Hyan, duto cutting cha")
            if "speak=bn" not in page.url or "tea=split" not in page.url:
                raise AssertionError("The link lost its place: " + page.url)
        if errors or unexpected:
            raise AssertionError(f"{errors} {unexpected}")
    finally:
        context.close()


def main():
    site = Path(sys.argv[1] if len(sys.argv) > 1 else "dist-site").resolve()
    if not (site / "index.html").is_file():
        raise SystemExit("Build the Pages site first or pass its directory.")
    with Server(("127.0.0.1", 0), partial(Files, directory=str(site))) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        home = f"http://127.0.0.1:{server.server_port}/"
        with pw.chromium.launch(args=["--mute-audio", "--no-proxy-server",
                                      "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"]) as browser:
            for label, args in {
                "390px touch, first order by ear": dict(size=(390, 844), listen=True, has_touch=True),
                "1707x735 by ear": dict(size=(1707, 735), listen=True),
                "390px in Tamil, first order by ear": dict(size=(390, 844), listen=True, speak="ta", name="Tamil", question="rendu tea irubadhu"),
                "1707x735 in Malayalam": dict(size=(1707, 735), listen=False, speak="ml", name="Malayalam", question="randu chaayaykku"),
                "320px, reading only, reduced motion": dict(size=(320, 640), listen=False, reduced_motion="reduce"),
                "768px reading only": dict(size=(768, 1024), listen=False),
                "recordings unavailable": dict(size=(390, 844), listen=True, block_audio=True),
            }.items():
                run(browser, home, **args)
                print("PASS", label)
        server.shutdown()


if __name__ == "__main__":
    main()
