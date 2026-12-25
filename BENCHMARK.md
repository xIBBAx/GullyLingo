# What changes when a street vendor speaks faster?

**Ibrahim Sultan · GullyLingo · 25 December 2026 · Mumbai**

On Mohan’s Hindi sugar prompt (`"चीनी कितनी डालूँ?"`), the higher-pace Street preset produced a **121 ms longer WAV file** than Textbook. Across all **90 matched pairs** (`3 street scenes × 10 Indian languages × 3 prompts`), **20 of 90 pairs (22.2%)** ran longer under the faster Street setting. To find out why, I ran a controlled pitch-fixed experiment (`pitch = 0`), audited all 10 languages across **Saaras**, **Dictate**, **Text-LID**, **Mayura Transliterate**, **Sarvam Prism**, and **Token Factory**, and built a live PCM waveform visualizer directly into GullyLingo’s **Voice Lab**.

## 1. Controlled pitch-fixed experiment (`pitch = 0`, Hindi)

In the initial 30-pair release, pace (`0.88 → 1.04`) and pitch (`0 → 0.065`) changed together. Holding `pitch = 0` constant on `"चीनी कितनी डालूँ?"` (`hi-IN`, mono 16-bit PCM 22,050 Hz) isolated the mechanism:

| Pace | Pitch | Total WAV (ms) | Active Speech Span (−40 dBFS) | Silence Outside Span | Padding Share | API Latency |
|---:|---:|---:|---:|---:|---:|---:|
| **0.85×** | 0 | 2,231 | 1,092 | 1,139 | 51% | 1,314 ms |
| **1.00×** | 0 | 2,160 | 932 | 1,228 | 57% | 942 ms |
| **1.15×** | 0 | 1,860 | 912 | 948 | 51% | 952 ms |

**Key takeaway for the TTS team:** With pitch fixed, pace shortens both total duration (`2,231 → 2,160 → 1,860 ms`) and active spoken span (`1,092 → 932 → 912 ms`) monotonically. However, **948–1,228 ms (51–57% of the WAV file)** sits below −40 dBFS outside the active speech window. Returning speech start/end sample boundaries—or offering an endpoint-padding trim flag—would eliminate dead-air lag in turn-based voice apps and games.

## 2. 90-pair multi-scene summary (3 scenes × 10 languages)

Every pair holds text, speaker, language, and 22,050 Hz 16-bit PCM format fixed (`Textbook: pace 0.88, pitch 0` vs. `Street: pace 1.04, pitch 0.065`):

| Street Scene | Matched Pairs | Street > Textbook Count | Largest Positive Delta (Street − Textbook) |
|---|---:|---:|---|
| **Mumbai Chai Stall (`chai`)** | 30 | **9 / 30** (30.0%) | **+390 ms** (Malayalam Turn 1: 1,974 vs. 2,364 ms) |
| **Bengaluru Auto Stand (`auto`)** | 30 | **8 / 30** (26.7%) | **+562 ms** (Punjabi Turn 1: 2,340 vs. 2,902 ms) |
| **Neighborhood Medicals (`pharmacy`)** | 30 | **3 / 30** (10.0%) | **+449 ms** (Gujarati Turn 1: 1,530 vs. 1,979 ms) |
| **Total across all scenes** | **90** | **20 / 90 (22.2%)** | **+562 ms** |

### Original Mumbai Chai Stall six-clip detail (Hindi)

| Spoken prompt | Textbook | Street | Street − Textbook | Textbook span | Street span |
|---|---:|---:|---:|---:|---:|
| बताइए, क्या लेंगे? | 1,701 | 1,691 | −10 | 1,483 | 1,543 |
| चीनी कितनी डालूँ? | 1,704 | 1,825 | +121 | 1,493 | 852 |
| ये लीजिए, आपकी चाय। | 2,067 | 1,920 | −147 | 1,884 | 1,794 |

### All 10 languages — Mumbai Chai Stall (Textbook / Street ms)

