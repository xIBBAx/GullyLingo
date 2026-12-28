"""Open every screen of a Pages build at seven sizes.
Every control needs a name, nothing may scroll sideways, sound controls are
words, never icons, every word and logo must stand out from the pixels behind
it, and no line may lie on another. Run python scripts/check-screens.py [dist-site].
"""
import sys
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread

from playwright.sync_api import sync_playwright

from seen import stacked, unseen

SCREENS = {
    "chai": "?scene=chai&speak=hi", "auto": "?scene=auto&speak=kn", "pharmacy": "?scene=pharmacy&speak=ta",
    "bill": "?scene=bill", "agent": "?scene=agent&tea=both", "fare": "?scene=fare&speak=mr", "turn": "?scene=turn&speak=mr",
    "offers": "?scene=turn&check=offers&speak=mr", "deal": "?scene=turn&check=deal&speak=mr", "lab": "?scene=lab",
    "transcripts": "?scene=lab&panel=diagnostics&speak=gu", "dubbing": "?scene=lab&panel=dubbing", "pause": "?scene=pause",
    "report": "?scene=report", "chemist": "?scene=report&study=chemist", "pocket": "?scene=pocket&city=pune", "listen": "?scene=pocket&city=pune&practice=listen",
    "recall": "?scene=pocket&city=mumbai&practice=recall", "scanner": "?scene=scanner",
    "worksheet": "mohan/", "film": "watch/listen/", "films": "watch/", "first-look": "first-look/",
}
PROBE = """() => {
  const seen = e => { const b = e.getBoundingClientRect(); return b.width > 0 && b.height > 0 && getComputedStyle(e).visibility !== 'hidden' }
  const name = e => (e.getAttribute('aria-label') || (e.labels && e.labels[0]?.textContent) || e.textContent || e.title || (e.querySelector('img') || {}).alt || '').trim()
  const controls = [...document.querySelectorAll('button, a[href], select, input:not([type=hidden]):not([hidden]), textarea, summary')].filter(seen)
  return {
    nameless: controls.filter(e => !name(e) && !e.getAttribute('aria-labelledby') && !e.closest('label')).map(e => e.outerHTML.slice(0, 110)),
    squeezed: controls.filter(e => e.matches('button') && name(e).length > 3 && e.getBoundingClientRect().width < 24).map(name),
    // Every mark inside a control is drawn by our own pen. Nothing borrowed.
    icons: [...document.querySelectorAll('button svg, a svg')].filter(e => seen(e) && !e.closest('.fare-meter, .audio-wave-wrap, .editorial-waveform') && !e.matches('.mark, .pen[data-mark]')).length,
    overflow: document.documentElement.scrollWidth - innerWidth
  }
}"""


class Server(ThreadingHTTPServer):
    request_queue_size = 48

    def handle_error(self, *client):
        if not isinstance(sys.exception(), ConnectionError):
            super().handle_error(*client)


class Files(SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass


def main():
    site = Path(sys.argv[1] if len(sys.argv) > 1 else "dist-site").resolve()
    failures = []
    with Server(("127.0.0.1", 0), partial(Files, directory=str(site))) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        home = f"http://127.0.0.1:{server.server_port}/"
        with pw.chromium.launch(args=["--mute-audio", "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"]) as browser:
            for width, height in ((320, 640), (390, 844), (768, 1024), (1024, 768), (1200, 800), (1440, 900), (2560, 1440)):
                context = browser.new_context(viewport={"width": width, "height": height}, reduced_motion="reduce", service_workers="block")
                context.route("**/*.mp4", lambda route: route.abort())
                page, reader = context.new_page(), context.new_page()
                page.bring_to_front()
                errors = []
                page.on("pageerror", lambda e: errors.append(str(e)))
                count = len(failures)
                for label, address in SCREENS.items():
                    page.goto(home + address)
                    # The home page is only complete once the street below it has arrived.
                    if label == "chai":
                        page.locator(".walk").wait_for(timeout=15000)
                    page.wait_for_timeout(350)
                    result = page.evaluate(PROBE)
                    for kind in ("nameless", "squeezed"):
                        if result[kind]:
                            failures.append(f"{width} {label}: {kind} {result[kind][:3]}")
                    if result["icons"]:
                        failures.append(f"{width} {label}: {result['icons']} icon(s) inside a control")
                    if result["overflow"] > 0:
                        failures.append(f"{width} {label}: scrolls sideways by {result['overflow']}px")
                    for thing in unseen(page, reader):
                        failures.append(f"{width} {label}: cannot be seen, {thing}")
                    for pair in stacked(page):
                        failures.append(f"{width} {label}: words on words, {pair}")
                    if errors:
                        failures.append(f"{width} {label}: {errors.pop()}")
                        errors.clear()
                context.close()
                print("PASS" if len(failures) == count else "FAIL", f"{width}x{height}", f"{len(SCREENS)} screens")
        server.shutdown()
    if failures:
        raise SystemExit("\n".join(failures))


if __name__ == "__main__":
    main()
