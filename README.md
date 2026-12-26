# GullyLingo

**[Play GullyLingo in your browser](https://xibbax.github.io/GullyLingo/)** · [Offline Pocket Survival Kit](https://xibbax.github.io/GullyLingo/?scene=pocket) · [Try Bengaluru Auto Fare](https://xibbax.github.io/GullyLingo/?scene=auto&speak=kn&hints=en) · [Open the Live Voice Lab](https://xibbax.github.io/GullyLingo/?scene=lab) · [Read the 44-Clip Beta Field Report](https://xibbax.github.io/GullyLingo/?scene=report)

I’m **[Ibrahim Sultan](https://ibrahimsultan.com/)**, an AI/ML systems engineer and full-stack WebGL developer. I built **GullyLingo** solo for the **Sarvam Year-End Hackathon 2026** (Beta Testers track) to solve a simple, everyday problem across India: surviving the 30 seconds *after* you say hello—asking for less sugar at a Mumbai chai tapri, politely insisting on the meter at a Bengaluru auto stand, or double-checking whether a fever tablet goes after food at a local chemist.

![Mohan at his Mumbai stall and a Hindi phrase card](public/share.png)

## Three living cinematic Indian street scenes × 10 languages

Play directly on your phone or laptop—no account, no login, no microphone required, with living painterly 2.5D cinema artwork (seamless **Mode A** video plates + **Mode B** GPU-accelerated PixiJS v8 / Canvas 2D depth layers) and **automatic offline fallback**:

1. **Mumbai Chai Stall (`chai`)** — Mohan pouring steaming cutting chai behind his weathered teal stall (`idle`, attentive `listening`/`speaking`, and warm approving `success` cinema loops). Order a ₹10 cutting chai, dial back the sugar, and ask for the total.
2. **Bengaluru Auto Stand (`auto`)** — Ravi inside his sunlit Indiranagar auto-rickshaw with a live synchronized digital fare meter LCD (`₹ 00.00` → `₹ 30.00` green meter ON, or `₹ 150?` alert on flat-rate traps). Politely insist on the meter and confirm the Indiranagar Metro drop.
3. **Neighborhood Medicals (`pharmacy`)** — Pharmacist Meera behind a sunlit glass apothecary counter with progressive visual confirmation: Paracetamol 500mg prompt, `DOSAGE VERIFIED · 1-0-1 After food` slip, and `MEERA MEDICALS · Paid · GST Bill ₹32` receipt card.

Every scene speaks all **10 Indian languages**: **Hindi, Marathi, Tamil, Kannada, Telugu, Malayalam, Bengali, Gujarati, Punjabi, and Odia**, backed by **360 verified Sarvam TTS WAV clips** (`3 scenes × 10 languages × 3 turns × 4 takes`), plus independent home-language hints.

## Architecture, live Cloudflare Worker proxy & all 11 Sarvam AI integrations

Every official Sarvam Year-End Hackathon product listed below (**11 / 11**) powers a real, tested route in both the local Node server (`server/sarvam.mjs`, `server/index.mjs`) and the **zero-dependency Cloudflare Workers live proxy** (`worker/index.mjs`, with encrypted Worker secrets, deterministic KV caching, per-IP rate limits, daily global credit-unit cap, and seamless automatic fallback to 360 verified offline WAVs so public demos never break):

- **Live Mic Mode across all 3 scenes (`/api/live-turn`):** Hold-to-speak runs **Saaras** + **Dictate** in parallel (highlighting live script diffs via **Text-LID**), scores intent & politeness via **Sarvam Prism** + **Sarvam 105B**, and speaks back live via **Voice Agents** + **Sarvam's latest TTS model** with measured per-stage latency telemetry.
- **Live Street Menu / Auto Fare-Card / Medicine Strip Scanner (`/api/scan-menu`):** Upload or snap any real street photo -> **Document AI** extracts items & prices -> **Mayura Translate & Transliterate** builds the ordering line & spoken guide -> hear it live via Sarvam TTS and complete an interactive in-modal ordering round.
- **Live Custom Phrase A/B Bench (`/api/say-custom`):** Type any custom Hinglish/Tanglish/Kanglish/native line (up to 120 chars) in Voice Lab to synthesize Textbook vs. Street live and inspect real decoded PCM waveforms and silence-padding ratios.
- **Personalize City Street Drill via Sarvam Cowork Managed Agent (`/api/cowork-plan`):** Pick any Indian city, language, and errand inside Voice Lab → Vendor Agent & Cowork to generate a 3-step custom street survival drill from our deployed **Sarvam Cowork Managed Agent** (`gullylingo-street-coach`).
- **“Just Moved Here” Offline Pocket Survival Kit & Installable PWA (`?scene=pocket`):** Pick Bengaluru, Mumbai, Chennai, Hyderabad, Kolkata, or Ahmedabad, save a compact ~1.1 MB offline audio pack (12 verified Sarvam street WAVs) to your phone via Service Worker + Cache Storage, and play phrases aloud or flash a high-contrast **"Show Big" counter card** with zero cellular signal.
- **Interactive Beta Field Report (`?scene=report`):** Explores our reproducible 44-clip, 10-language study (`npm run field-study` -> `src/field-study.json`) with downloadable JSON/Markdown findings.

```mermaid
flowchart LR
  User["Learner (Voice / Tap / Type / Menu Photo / City Goal)"] --> UI["GullyLingo Cinema Web App (3 Living Scenes + Voice Lab + Pocket PWA)"]
  UI -->|"/api/say & /api/say-custom"| TTS["1. Bulbul / Sarvam's latest TTS model (Textbook vs Street WAVs)"]
  UI -->|"/api/listen"| STT["2. Saaras (Raw Multilingual ASR)"]
  UI -->|"/api/dictate"| Dictate["6. Dictate (Custom Street Vocab ASR Rescue)"]
  STT --> Coach["3. Sarvam 105B (Pragmatic Street Coach)"]
  Dictate --> Coach
  UI -->|"/api/decide"| Prism["5. Sarvam Prism (Calibrated Intent + Politeness + Repair)"]
  UI -->|"/api/translate /transliterate /detect-language"| Mayura["4. Mayura / Sarvam Translate (Hints, Spoken Romanization, Text-LID)"]
  UI -->|"/api/culture /similarity"| TF["7. Token Factory (gemma4 Etiquette + embeddinggemma-2 Similarity)"]
  UI -->|"/api/scan-menu"| DocAI["8. Document AI (Street Menu & Fare-Card OCR -> Playable Round)"]
  UI -->|"/api/agent-turn"| Agent["9. Voice Agents / Samvaad (sarvam-105b-conversations + Samvaad Agent)"]
  UI -->|"/api/dub"| Studio["10. Content Studio (Voice-Preserved Cross-Language Dubbing)"]
  UI -->|"/api/cowork-plan"| Cowork["11. Cowork / Managed Agents (gullylingo-street-coach City Drill Planner)"]
```

| # | Sarvam Product | Real Endpoint / Model | What it powers in GullyLingo | Code |
|---:|---|---|---|---|
| 1 | **Bulbul** *(Sarvam's latest TTS model)* | `POST /text-to-speech` | Speaks vendor prompts in **Textbook** vs. **Street** prosody deliveries + learner examples across 3 scenes × 10 languages (360 verified WAVs) + live custom A/B bench | [server/sarvam.mjs](server/sarvam.mjs), [worker/index.mjs](worker/index.mjs) |
| 2 | **Saaras** | `POST /speech-to-text` (`saaras:v4`) | Live learner speech transcription + 30-example Transcript-vs-Intent diagnostic | [server/sarvam.mjs](server/sarvam.mjs), [server/check-examples.mjs](server/check-examples.mjs) |
| 3 | **Sarvam 105B** | `POST /v2/chat/completions` (`sarvam-105b`) | Pragmatic street coach judging meaning without penalizing accent or script | [server/sarvam.mjs](server/sarvam.mjs), [worker/index.mjs](worker/index.mjs) |
| 4 | **Mayura / Sarvam Translate** | `POST /translate`, `/transliterate`, `/text-lid` | Independent home-language hints (`mayura:v1`), spoken Romanization guides, and automated script-mismatch detection (`Text-LID`) | [server/sarvam.mjs](server/sarvam.mjs), [server/translate.mjs](server/translate.mjs) |
| 5 | **Sarvam Prism** | `POST /v2/systemone` (`sarvam-prism`) | Calibrated intent probabilities (`choice`), 5-level street politeness (`score`), comprehension check (`noul`), and disagreement repair cues | [server/sarvam.mjs](server/sarvam.mjs), [src/diagnostics.json](src/diagnostics.json) |
| 6 | **Dictate** | `POST /v2/dictate` (`dictate-v1`) | Clean street dictation with scene custom vocabularies—directly rescues Gujarati, Marathi, and Bengali script corruption | [server/sarvam.mjs](server/sarvam.mjs), [src/scenes.js](src/scenes.js) |
| 7 | **Token Factory** | `POST /v2/chat/completions` (`gemma4`), `/v2/embeddings` (`embeddinggemma-2`) | Grounded regional street etiquette notes (`gemma4`) + 768-dim cosine phrase similarity (`embeddinggemma-2`) | [server/sarvam.mjs](server/sarvam.mjs), [worker/index.mjs](worker/index.mjs) |
| 8 | **Document AI** | `POST /doc-ai/v1/job/parse` | Scans street menus, Bengaluru auto tariff cards, and pharmacy slips (plain blocks & HTML tables) into instant playable ordering rounds | [server/sarvam.mjs](server/sarvam.mjs), [src/components/MenuScannerModal.tsx](src/components/MenuScannerModal.tsx) |
| 9 | **Voice Agents (Samvaad)** | `POST /v2/chat/completions` (`sarvam-105b-conversations`) + Samvaad agent (`GullyLingo--d8ff1234-0d88`) | Live colloquial multi-turn vendor conversation loop with Mohan, Ravi, and Meera + verified Hindi chai order-correction voice agent | [server/sarvam.mjs](server/sarvam.mjs), [src/components/VoiceLabPanel.tsx](src/components/VoiceLabPanel.tsx) |
| 10 | **Content Studio** | `POST /dubbing/jobs` | Creates and tracks voice-cloned cross-language dubbing jobs (`hi-IN → ta-IN`) for street dialogue clips | [server/sarvam.mjs](server/sarvam.mjs), [worker/index.mjs](worker/index.mjs) |
| 11 | **Cowork (Managed Agents)** | `POST https://chat.sarvamclaw.sarvam.ai/v1/conversations` & `/v1/responses` (`gullylingo-street-coach`) | Deployed Managed Agent generating 3-step custom city street survival drills + Cowork Beta Field Study QA audit | [server/sarvam.mjs](server/sarvam.mjs), [worker/index.mjs](worker/index.mjs), [src/components/VoiceLabPanel.tsx](src/components/VoiceLabPanel.tsx) |

## Five real findings from our Beta Testers Voice Lab & Field Study

Everything below is reproducible, inspectable live inside the **Voice Lab** (`?scene=lab`) and **Field Report** (`?scene=report`) tabs, and documented in full in [BENCHMARK.md](BENCHMARK.md):

1. **Length-dependent silence padding (`4.0%` vs. up to `58.3%`):** Across 20 two-clause street sentences (~3–4 s) in all 10 languages, silence padding averaged just **4.0%**. In our 4-language 2×3 factorial sweep on short 3-word prompts, however, Hindi spiked to **38.6–58.3%** (`1,386 ms` silence in `2,378 ms`) and Malayalam hit **28.0–45.3%**, while Gujarati (`8.6–11.0%`) and Tamil (`8.7–10.5%`) stayed compact—explaining why 20 of 90 fast Street clips ran longer than Textbook clips.
2. **Sarvam's latest TTS model thrives on real Indian street code-switching:** All 10 Hinglish/Kanglish/Tanglish/Gujlish/Marathi-Eng/Manglish/Tenglish/Benglish/Punglish/Odia-Eng sentences passed 10/10 round-trip intent verification with **82.7%** average Prism `understood` probability (vs. **81.1%** pure native script; Malayalam Manglish jumped `+17.9` pts).
3. **Dual-pass Saaras + Dictate rescues live script drift:** On Gujarati Turn 1, Saaras output merged Devanagari (`"एक कटिंग चापो।"` -> Prism `understood` fell from `94.7% → 32.4%`) while Dictate restored `"એક કટિંગ ચા આપો."` (`Gujr`). In our 10-language code-switch study, Saaras also drifted Marathi-Eng to `hi-IN` (`जवल`, `Text-LID: null`) and Bengali-Eng to `en-IN` `"Sugar Comb"` (`62.9%`)—both rescued to native scripts by Dictate with street vocabulary.
4. **Mayura literal homonym & idiom flips:** Back-translating Marathi and Telugu auto-meter requests flipped `"meter"` into `"take/stop the metro"`, Tamil `"Anna"` became `"Beta"`, and Gujarati/Bengali/Punjabi `"cutting chai"` lost `"tea"`. Pairing Mayura with reviewed street glosses + Prism intent scoring prevents real-world confusion.
5. **Cross-API Odia language-code split (`od-IN` vs. `or-IN`):** `/text-to-speech`, `/translate`, and `/transliterate` accept `od-IN`, whereas `/v2/dictate` returns `HTTP 400` on `od-IN` and requires `or-IN`. Both `server/sarvam.mjs` and `worker/index.mjs` normalize this cleanly.

### Measured API latencies (local Windows development machine, Dec 25–26, 2026)

| Product / Route | Observed Round-Trip Latency |
|---|---|
| Sarvam's latest TTS model (`/text-to-speech`, uncached / disk cache hit) | `621–1,314 ms` / `6 ms` |
| Saaras (`/speech-to-text`, 30-example median / WebM Opus) | `126.5 ms` / `415 ms` |
| Sarvam 105B (`/v2/chat/completions`, 30-example median) | `250 ms` |
| Sarvam Prism (`/v2/systemone`, calibrated 3-question forward pass) | `53–575 ms` (0 output tokens) |
| Dictate (`/v2/dictate`, 1.8–2.3 s WAV with custom vocabulary) | `596–610 ms` |
| Mayura (`/transliterate` & `/text-lid`) | `882–1,005 ms` |
| Token Factory (`gemma4` etiquette / `embeddinggemma-2` 768-dim) | `400 ms` |
| Voice Agents (`sarvam-105b-conversations` vendor turn) | `103–177 ms` |
| Document AI (`/doc-ai/v1/job/parse`, submit + poll + results) | `2,517–2,593 ms` |
| Cowork / Managed Agents (`sarvamclaw /v1/responses`, 3-step Bengaluru Kannada drill) | `~4,000 ms` (cached: `1 ms`) |

## Run locally (BYOK / live server mode)

Install **Node.js 22.12+** with npm, then run from the repository root:

~~~sh
npm ci
npm run build
npm start
~~~

Open **[http://127.0.0.1:4173/](http://127.0.0.1:4173/)**. Without credentials, practice mode stays playable via phrase taps and all pre-verified diagnostic panels work offline. To enable live APIs for all 11 Sarvam products, add an ignored `.private/.env.local` file (or set `SARVAM_ENV_FILE` to its absolute path) and restart `npm start`:

| Server environment variable | Value / notes |
|---|---|
| `SARVAM_API_KEY` | Your own Sarvam API subscription key (never exposed to browser or Vite) |
| `SARVAM_TTS_MODEL` | Compatible Sarvam speech synthesis model supporting the 10 languages, WAV, pace, and pitch |
| `SARVAM_TTS_SPEAKER` | Speaker supported by your configured speech model |
| `SARVAM_STT_MODEL` | `saaras:v4` |
| `SARVAM_LLM_MODEL` | `sarvam-105b` |
| `SARVAM_PRISM_MODEL` | Optional override (defaults to `sarvam-prism`) |
| `SARVAM_DICTATE_MODEL` | Optional override (defaults to `dictate-v1`) |
| `SARVAM_OPEN_MODEL` | Optional Token Factory override (defaults to `gemma4`) |
| `SARVAM_AGENT_MODEL` | Optional Voice Agents override (defaults to `sarvam-105b-conversations`) |
| `SARVAM_COWORK_AGENT_ID` | Optional Cowork Managed Agent ID (defaults to deployed `gullylingo-street-coach`) |
| `PUBLIC_ORIGIN` | Optional HTTPS origin for canonical/OG URLs |

## Verification & static build

~~~sh
npm test            # Runs all local automated unit, server & Cloudflare Worker tests (0 paid calls)
npm run benchmark   # Prints PCM clip duration & -40 dBFS active span for local Hindi clips
npm run field-study # Re-runs the 44-clip 10-language empirical Beta Field Study
npm run build       # Builds the Node server frontend bundle (dist/)
npm run build:worker# Bundles the zero-dependency Cloudflare Worker proxy (dist-worker/worker.mjs)
npm run site        # Builds the zero-key GitHub Pages release (dist-site/) with all 360 verified WAVs
~~~

## Craft, accessibility & licenses

- **Cinema Editorial visual craft:** Warm Indian parchment (`#F6F1E7`), forest emerald (`#244634`), sage wash (`#E8EBDD`), and warm terracotta (`#9E3A1B`), paired with self-hosted **Newsreader** and **Atkinson Hyperlegible Next** fonts (zero third-party font CDNs).
- **Accessible by default:** Semantic landmarks, skip link, keyboard-navigable `tablist` scenes, native `<dialog closedby="any">` with press-and-release outside light-dismiss and scroll-chaining containment, `min-block-size: 44px` phone touch targets, WCAG 2.2.2 motion pause toggle, `prefers-reduced-motion` support, and automatic PixiJS v8 / Canvas 2D fallback.
- **Licenses:** Newsreader ([SIL OFL](licenses/Newsreader-OFL.txt)), Atkinson Hyperlegible Next ([SIL OFL](licenses/AtkinsonHyperlegibleNext-OFL.txt)), PixiJS ([MIT](licenses/PixiJS-MIT.txt)), React ([MIT](licenses/React-MIT.txt)), and GSAP ([Standard License](licenses/GSAP-LICENSE.txt)).

Built solo with AI coding assistance by **[Ibrahim Sultan](https://ibrahimsultan.com/)** · [GitHub](https://github.com/xIBBAx) · [LinkedIn](https://www.linkedin.com/in/-ibrahim-sultan/) · [X](https://x.com/Ibrahimsultan__)