| Language | Order | Sugar | Price |
|---|---:|---:|---:|
| Hindi | 1701 / 1691 | 1704 / 1825 | 2067 / 1920 |
| Marathi | 2701 / 2210 | 2064 / 2133 | 1982 / 1812 |
| Tamil | 2338 / 2210 | 1895 / 1460 | 2255 / 2210 |
| Kannada | 1884 / 1834 | 1791 / 2151 | 2067 / 1671 |
| Telugu | 2064 / 2364 | 2522 / 2056 | 1713 / 1594 |
| Malayalam | 1974 / 2364 | 1617 / 1363 | 1978 / 2287 |
| Bengali | 1791 / 1595 | 1703 / 1375 | 2069 / 1825 |
| Gujarati | 1611 / 1441 | 1622 / 1376 | 1974 / 2210 |
| Punjabi | 1974 / 1924 | 2701 / 2748 | 1701 / 1979 |
| Odia | 1701 / 1671 | 2420 / 2056 | 2525 / 1979 |

## 3. Rescuing the Gujarati script mismatch: Saaras vs. Dictate + Text-LID + Sarvam Prism

On the Turn 1 learner example across all 10 languages, I ran every WAV through **Saaras (`saaras:v4`, `language_code: unknown`)**, **Sarvam Dictate (`dictate-v1` with scene vocabulary)**, **Text-LID (`/text-lid`)**, **Mayura Transliterate (`/transliterate`, `spoken_form: true`)**, **Sarvam Prism (`/v2/systemone`)**, and **Token Factory `embeddinggemma-2` (`/v2/embeddings`)**:

| Language | Saaras Raw + Text-LID | Dictate Vocab + Text-LID | Prism Intent & Politeness | Embedding Sim |
|---|---|---|---|---:|
| Hindi (`hi`) | एक कटिंग चाय प्लीज़। (`Deva`) | एक कटिंग चाय प्लीज़। (`Deva` ✓) | 96% · polite (4.0/5) | 0.9172 |
| Marathi (`mr`) | एक कटिंग चहा द्या. (`Deva`) | एक कटिंग चाय द्या. (`Deva` ✓) | 96% · neutral (3.5/5) | 0.8146 |
| Tamil (`ta`) | ஒரு சின்ன டீ கொடுங்க. (`Taml`) | ஒரு சின்ன டீ கொடுங்க. (`Taml` ✓) | 97% · polite (3.6/5) | 0.7072 |
| Kannada (`kn`) | ಒಂದು ಸಣ್ಣ ಟೀ ಕೊಡಿ. (`Knda`) | ಒಂದು ಸಣ್ಣ ಟೀ ಕೊಡಿ. (`Knda` ✓) | 97% · neutral (3.2/5) | 0.7259 |
| Telugu (`te`) | ఒక చిన్న టీ ఇవ్వండి. (`Telu`) | ఒక చిన్న టీ ఇవ్వండి. (`Telu` ✓) | 97% · neutral (3.5/5) | 0.7335 |
| Malayalam (`ml`) | ഒരു ചെറിയ ചായ തരൂ. (`Mlym`) | ഒരു ചെറിയ ചായ തരൂ. (`Mlym` ✓) | 97% · neutral (3.4/5) | 0.6845 |
| Bengali (`bn`) | একটা ছোট চা দেন। (`Beng`) | একটা ছোট চা দেন। (`Beng` ✓) | 96% · neutral (3.4/5) | 0.6675 |
| **Gujarati (`gu`)** | **एक कटिंग चापो। (`null` mismatch!)** | **એક કટિંગ ચા આપો. (`Gujr` ✓ rescued!)** | **96% · polite (3.6/5)** | **0.7929** |
| Punjabi (`pa`) | ਇੱਕ ਛੋਟੀ ਚਾਹ ਦਿਓ ਜੀ। (`Guru`) | ਇੱਕ ਛੋਟੀ ਚਾਹ ਦਿਓ ਜੀ। (`Guru` ✓) | 97% · polite (4.1/5) | 0.7100 |
| Odia (`od` / `or`) | ଗୋଟେ ଛୋଟ ଚା' ଦିଅନ୍ତୁ। (`Orya`) | ଗୋଟେ ଛୋଟ ଚା' ଦିଅନ୍ତୁ। (`Orya` ✓) | 97% · polite (3.5/5) | 0.6331 |

