# Generate 3 realistic Indian street board samples and parse them via real Sarvam Document AI (/doc-ai/v1/job/parse).
# Outputs NDA-safe parsed items & bounding boxes into src/scanned-cards.json for zero-key GitHub Pages playability.
import json, re, time
from pathlib import Path
from PIL import Image, ImageDraw
import requests

env_ptr = Path(".private/env-path.txt")
env_file = Path(env_ptr.read_text(encoding="utf-8").strip()) if env_ptr.exists() else Path(".private/.env.local")
env = {}
for line in env_file.read_text(encoding="utf-8").splitlines():
    if "=" in line and not line.strip().startswith("#"):
        k, v = line.split("=", 1)
        env[k.strip()] = v.strip().strip('"').strip("'")

KEY = env["SARVAM_API_KEY"]
H_AUTH = {"api-subscription-key": KEY}
BASE = "https://api.sarvam.ai"

CARDS = [
    {
        "id": "mumbai-tapri",
        "sceneId": "chai",
        "lang": "hi",
        "city": "Mumbai",
        "label": "Mumbai Tapri Menu Board",
        "bg": (251, 244, 228),
        "border": (175, 59, 24),
        "ink": (18, 61, 54),
        "lines": [
            "MOHAN CHAI TAPRI - DADAR MUMBAI",
            "Cutting Chai          Rs 10",
            "Adrak Masala Chai     Rs 15",
            "Bun Maska             Rs 25",
            "Kanda Poha            Rs 30",
            "Filter Coffee         Rs 20",
        ],
    },
    {
        "id": "bengaluru-auto",
        "sceneId": "auto",
        "lang": "kn",
        "city": "Bengaluru",
        "label": "Bengaluru Auto Fare Tariff Card",
        "bg": (255, 248, 220),
        "border": (20, 98, 86),
        "ink": (22, 42, 38),
        "lines": [
            "BENGALURU AUTO RICKSHAW TARIFF",
            "Minimum Fare 2 km     Rs 30",
            "Every Extra km        Rs 15",
            "Waiting 15 mins       Rs 10",
            "Luggage Per Bag       Rs 5",
            "Night Meter Base      Rs 45",
        ],
    },
    {
        "id": "local-pharmacy",
        "sceneId": "pharmacy",
        "lang": "hi",
        "city": "Local Chemist",
        "label": "Meera Medicals Quick Rate Slip",
        "bg": (244, 250, 246),
        "border": (45, 106, 79),
        "ink": (18, 61, 54),
        "lines": [
            "MEERA MEDICALS - RECEIPT",
            "Paracetamol 500mg     Rs 32",
            "ORS Rehydration Pack  Rs 22",
            "Thermometer Digital   Rs 140",
            "Cough Lozenges Strip  Rs 35",
            "Antiseptic Bandage    Rs 20",
        ],
    },
]

out_dir = Path(".private/sample-cards")
out_dir.mkdir(parents=True, exist_ok=True)
cache_path = Path(".private/doc-ai-cards-cache.json")
cache = json.loads(cache_path.read_text(encoding="utf-8")) if cache_path.exists() else {}

def parse_items(blocks):
    items = []
    title = ""
    raw_lines = []
    for b in blocks:
        txt = str(b.get("text", "")).strip()
        if not txt:
            continue
        if "<tr" in txt.lower():
            for row_html in re.findall(r"<tr[^>]*>([\s\S]*?)</tr>", txt, re.I):
                cells = [re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", c)).strip() for c in re.findall(r"<t[dh][^>]*>([\s\S]*?)</t[dh]>", row_html, re.I)]
                cells = [c for c in cells if c]
                if cells:
                    raw_lines.append((" ".join(cells), b.get("bbox_norm")))
        else:
            clean = re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", txt)).strip()
            if clean:
                raw_lines.append((clean, b.get("bbox_norm")))
    for txt, bbox in raw_lines:
        m = re.match(r"^(.*?)\s*(?:₹|Rs\.?|INR)\s*(\d+(?:\.\d{1,2})?)", txt, re.I)
        if m:
            name = m.group(1).rstrip("-–—:. ").strip()
            if name:
                items.append({"name": name, "price": int(float(m.group(2))), "raw": txt, "bbox": bbox})
        elif not title:
            title = txt
    return title, items

output = []
for card in CARDS:
    png_path = out_dir / f"{card['id']}.png"
    img = Image.new("RGB", (680, 440), card["bg"])
    draw = ImageDraw.Draw(img)
    draw.rectangle([20, 20, 660, 420], outline=card["border"], width=5)
    y = 54
    for idx, ln in enumerate(card["lines"]):
        draw.text((54, y), ln, fill=card["border"] if idx == 0 else card["ink"])
        y += 56 if idx == 0 else 50
    img.save(png_path)

    if card["id"] in cache:
        res = cache[card["id"]]
    else:
        t0 = time.perf_counter()
        with open(png_path, "rb") as f:
            r = requests.post(
                f"{BASE}/doc-ai/v1/job/parse",
                headers=H_AUTH,
                timeout=30,
                files={"file": (png_path.name, f, "image/png")},
                data={"language": "en-IN", "output_format": "md"},
            )
        r.raise_for_status()
        jid = r.json()["job_id"]
        for _ in range(15):
            time.sleep(1.5)
            st = requests.get(f"{BASE}/doc-ai/v1/job/{jid}/status", headers=H_AUTH, timeout=20).json()
            if str(st.get("status", "")).lower() in ("completed", "succeeded", "failed", "error"):
                break
        final = requests.get(f"{BASE}/doc-ai/v1/job/{jid}/results", headers=H_AUTH, timeout=20).json()
        ms = round((time.perf_counter() - t0) * 1000)
        blocks = final.get("documents", [{}])[0].get("pages", [{}])[0].get("blocks", [])
        title, items = parse_items(blocks)
        res = {
            "id": card["id"],
            "sceneId": card["sceneId"],
            "lang": card["lang"],
            "city": card["city"],
            "label": card["label"],
            "title": title or card["lines"][0],
            "items": items,
            "blockCount": len(blocks),
            "latencyMs": ms,
            "pipeline": "Sarvam Document AI (/doc-ai/v1/job/parse)",
        }
        cache[card["id"]] = res
        cache_path.write_text(json.dumps(cache, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
        print(f"Document AI parsed {card['id']}: {len(items)} items in {ms} ms")
    output.append(res)

Path("src/scanned-cards.json").write_text(json.dumps(output, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
print(f"Wrote src/scanned-cards.json ({len(output)} cards)")
