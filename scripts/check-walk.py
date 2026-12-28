"""Walk the whole street against a Pages build and use every stop.
Needs Python Playwright and Chromium. Run python scripts/check-walk.py [dist-site].

Chromium has no fast graphics here, so this also proves the street works without
the lens, on still pictures. The lens itself is checked on a real graphics card.
"""
import sys
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread

from playwright.sync_api import expect, sync_playwright

from seen import stacked, unseen

STOPS = ["signs", "order", "sight", "silence", "meera", "say", "heard", "station", "credits"]
DOORS = {"Text to Speech": "#sayInput", "Saaras": "#diagnosticsTitle", "Dictate": "#diagnosticsTitle", "Translate": "#sayInput",
         "Sarvam 105B": "#reply", "Prism": "#reply", "Document AI": "#menuScannerDialog", "Voice Agents": "#billTitle",
         "Content Studio": "#dubTitle", "Cowork": "#coworkCoachHeading", "Token Factory": "#sayInput"}


class Server(ThreadingHTTPServer):
    request_queue_size = 48

    def handle_error(self, *client):
        if not isinstance(sys.exception(), ConnectionError):
            super().handle_error(*client)


class Files(SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass


def walk(page, home, query=""):
    page.goto(home + "?scene=chai" + query)
    page.locator(".walk").wait_for(timeout=15000)


def at(page, stop):
    # A sheet of paper is read below the navigation, not under it.
    page.evaluate("""stop => { const s = document.querySelector('.stop-' + stop), b = s.querySelector('.stop-body')
      const y = s.getBoundingClientRect().top + scrollY + parseFloat(getComputedStyle(s).paddingTop)
      scrollTo({ top: y - (b.matches('[data-sheet]') ? 130 : b.offsetHeight > innerHeight ? 60 : 0), behavior: 'instant' }) }""", stop)
    page.wait_for_timeout(150)
    return page.locator(".stop-" + stop)


def clear(page, moment):
    page.wait_for_timeout(700)
    if pairs := stacked(page):
        raise AssertionError(f"{moment}: words on words, {pairs}")


def use(page):
    signs = at(page, "signs")
    expect(signs.locator(".sign-wall button")).to_have_count(10)
    signs.locator('[data-lang="bn"]').click()
    expect(signs.locator(".sign-order .steady > [data-on]").first).to_contain_text("Ekta chhoto cha din.")
    expect(signs.get_by_role("button", name="Order in Bengali")).to_be_visible()
    clear(page, "a sign is chosen")

    order = at(page, "order")
    # With no live service Mohan gives the answers he gave in our test, sum and all.
    for line in ("Do cutting chai dijiye.", "Ek mein cheeni mat daaliye.", "Kitne hue?"):
        order.locator(".order-lines button", has_text=line).click()
        expect(order.locator(".order-who")).to_have_text(line)
        expect(order.locator(".order-mohan .stop-actions").first).to_be_visible()
        page.wait_for_function("() => document.querySelector('.order-pay') || [...document.querySelectorAll('.order-lines button')].some(b => !b.disabled)", timeout=15000)
    expect(order.locator(".stall-cup[data-here]")).to_have_count(2)
    expect(order.locator(".stall-cup[data-here] .stall-cube:not([data-gone])")).to_have_count(2)
    # He asks for ₹30. The page may not say that this is wrong before you decide.
    expect(order.locator(".counter-bill")).to_have_text("₹30")
    assert "20" not in order.locator(".order-mohan").inner_text().replace("₹20.", "")
    clear(page, "Mohan has added up two teas")
    order.get_by_role("button", name="Pay ₹30").click()
    expect(order.locator(".order-verdict")).to_contain_text("That was ₹10 too much. Two cuttings come to ₹20.")
    expect(order.locator(".stall-sum")).to_have_text("₹20")
    clear(page, "the learner paid too much")
    order.get_by_role("button", name="Order again").click()
    expect(order.locator(".stall-cup[data-here]")).to_have_count(0)

    sight = at(page, "sight")
    sight.get_by_role("button", name="Ask it to look").click()
    for line in ("On the right, a man stands at a tea stall", "Above the shop hangs a board", "On the left is a road"):
        expect(sight.locator(".sight > .steady > [data-on]")).to_contain_text(line, timeout=15000)
    expect(sight.locator(".sight > .steady > [data-on]")).to_contain_text("It wrote all of that by itself", timeout=15000)
    clear(page, "the painting is described")
    # Tap the painting and hear about that part of it. A phone shows only the stall.
    page.mouse.click(20, 230)
    wide = page.viewport_size["width"] > 820
    expect(sight.locator(".sight > .steady > [data-on]")).to_contain_text("On the left is a road" if wide else "a man stands at a tea stall")
    expect(sight.get_by_role("button", name="Look again")).to_be_visible(timeout=15000)

    silence = at(page, "silence")
    expect(silence.locator(".silence-price")).to_have_css("opacity", "0")
    silence.get_by_role("button", name="Hear Ravi").click()
    expect(silence.locator(".silence")).to_have_attribute("data-part", "quiet", timeout=9000)
    expect(silence.locator(".silence-price")).to_have_css("opacity", "1", timeout=9000)
    expect(silence.get_by_role("button", name="Hear him again")).to_be_visible(timeout=9000)
    clear(page, "Ravi has said the price")
    # The mark sits above the drawn voice and beside its own line, in any language.
    mark, drawn = silence.locator(".hasty").bounding_box(), silence.locator(".voice-line").first.bounding_box()
    words = page.evaluate("() => { const r = document.createRange(); r.selectNodeContents(document.querySelector('.hasty')); const b = r.getBoundingClientRect(); return [b.left, b.bottom, b.right] }")
    if words[1] > drawn["y"] + 6 or words[0] < 0 or words[2] > page.viewport_size["width"]:
        raise AssertionError(f"The hurried mark lies on the voice: {words} {drawn} {mark}")

    meera = at(page, "meera")
    words = meera.locator(".meera-line button")
    expect(words).to_have_count(5)
    words.nth(3).click()
    expect(meera.get_by_role("status").last).to_contain_text("is fine. Try another word.")
    words.nth(1).click()
    expect(meera.locator(".meera-line del")).to_have_text(["Meri", "beti"])
    expect(meera.locator(".meera-right .spoken-line")).to_have_text("Mere bete ko bukhaar hai.")
    expect(meera.locator(".meera-told")).to_contain_text("9 of our 10 languages")
    clear(page, "the son is a daughter")
    meera.get_by_role("button", name="Next line").click()
    meera.locator(".meera-line button").last.click()
    expect(meera.locator(".meera-told")).to_contain_text("3 of our 4 tries")
    clear(page, "the kid is throwing a party")
    meera.get_by_role("button", name="Next line").click()
    meera.get_by_role("button", name="Show me").click()
    expect(meera.locator(".meera-told")).to_contain_text("Tamil, Telugu and Kannada")
    clear(page, "the opposite illness")
    expect(meera.get_by_role("button", name="Say something to Meera")).to_be_visible()

    say = at(page, "say")
    expect(say.locator(".say-answer .spoken-line")).to_have_text("Khaansi ke liye kuchh hai?")
    say.get_by_role("button", name="Where does this bus go?").click()
    expect(say.locator(".say-answer .spoken-line")).to_have_text("Yeh bus kahaan jaati hai?")
    say.locator("#sayLanguage").click()
    page.get_by_role("option", name="Tamil").click()
    expect(say.locator(".say-answer .spoken-line")).to_have_text("Indha bus enga pogudhu?")
    # With no live service, a new sentence gets an honest answer, not a spinner.
    say.locator("#sayInput").fill("Is there a lift?")
    say.get_by_role("button", name="How do I say it?").click()
    expect(say.locator(".say-note")).to_contain_text("The live service is resting")
    clear(page, "Say anything has answered")

    heard = at(page, "heard")
    expect(heard.locator(".counter img[data-here]")).to_have_count(1)
    heard.get_by_role("button", name="Hear the order").click()
    expect(heard.locator(".counter img[data-here]")).to_have_count(21, timeout=9000)
    expect(heard.locator(".counter-bill")).to_have_text("₹210")
    expect(heard.locator(".heard-words")).to_contain_text("4 of our 6 takes")
    clear(page, "twenty-one teas")
    # Tap a glass and it goes back. The bill strikes it off.
    page.wait_for_timeout(1500)
    heard.locator(".counter img").nth(1).click(position={"x": 12, "y": 30}, force=True)
    expect(heard.locator(".counter-bill")).to_have_text("₹200")
    heard.get_by_role("button", name="Send one back").click()
    expect(heard.locator(".counter-bill")).to_have_text("₹190")
    expect(heard.locator(".counter img[data-here]")).to_have_count(19)
    expect(heard.locator(".tab li .pen")).to_have_count(2)
    clear(page, "two teas went back")
    heard.get_by_role("button", name="Hear the safer way").click()
    expect(heard.locator(".counter img[data-here]")).to_have_count(1, timeout=9000)

    station = at(page, "station")
    station.get_by_role("combobox", name="City").click()
    page.get_by_role("option", name="Chennai").click()
    expect(station.locator(".ticket-lines li")).to_have_count(6)
    expect(station.locator(".ticket-lines li").first).to_contain_text("Anna, meter podunga, please.")
    # A line you listen to is punched, and the hole goes through the paper.
    station.locator(".ticket-lines button").nth(1).click()
    expect(station.locator(".ticket-lines [data-said]")).to_have_count(1)
    assert station.locator(".ticket-paper").evaluate("e => parseFloat(e.style.getPropertyValue('--hole-1')) > 60")
    clear(page, "a ticket for Chennai")
    page.evaluate("scrollTo({ top: 1e7, behavior: 'instant' })")
    clear(page, "the end of the street")


def hand_over(page):
    """A reply leaves the learner's sheet as a slip of paper and is gone once it is taken."""
    page.evaluate("scrollTo({ top: 0, behavior: 'instant' })")
    page.evaluate("""() => { window.slips = []; new MutationObserver(changes => changes.forEach(({ addedNodes }) => addedNodes.forEach(node => {
      if (node.className === 'handed') slips.push(node.textContent) }))).observe(document.body, { childList: true }) }""")
    page.get_by_role("button", name="Use this reply").click()
    expect(page.locator("#outcome")).to_have_text("Ek cutting chai, please.")
    calm = page.evaluate("matchMedia('(prefers-reduced-motion: reduce)').matches")
    assert page.evaluate("slips") == ([] if calm else ["Ek cutting chai, please."])
    expect(page.locator(".handed")).to_have_count(0, timeout=4000)


def main():
    site = Path(sys.argv[1] if len(sys.argv) > 1 else "dist-site").resolve()
    if not (site / "index.html").is_file():
        raise SystemExit("Build the Pages site first or pass its directory.")
    with Server(("127.0.0.1", 0), partial(Files, directory=str(site))) as server, sync_playwright() as pw:
        Thread(target=server.serve_forever, daemon=True).start()
        home = f"http://127.0.0.1:{server.server_port}/"
        with pw.chromium.launch(args=["--mute-audio", "--autoplay-policy=no-user-gesture-required",
                                      "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"]) as browser:
            for label, options in {
                "1440x900": dict(viewport={"width": 1440, "height": 900}),
                "390x844 touch": dict(viewport={"width": 390, "height": 844}, has_touch=True, is_mobile=True),
                "320x640 reduced motion": dict(viewport={"width": 320, "height": 640}, reduced_motion="reduce"),
            }.items():
                context = browser.new_context(service_workers="block", **options)
                page = context.new_page()
                errors = []
                page.on("pageerror", lambda e: errors.append(str(e)))
                walk(page, home)
                assert [s.get_attribute("data-stop") for s in page.locator(".stop").all()] == STOPS
                reader = context.new_page()
                page.bring_to_front()
                for stop in STOPS:
                    at(page, stop)
                    page.wait_for_timeout(500)
                    if faint := unseen(page, reader):
                        raise AssertionError(f"{label}, {stop}: cannot be seen, {faint}")
                    if pairs := stacked(page):
                        raise AssertionError(f"{label}, {stop}: words on words, {pairs}")
                reader.close()
                use(page)
                hand_over(page)
                if page.evaluate("document.documentElement.scrollWidth > innerWidth"):
                    raise AssertionError(label + ": sideways scroll")
                # The browser may not paint anything of its own on a tap or a double click.
                assert page.evaluate("[...document.querySelectorAll('*')].every(e => ['rgba(0, 0, 0, 0)', 'transparent'].includes(getComputedStyle(e).webkitTapHighlightColor))")
                at(page, "sight")
                page.mouse.dblclick(page.viewport_size["width"] - 24, 250)
                assert page.evaluate("getSelection().toString().trim()") == ""
                # Without the lens every stop shows its own picture.
                assert page.locator(".stop-still").first.evaluate("e => getComputedStyle(e).opacity") == "1"
                if errors:
                    raise AssertionError(f"{label}: {errors}")
                context.close()
                print("PASS", label, "every stop used")

            context = browser.new_context(viewport={"width": 1440, "height": 900}, reduced_motion="reduce", service_workers="block")
            page = context.new_page()
            for name, lands in DOORS.items():
                walk(page, home)
                at(page, "credits")
                page.locator(".credit-roll").get_by_role("button", name=name).click()
                expect(page.locator(lands)).to_be_visible(timeout=9000)
                expect(page.locator(lands)).to_be_in_viewport(timeout=9000)
            print("PASS all eleven credits lead to the product they name")

            # A link to a stop opens at that stop.
            for stop in STOPS:
                page.goto(home + "?at=" + stop)
                page.locator(".walk").wait_for(timeout=15000)
                page.wait_for_timeout(400)
                spot = page.locator("#stop-" + stop).bounding_box()
                if not 60 < spot["y"] < 700:
                    raise AssertionError(f"?at={stop} left its title at {spot['y']:.0f}px")
            print("PASS a link opens each stop")

            # A whole walk with the keyboard alone. Focus must never land out of sight.
            walk(page, home)
            page.evaluate("""() => { let n = 0; const roving = new Set()
              for (const e of document.querySelectorAll('.walk :is(button, a[href], input, textarea, select, summary, [tabindex])')) {
                if (e.disabled || e.tabIndex < 0 || !e.checkVisibility({ visibilityProperty: true }) || e.closest('[inert]')) continue
                if (e.type === 'radio') { if (roving.has(e.name)) continue; roving.add(e.name); e.dataset.group = e.name }
                e.dataset.walkKey = String(n++) } }""")
            wanted = set(page.evaluate("[...document.querySelectorAll('[data-walk-key]')].map(e => e.dataset.walkKey + ' ' + (e.textContent || e.id).trim().slice(0, 40))"))
            reached, lost = set(), []
            for _ in range(200):
                page.keyboard.press("Tab")
                spot = page.evaluate("""() => { const e = document.activeElement; if (!e || e === document.body) return null
                  const r = e.getBoundingClientRect(); return { inside: Boolean(e.closest('.walk')), key: e.dataset.walkKey ?? '?', ok: r.width > 0 && r.bottom > 0 && r.top < innerHeight && getComputedStyle(e).visibility !== 'hidden', name: (e.textContent || e.id).trim().slice(0, 40) } }""")
                if spot is None:
                    break
                if spot["inside"]:
                    reached.add(spot["key"] + " " + spot["name"])
                if not spot["ok"]:
                    lost.append(spot["name"])
            missed = {w for w in wanted if w.split(" ")[0] not in {r.split(" ")[0] for r in reached}}
            if len(wanted) < 40 or missed or lost:
                raise AssertionError(f"Keyboard reached {len(reached)} of {len(wanted)} controls on the walk, missed {missed}, lost sight of {lost}")
            seen = len(reached)
            print("PASS keyboard reached", seen, "controls on the walk")
            context.close()
        server.shutdown()


if __name__ == "__main__":
    main()
