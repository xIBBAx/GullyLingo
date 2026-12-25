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

## Reproduce

1. Configure `.private/.env.local` (see [README.md](README.md#run-locally-byok--live-server-mode)).
2. Run `npm test` (zero paid calls) and `npm run benchmark` (inspects local PCM spans offline).
3. To re-collect diagnostics or regenerate scene voices on an empty cache: `npm run diagnostics`, `npm run scan-cards`, and `node server/export-voices.mjs --scene=chai hi --pace-only`.
4. Open the **Voice Lab** tab in GullyLingo (`?scene=lab`) to play any of the 90 Textbook vs. Street pairs with live decoded PCM waveforms and export your own listener comparison report.