**Two concrete engineering discoveries:**
1. **Calibrated uncertainty catches silent ASR corruption:** On the garbled Gujarati Saaras transcript `"एक कटिंग चापो।"`, Sarvam 105B accepted the intent, and Prism still predicted `cutting_chai` (`97.0%`), **but Prism’s `understood` (`noul`) probability dropped from `94.7%` (clean Gujarati) to `32.4%`**, while `Text-LID` returned `script_code: null`. Passing the exact same WAV to **Dictate (`dictate-v1`)** with `vocabulary: [{"word": "cutting chai", "sounds_like": ["કટિંગ ચા", "कटिंग चापो"]}]` restored `"એક કટિંગ ચા આપો."` (`Gujr`) cleanly in 596 ms.
2. **Cross-API Odia language-code inconsistency:** `/text-to-speech`, `/translate`, and `/transliterate` accept `od-IN` for Odia, whereas `/v2/dictate` rejects `od-IN` (`HTTP 400`) and requires ISO 639-1 `or-IN` (and `auto` instead of Saaras’s `unknown`). Standardizing language-code aliases across v1 and v2 APIs would prevent silent regional breakages.

## 4. Document AI, Voice Agents, and Content Studio measurements

- **Document AI (`/doc-ai/v1/job/parse`):** Parsed three street cards (`mumbai-tapri`, `bengaluru-auto`, `local-pharmacy`) in `2,517–2,593 ms` end-to-end (submit + poll + results), extracting 5 priced items per card—and automatically structuring the pharmacy receipt into an HTML `<table>` block.
- **Voice Agents (`sarvam-105b-conversations`):** Multi-turn colloquial vendor replies averaged `103–177 ms` across Mumbai Hindi, Bengaluru Kannada, and Pharmacy Hindi.
- **Content Studio (`/dubbing/jobs`):** Verified end-to-end voice-cloned dubbing job creation, upload, start, and status check (`hi-IN → ta-IN`, `voice_cloning: true`).

## 5. v2.5 Empirical Beta Field Study: 10-Language Code-Switching & 2×3 Prosody Sweep (44 live clips)

Real Indian street conversations rarely stay in formal native script—people mix English nouns (*"cutting chai"*, *"meter"*, *"paracetamol"*, *"after food"*) directly into regional grammar. To test how Sarvam's speech & NLP stack handles this in the wild, I ran a reproducible 44-clip evaluation (`npm run field-study`, saved in [src/field-study.json](src/field-study.json) and rendered interactively inside GullyLingo's **Field Report** tab):

1. **10-Language Native Script vs. Street Code-Switched Round-Trip (`20 clips`):** Every matched pair runs `Sarvam's latest TTS model -> Saaras raw ASR & Dictate (with street vocab) -> Text-LID -> Sarvam Prism (understood + intent) -> Mayura English back-translation`.
2. **4-Language 2×3 Prosody Factorial Sweep (`24 clips`):** Tests `pace ∈ {0.85, 1.00, 1.15}` × `pitch ∈ {0, +0.065}` across two Indo-Aryan (`hi`, `gu`) and two Dravidian (`ta`, `ml`) languages on short 3-word sugar questions.

### Five concrete engineering findings for Sarvam

1. **Length-dependent silence padding explains the Day 1 anomaly:** Across all 20 two-clause street sentences (~3.0–4.0 s), silence padding averaged just **4.0%** (`74–174 ms`) in both native and code-mixed speech. On short 3-word prompts, however, **Hindi** spiked to **38.6% (`pitch=0`) / 41.8% (`pitch=+0.065`)** (peak **58.3%**, `1,386 ms` silence in a `2,378 ms` clip) and **Malayalam** hit **28.0% / 30.8%** (peak **45.3%**, `1,005 ms`), while **Gujarati (`8.6–11.0%`)** and **Tamil (`8.7–10.5%`)** stayed compact. Stop-token tail padding is strongly length- and script-dependent.
2. **Sarvam's latest TTS model excels on real Indian code-switching:** All 10 Hinglish/Kanglish/Tanglish/Gujlish/Marathi-Eng/Manglish/Tenglish/Benglish/Punglish/Odia-Eng lines passed 10/10 round-trip intent verification, averaging **82.7%** Prism `understood` probability vs. **81.1%** on pure native script (Malayalam Manglish jumped `+17.9` pts from `60.2% → 78.1%`).
3. **Code-mixed Marathi & Bengali drift in Saaras — rescued by Dictate:**
   - **Marathi-Eng:** Saaras routed `"Dada, meterne chala please, metro station javal stop kara."` as `hi-IN` (`जवल`, `Text-LID: null`), whereas Dictate restored Marathi `जवळ` (`Deva ✓`).
   - **Bengali-Eng:** Saaras fell back to `en-IN` Latin script and hallucinated `"Sugar Comb"` (`understood: 62.9%`), whereas Dictate restored Bengali script (`Beng ✓`, `understood: 68.2%`) while revealing mild comma over-insertion on Latin-script TTS input.
