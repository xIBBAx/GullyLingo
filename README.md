# GullyLingo

**[Play GullyLingo in your browser](https://xibbax.github.io/GullyLingo/)** · [Try Bengaluru Auto Fare](https://xibbax.github.io/GullyLingo/?scene=auto&speak=kn&hints=en) · [Try Tamil with Marathi hints](https://xibbax.github.io/GullyLingo/?scene=chai&speak=ta&hints=mr) · [Open the Beta Voice Lab](https://xibbax.github.io/GullyLingo/?scene=lab)

I’m [Ibrahim Sultan](https://ibrahimsultan.com/), an AI/ML systems engineer and WebGL developer in Mumbai. I built GullyLingo solo for the **Sarvam Year-End Hackathon 2026** (Beta Testers track) to solve a simple, everyday problem across India: surviving the 30 seconds *after* you say hello—asking for less sugar at a chai tapri, politely insisting on the meter at a Bengaluru auto stand, or double-checking whether a fever tablet goes after food at a local chemist.

![Mohan at his Mumbai stall and a Hindi phrase card](public/share.png)

## Three playable Indian street scenes × 10 languages

Play directly on your phone or laptop—no account, no login, no microphone required, and **zero paid API calls** on the public site:

1. **Mumbai Chai Stall (`chai`)** — Original procedural Three.js 3D Mumbai lane (`src/street.js`) with Mohan behind his kettle. Order a ₹10 cutting chai (or see Mohan pause if you accidentally order two coffees), dial back the sugar, and ask for the total.
2. **Bengaluru Auto Stand (`auto`)** — Animated Indiranagar 100 Feet Road scene (`src/scenes-art.js`) with a live ticking digital fare meter (`₹150 FLAT?` → `₹30.00 ON`). Politely decline the flat quote, hold firm on the ₹20 traffic bump, and confirm the Indiranagar Metro drop.
3. **Neighborhood Medicals (`pharmacy`)** — Animated Meera Medicals chemist counter with progressive visual feedback: Paracetamol 500mg blister strip, `✓ 2× AFTER FOOD` dosage stamp, and a printed ₹32 receipt.

Every scene speaks all **10 Indian languages**: **Hindi, Marathi, Tamil, Kannada, Telugu, Malayalam, Bengali, Gujarati, Punjabi, and Odia**, backed by **360 verified Sarvam TTS WAV clips** (`3 scenes × 10 languages × 3 turns × 4 takes`), plus independent home-language hints.

## Architecture & all 10 Sarvam AI integrations

Every Sarvam product listed below powers a real, tested route in `server/sarvam.mjs` and `server/index.mjs`, with verified outputs surfaced on the public zero-key site and live execution available on the local server:

```mermaid
flowchart LR
  User["Learner (Voice / Tap / Type / Menu Photo)"] --> UI["GullyLingo Web App (3 Scenes + Menu Scanner + Agent + Voice Lab)"]
  UI -->|"/api/say"| TTS["1. Bulbul / Sarvam's latest TTS model (Textbook vs Street WAVs)"]
  UI -->|"/api/listen"| STT["2. Saaras (Raw Multilingual ASR)"]
  UI -->|"/api/dictate"| Dictate["6. Dictate (Custom Street Vocab ASR Rescue)"]
  STT --> Coach["3. Sarvam 105B (Pragmatic Street Coach)"]
  Dictate --> Coach
  UI -->|"/api/decide"| Prism["5. Sarvam Prism (Calibrated Intent + Politeness + Repair)"]
  UI -->|"/api/translate /transliterate /detect-language"| Mayura["4. Mayura / Sarvam Translate (Hints, Spoken Romanization, Text-LID)"]
  UI -->|"/api/culture /similarity"| TF["7. Token Factory (gemma4 Etiquette + embeddinggemma-2 Similarity)"]
  UI -->|"/api/scan-menu"| DocAI["8. Document AI (Street Menu & Fare-Card OCR -> Playable Round)"]
  UI -->|"/api/agent-turn"| Agent["9. Voice Agents (sarvam-105b-conversations Multi-Turn Vendor)"]
  UI -->|"/api/dub"| Studio["10. Content Studio (Voice-Preserved Cross-Language Dubbing)"]
```

| # | Sarvam Product | Real Endpoint / Model | What it powers in GullyLingo | Code |
|---:|---|---|---|---|
| 1 | **Bulbul** *(Sarvam's latest TTS model)* | `POST /text-to-speech` | Speaks vendor prompts in **Textbook** vs. **Street** prosody deliveries + learner examples across 3 scenes × 10 languages (360 verified WAVs) | [server/sarvam.mjs](server/sarvam.mjs), [server/export-voices.mjs](server/export-voices.mjs) |
| 2 | **Saaras** | `POST /speech-to-text` (`saaras:v4`) | Live learner speech transcription + 30-example Transcript-vs-Intent diagnostic | [server/sarvam.mjs](server/sarvam.mjs), [server/check-examples.mjs](server/check-examples.mjs) |
| 3 | **Sarvam 105B** | `POST /v2/chat/completions` (`sarvam-105b`) | Pragmatic street coach judging meaning without penalizing accent or script | [server/sarvam.mjs](server/sarvam.mjs) |
| 4 | **Mayura / Sarvam Translate** | `POST /translate`, `/transliterate`, `/text-lid` | Independent home-language hints (`mayura:v1`), spoken Romanization guides, and automated script-mismatch detection (`Text-LID`) | [server/sarvam.mjs](server/sarvam.mjs), [server/translate.mjs](server/translate.mjs) |
| 5 | **Sarvam Prism** | `POST /v2/systemone` (`sarvam-prism`) | Calibrated intent probabilities (`choice`), 5-level street politeness (`score`), comprehension check (`noul`), and disagreement repair cues | [server/sarvam.mjs](server/sarvam.mjs), [src/diagnostics.json](src/diagnostics.json) |
| 6 | **Dictate** | `POST /v2/dictate` (`dictate-v1`) | Clean street dictation with scene custom vocabularies—directly rescues Gujarati script corruption (`Gujr`) | [server/sarvam.mjs](server/sarvam.mjs), [src/scenes.js](src/scenes.js) |
| 7 | **Token Factory** | `POST /v2/chat/completions` (`gemma4`), `/v2/embeddings` (`embeddinggemma-2`) | Grounded regional street etiquette notes (`gemma4`) + 768-dim cosine phrase similarity (`embeddinggemma-2`) | [server/sarvam.mjs](server/sarvam.mjs) |
| 8 | **Document AI** | `POST /doc-ai/v1/job/parse` | Scans street menus, Bengaluru auto tariff cards, and pharmacy slips (plain blocks & HTML tables) into instant playable ordering rounds | [server/sarvam.mjs](server/sarvam.mjs), [src/scanned-cards.json](src/scanned-cards.json) |
| 9 | **Voice Agents** | `POST /v2/chat/completions` (`sarvam-105b-conversations`) | Live colloquial multi-turn vendor conversation loop with Mohan, Ravi, and Meera | [server/sarvam.mjs](server/sarvam.mjs), [src/main.js](src/main.js) |
| 10 | **Content Studio** | `POST /dubbing/jobs` | Creates and tracks voice-cloned cross-language dubbing jobs (`hi-IN → ta-IN`) for street dialogue clips | [server/sarvam.mjs](server/sarvam.mjs) |

## Four real findings from our Beta Testers Voice Lab

Everything below is reproducible and inspectable live inside the **Voice Lab** tab and documented in full in [BENCHMARK.md](BENCHMARK.md):

1. **20 of 90 matched TTS pairs (22.2%) ran longer under the higher-pace Street setting** across all 3 scenes (9/30 Chai, 8/30 Auto, 3/30 Pharmacy — up to **+562 ms** in Punjabi Auto Turn 1).
2. **Controlled pitch-fixed follow-up (`pitch = 0`) isolated the cause:** holding pitch constant on `"चीनी कितनी डालूँ?"` (`0.85× / 1.00× / 1.15×`) shortened duration monotonically (`2,231 → 2,160 → 1,860 ms`), revealing **948–1,228 ms of silence outside the −40 dBFS speech span** (up to **57%** of total file length). The Voice Lab renders decoded PCM waveforms so you can visually see the active span vs. trailing silence padding on every clip.
3. **Sarvam Dictate + Text-LID + Prism rescued a real Gujarati ASR bug:** Saaras transcribed `"એક કટિંગ ચા આપો."` as merged Devanagari `"एक कटिंग चापो।"` (where `Text-LID` returned `null` and Sarvam Prism’s `understood` probability dropped from `94.7%` to `32.4%`, even though 105B passed intent). Running the exact same WAV through **Sarvam Dictate (`dictate-v1`)** with scene street vocabulary restored exact Gujarati script (`"એક કટિંગ ચા આપો."`, `Text-LID: Gujr`).
4. **Cross-API Odia code mismatch (`od-IN` vs. `or-IN`):** Sarvam TTS, Translate, and Transliterate expect `od-IN` for Odia, whereas `/v2/dictate` expects standard ISO 639-1 `or-IN` (and `auto` instead of Saaras’s `unknown`). GullyLingo normalizes this cleanly on the server.

### Measured API latencies (local Windows development machine, Dec 25, 2026)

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

## Run locally (BYOK / live server mode)

Install **Node.js 22.12+** with npm, then run from the repository root:

~~~sh
npm ci
npm run build
npm start
~~~

Open **[http://127.0.0.1:4173/](http://127.0.0.1:4173/)**. Without credentials, practice mode stays playable via phrase taps and all pre-verified diagnostic panels work offline. To enable live APIs for all 10 Sarvam products, add an ignored `.private/.env.local` file (or set `SARVAM_ENV_FILE` to its absolute path) and restart `npm start`:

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
| `PUBLIC_ORIGIN` | Optional HTTPS origin for canonical/OG URLs |

## Verification & static build

~~~sh
npm test            # Runs all local automated unit & API contract tests (0 paid calls)
npm run benchmark   # Prints PCM clip duration & -40 dBFS active span for local Hindi clips
npm run build       # Builds the Node server frontend bundle (dist/)
npm run site        # Builds the zero-key GitHub Pages release (dist-site/) with all 360 verified WAVs
~~~

## Craft, accessibility & licenses

- **Editorial visual craft:** Warm Indian parchment (`#FBF4E4`), terracotta (`#AF3B18`), monsoon slate (`#123D36`), and marigold ochre (`#C97A16`), paired with self-hosted **Newsreader** and **Atkinson Hyperlegible Next** fonts (zero third-party font CDNs).
- **Accessible by default:** Semantic landmarks, skip link, keyboard-navigable `tablist` scenes, native `<dialog closedby="any">` with Safari light-dismiss fallback, `min-block-size: 44px` phone touch targets, reduced-motion support, and WebGL-free fallback.
- **Licenses:** Newsreader ([SIL OFL](licenses/Newsreader-OFL.txt)), Atkinson Hyperlegible Next ([SIL OFL](licenses/AtkinsonHyperlegibleNext-OFL.txt)), Figtree ([SIL OFL](licenses/Figtree-OFL.txt)), and Three.js ([MIT](licenses/Three-LICENSE.txt)).

Built with AI coding assistance by **[Ibrahim Sultan](https://ibrahimsultan.com/)** · [GitHub](https://github.com/xIBBAx) · [LinkedIn](https://www.linkedin.com/in/-ibrahim-sultan/) · [X](https://x.com/Ibrahimsultan__)
