"""Hold the shared frame to its promises on a Pages build.
Every lesson starts on the same line, stands its object on the same shelf and
keeps both in place while a turn is answered. Run python scripts/check-layout.py [dist-site].
"""
import sys
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread

from playwright.sync_api import expect, sync_playwright

from seen import stacked

LANGUAGES = ["hi", "mr", "ta", "kn", "te", "ml", "bn", "gu", "pa", "od"]
SCENES = ["chai", "auto", "pharmacy"]
MEASURE = """() => {
  const box = s => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return [b.left, b.top + scrollY, b.right, b.bottom + scrollY].map(Math.round) }
  const cut = [...document.querySelectorAll('.lesson-console *, .order-sheet *, .caption-track *, .order-caption *')].filter(e => {
    if (!e.childElementCount && e.textContent.trim() && getComputedStyle(e).visibility !== 'hidden' && !e.closest('.visually-hidden')) {
      const r = document.createRange(); r.selectNodeContents(e); const t = r.getBoundingClientRect(); return t.left < -1 || t.right > innerWidth + 1
    } return false }).map(e => e.textContent.trim().slice(0, 40))
  return { head: box('.lesson-instruction'), shelf: box('.shelf'), scene: box('.cinema-stage'), action: box('#reply'), overflow: document.documentElement.scrollWidth - innerWidth, cut }
}"""


class Server(ThreadingHTTPServer):
    request_queue_size = 48

    def handle_error(self, *client):
        # The browser drops a video request whenever the scene changes.
        if not isinstance(sys.exception(), ConnectionError):
            super().handle_error(*client)


class Files(SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass


def open_lesson(page, home, scene, lang):
    page.goto(f"{home}?scene={scene}&speak={lang}")
    expect(page.locator("#reply")).to_be_visible()
    page.evaluate("document.fonts.ready")


def check(page, home, size, zoom, languages, failures):
    split = size[0] >= 1024 and zoom == 1
    lines = {}
    for lang in languages:
        for scene in SCENES:
            open_lesson(page, home, scene, lang)
            if zoom != 1:
                page.add_style_tag(content=f"html {{ font-size: {zoom * 100}% !important }}")
            where = f"{size[0]}x{size[1]} {zoom:g}x {scene}/{lang}"
            before = page.evaluate(MEASURE)
            if before["overflow"] > 0 or before["cut"]:
                failures.append(f"{where}: overflow {before['overflow']} {before['cut'][:2]}")
            failures += [f"{where}: words on words, {pair}" for pair in stacked(page)]
            if split:
                lines.setdefault("head", set()).add((before["head"][0], before["head"][1]))
                if before["shelf"][3] <= size[1]:
                    lines.setdefault("shelf", set()).add(before["shelf"][3])
                lines.setdefault("scene", set()).add(tuple(before["scene"][:2]))
            page.locator("#reply").click()
            expect(page.locator("#next")).to_be_visible()
            after = page.evaluate(MEASURE)
            if split:
                for part, axis in (("head", 1), ("scene", 1), ("scene", 0)):
                    if abs(before[part][axis] - after[part][axis]) > 1:
                        failures.append(f"{where}: {part} moved {after[part][axis] - before[part][axis]}px on answering")
                if before["shelf"][3] <= size[1] and abs(before["shelf"][3] - after["shelf"][3]) > 1:
                    failures.append(f"{where}: shelf moved {after['shelf'][3] - before['shelf'][3]}px on answering")
            if after["overflow"] > 0 or after["cut"]:
                failures.append(f"{where} answered: overflow {after['overflow']} {after['cut'][:2]}")
            failures += [f"{where} answered: words on words, {pair}" for pair in stacked(page)]
            page.locator("#next").click()
            for _ in range(2):
                page.locator("#reply").click()
                page.locator("#next").click()
            expect(page.locator("#finish")).to_be_visible()
            done = page.evaluate(MEASURE)
            # A phrase squeezed into a sliver still "fits". Hold it to a readable width.
            narrow = page.evaluate("() => Math.min(...[...document.querySelectorAll('.finish-phrase-row > span:nth-child(2)')].map(e => e.getBoundingClientRect().width / parseFloat(getComputedStyle(e).fontSize)))")
            if done["overflow"] > 0 or done["cut"] or narrow < 8:
                failures.append(f"{where} finished: overflow {done['overflow']}, narrowest phrase {narrow:.1f}em {done['cut'][:2]}")
            failures += [f"{where} finished: words on words, {pair}" for pair in stacked(page)]
            if split and (abs(done["head"][1] - before["head"][1]) > 1 or done["scene"] != before["scene"]):
                failures.append(f"{where} finished: head or street moved")
    for part, places in lines.items():
        if len(places) > 1:
            failures.append(f"{size[0]}x{size[1]}: {part} sits in {len(places)} places across lessons {sorted(places)}")


def main():
    site = Path(sys.argv[1] if len(sys.argv) > 1 else "dist-site").resolve()
    failures = []
    with Server(("127.0.0.1", 0), partial(Files, directory=str(site))) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        home = f"http://127.0.0.1:{server.server_port}/"
        with pw.chromium.launch(args=["--mute-audio", "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"]) as browser:
            for size, zoom, languages in (((1440, 900), 1, LANGUAGES), ((1707, 735), 1, LANGUAGES), ((1024, 768), 1, LANGUAGES), ((1200, 800), 1, ["hi", "ta", "ml"]),
                                          ((3840, 2160), 1, ["hi", "ta"]), ((390, 844), 1, LANGUAGES), ((320, 640), 1, LANGUAGES),
                                          ((390, 844), 2, ["ta", "ml"]), ((1440, 900), 2, ["ta", "ml"])):
                context = browser.new_context(viewport={"width": size[0], "height": size[1]}, reduced_motion="reduce", service_workers="block")
                context.route("**/*.mp4", lambda route: route.abort())
                count = len(failures)
                check(context.new_page(), home, size, zoom, languages, failures)
                context.close()
                print("PASS" if len(failures) == count else "FAIL", f"{size[0]}x{size[1]}", f"{zoom:g}x text", f"{len(languages)} languages")
        server.shutdown()
    if failures:
        raise SystemExit("\n".join(failures))


if __name__ == "__main__":
    main()