4. **Mayura homonym & idiom flips on street fare / pharmacy lines:**
   - Marathi `मीटरने चला` (*go by meter*) back-translated as `"take the metro and stop it near the metro station"`.
   - Telugu `మీటర్ వేయండి` (*turn on the meter*) flipped to `"stop the metro and come to the metro station"`.
   - Tamil `அண்ணா` (*elder brother*) became `"Beta"` (*child*), and the safety confirmation `"after food, right?"` flipped into a declarative statement.
   - Gujarati, Bengali, and Punjabi `"cutting chai"` dropped `"tea"` into `"give me a cutting"`.
5. **Reproducible Odia cross-API schema split (`HTTP 400`):** Passing `od-IN` (required by `/text-to-speech`, `/translate`, `/transliterate`) directly to `/v2/dictate` returns `HTTP 400: language_code 'od-IN' is not supported. Use ... or-IN`.

### 10-Language Native vs. Code-Switched Round-Trip Summary

| Language | Code-Mix | Pad % (Nat / Mix) | Native Understood (Saaras / Dictate) | Code-Mix Understood (Saaras / Dictate) | Script Drift / Notable Observation |
|---|---|---:|---:|---:|---|
| Hindi (`hi`) | Hinglish | 4.5% / 4.0% | 97% / 97% | 96% / 96% | Exact `Deva` on both |
| Kannada (`kn`) | Kanglish | 2.1% / 4.3% | 68% / 62% | 69% / 69% | Exact `Knda` on both |
| Tamil (`ta`) | Tanglish | 2.9% / 3.3% | 88% / 75% | 92% / 83% | Exact `Taml`; Mayura turned `அண்ணா` → `"Beta"` |
| Gujarati (`gu`) | Gujlish | 4.6% / 4.0% | 92% / 93% | 94% / 95% | Exact `Gujr`; Mayura dropped `"tea"` |
| **Marathi (`mr`)** | **Marathi-Eng** | **4.5% / 2.9%** | **79% / 79%** | **81% / 81%** | **Saaras drifted to `hi-IN` (`null`); Dictate restored `जवळ` (`Deva`)** |
| Malayalam (`ml`) | Manglish | 3.9% / 4.2% | 60% / 60% | 78% / 78% | Manglish beat formal native by `+18` pts |
| Telugu (`te`) | Tenglish | 5.0% / 5.0% | 89% / 89% | 92% / 92% | Exact `Telu`; Mayura flipped meter → `"stop the metro"` |
| **Bengali (`bn`)** | **Benglish** | **5.1% / 3.7%** | **82% / 82%** | **63% / 68%** | **Saaras fell to `en-IN` `"Sugar Comb"`; Dictate restored `Beng`** |
| Punjabi (`pa`) | Punglish | 5.4% / 5.4% | 76% / 85% | 83% / 79% | Exact `Guru`; Dictate boosted native `+9` pts |
| Odia (`od` / `or`) | Odia-Eng | 2.2% / 3.4% | 80% / 90% | 80% / 83% | Exact `Orya` after `od-IN → or-IN` Dictate fix (`+10` pts native) |

## Reproduce

1. Configure `.private/.env.local` (see [README.md](README.md#run-locally-byok--live-server-mode)).
2. Run `npm test` (zero paid calls) and `npm run benchmark` (inspects local PCM spans offline).
3. To re-run the empirical field study or regenerate diagnostics/voices: `npm run field-study`, `npm run diagnostics`, `npm run scan-cards`, and `node server/export-voices.mjs --scene=chai hi --pace-only`.
4. Open the **Voice Lab** (`?scene=lab`) or **Field Report** (`?scene=report`) tab in GullyLingo to test custom street phrases live, inspect decoded PCM waveforms, and download the NDA-safe JSON/Markdown study.
