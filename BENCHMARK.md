# What changes when a street vendor speaks faster?

**Ibrahim Sultan · Gully Lingo · Mumbai**

The speech measurements date from 25 December 2026. Follow-up checks on 26 and 27 December cover the public exercises, the completed Tamil dub and what changes when one language pair is left out.

The Street preset uses a higher pace setting. For Mohan’s Hindi question “चीनी कितनी डालूँ?” it produced a file **121 ms longer** than Textbook. The active span was **641 ms shorter**. [Hear Textbook](https://xibbax.github.io/GullyLingo/voices/hi-1-line-clear.wav) and [hear Street](https://xibbax.github.io/GullyLingo/voices/hi-1-line-street.wav).

I found 20 longer Street files in 90 matched pairs across three scenes and ten languages. [Voice Lab](https://xibbax.github.io/GullyLingo/?scene=lab&speak=hi) shows the waveform. A separate [44-clip study](docs/LISTENING_STUDY.md) lets you hear how quiet time at either edge affects the next turn and compare two transcripts of the same clip.

## 1. Controlled pitch-fixed experiment (`pitch = 0`, Hindi)

The original chai comparison changed both pace and pitch. In this [separate experiment](src/diagnostics.json), I kept pitch at zero for three takes of “चीनी कितनी डालूँ?” in Hindi. The files use 22,050 Hz mono PCM16. The active span runs from the first to the last 10 ms window with root mean square amplitude at or above −40 dBFS. It includes pauses between words.

| Pace | Pitch | Total WAV (ms) | Active Speech Span (−40 dBFS) | Silence Outside Span | Padding Share | API Latency |
|---:|---:|---:|---:|---:|---:|---:|
| **0.85×** | 0 | 2,231 | 1,092 | 1,139 | 51% | 1,314 ms |
| **1.00×** | 0 | 2,160 | 932 | 1,228 | 57% | 942 ms |
| **1.15×** | 0 | 1,860 | 912 | 948 | 51% | 952 ms |

In these three takes, total duration and active span both decreased as pace rose. The time outside the span ranged from 948 to 1,228 ms, more than half of each file. A later set of takes at the same settings behaved differently. For a turn-based app, returning speech boundaries in samples would make it easier to protect soft sounds while shortening a long wait.

## 2. 90-pair multi-scene summary (3 scenes × 10 languages)

Each pair holds the text, speaker, language and audio format fixed. Textbook uses pace 0.88 and pitch 0. Street uses pace 1.04 and pitch +0.065. Durations below refer to the entire file unless a column explicitly says span.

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

### Mumbai chai stall in ten languages, Textbook / Street in ms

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

## 3. When the Gujarati script changed

I checked the first chai reply in each language. Saaras (`saaras:v4` with automatic language detection) and Dictate (`dictate-v1` with scene vocabulary) each transcribed the same example audio. Text-LID supplied script codes. A missing code means the service returned no script label.

The [diagnostic script](server/collect-diagnostics.mjs) also tested the original written replies. In this table the Prism values refer to those replies. They show confidence in the chosen intent and an estimated politeness score. Mayura produced a spoken Romanisation of the written line. The final column compares the lesson’s phonetic spelling with “one cutting chai tea please” using Token Factory embeddings. [Inspect the values](src/diagnostics.json).

| Language | Saaras and script | Dictate and script | Prism confidence and politeness on original text | Cosine similarity |
|---|---|---|---|---:|
| Hindi (`hi`) | एक कटिंग चाय प्लीज़। (`Deva`) | एक कटिंग चाय प्लीज़। (`Deva`) | 96% · polite (4.0/5) | 0.9172 |
| Marathi (`mr`) | एक कटिंग चहा द्या. (`Deva`) | एक कटिंग चाय द्या. (`Deva`) | 96% · neutral (3.5/5) | 0.8146 |
| Tamil (`ta`) | ஒரு சின்ன டீ கொடுங்க. (`Taml`) | ஒரு சின்ன டீ கொடுங்க. (`Taml`) | 97% · polite (3.6/5) | 0.7072 |
| Kannada (`kn`) | ಒಂದು ಸಣ್ಣ ಟೀ ಕೊಡಿ. (`Knda`) | ಒಂದು ಸಣ್ಣ ಟೀ ಕೊಡಿ. (`Knda`) | 97% · neutral (3.2/5) | 0.7259 |
| Telugu (`te`) | ఒక చిన్న టీ ఇవ్వండి. (`Telu`) | ఒక చిన్న టీ ఇవ్వండి. (`Telu`) | 97% · neutral (3.5/5) | 0.7335 |
| Malayalam (`ml`) | ഒരു ചെറിയ ചായ തരൂ. (`Mlym`) | ഒരു ചെറിയ ചായ തരൂ. (`Mlym`) | 97% · neutral (3.4/5) | 0.6845 |
| Bengali (`bn`) | একটা ছোট চা দেন। (`Beng`) | একটা ছোট চা দেন। (`Beng`) | 96% · neutral (3.4/5) | 0.6675 |
| **Gujarati (`gu`)** | **एक कटिंग चापो। (no script code)** | **એક કટિંગ ચા આપો. (`Gujr`)** | **96% · polite (3.6/5)** | **0.7929** |
| Punjabi (`pa`) | ਇੱਕ ਛੋਟੀ ਚਾਹ ਦਿਓ ਜੀ। (`Guru`) | ਇੱਕ ਛੋਟੀ ਚਾਹ ਦਿਓ ਜੀ। (`Guru`) | 97% · polite (4.1/5) | 0.7100 |
| Odia (`od` / `or`) | ଗୋଟେ ଛୋଟ ଚା' ଦିଅନ୍ତୁ। (`Orya`) | ଗୋଟେ ଛୋଟ ଚା' ଦିଅନ୍ତୁ। (`Orya`) | 97% · polite (3.5/5) | 0.6331 |

### Two checks worth keeping separate
For the same Gujarati audio, Saaras returned “एक कटिंग चापो।” and Dictate returned “એક કટિંગ ચા આપો.” The latter matched the written example. The Dictate request took 596 ms in the original run.

I also asked Prism about the unexpected Saaras transcript. Prism chose `cutting_chai` with 97.0% confidence. Its separate estimate of first-try understanding was 32.4%, compared with 94.7% for the original Gujarati text. The correct intent alone would have hidden a reason to check the transcription. The app lets the learner choose or edit the text before asking the coach.

For Odia, the speech and translation routes accepted `od-IN`. Dictate rejected that code with HTTP 400 and accepted `or-IN`. The [collection script](server/run-field-study.mjs) records both Dictate responses for the same Odia WAV so a later run can detect a change.

## 4. Document AI, vendor dialogue, Voice Agents and Content Studio

- Document AI parsed three practice cards (`mumbai-tapri`, `bengaluru-auto` and `local-pharmacy`) in 2,517 to 2,593 ms each, including submission, polling and results. It extracted five priced items per card. The pharmacy result included an HTML table.
- Six [historical replies](src/diagnostics.json) from Sarvam 105B Conversations took 103 to 177 ms each, excluding speech recognition and synthesis. The sample includes two replies each for the Hindi chai stall, Kannada auto stand and Hindi pharmacy. The [collector](server/collect-diagnostics.mjs) preserves those six measurements together. Today Mohan can use a lesson price for Hindi tea orders and [Meera’s ₹32 receipt](docs/STREET_PRACTICE.md#ask-meera-for-a-bill) comes from a local text exercise. The app uses [lesson examples](src/vendor-example.js) for practice.
- [Sarvam Voice Agents](docs/STREET_PRACTICE.md#sarvam-voice-agents) supplied a separate Hindi test conversation. One automated criterion checked sweetness. The order correction and ₹10 bill were checked against the transcript. No phone call or latency measurement was involved.
- Content Studio completed the [Hindi to Tamil dub](docs/STREET_PRACTICE.md#content-studio). Choose **Dubbing** in [Voice Lab](https://xibbax.github.io/GullyLingo/?scene=lab&speak=hi) to play the Hindi source and the 1,691 ms Tamil export. The comparison uses the two saved files.

## 5. What changed across 44 synthetic recordings?

[Compare the ten pairs](https://xibbax.github.io/GullyLingo/?scene=report&compare=ml-saaras) · [Hear the Hindi pause](https://xibbax.github.io/GullyLingo/?scene=report&listen=hi-p100-t65) · [Inspect all measurements](src/field-study.json) · [Check the recording index](src/study-index.json)

One language pair changes the direction of the average. In Malayalam, Prism gave the mixed line a first-try score 17.9 points above the native-script line on the Saaras transcripts. Across all ten pairs, the mean difference was +1.58 points. [Leave Malayalam out](https://xibbax.github.io/GullyLingo/?scene=report&compare=ml-saaras) and the mean drops to −0.23. [Leave Bengali out](https://xibbax.github.io/GullyLingo/?scene=report&compare=bn-saaras) instead and it rises to +3.86.

### What Prism measured

Twenty longer recordings form ten pairs. Each pair has a native-script prompt and a mixed-language prompt for the same errand. Sarvam’s latest TTS model synthesised each once at pace 1.04 and pitch +0.065. Saaras and Dictate each transcribed the same audio, giving 40 transcripts. Text-LID checked the scripts. Prism answered two questions about each transcript.

- **Which meaning fits?** Prism chose among four options. Its choice matched the intended meaning for all 40 transcripts.
- **Would a vendor understand on the first try?** Prism returned a separate estimate. The table shows that estimate on a 0 to 100 scale. The correct choice can accompany a low score.

| Transcripts | Native mean | Mixed mean | Mixed minus native | Without Malayalam | Without Bengali |
| --- | ---: | ---: | ---: | ---: | ---: |
| Saaras | 81.09 | 82.67 | +1.58 | −0.23 | +3.86 |
| Dictate | 81.20 | 82.15 | +0.95 | −0.87 | +2.57 |

[The calculation](src/paired-study.js) gives each language equal weight. It subtracts each native-script score from its mixed counterpart, then averages all ten differences or the nine remaining after removing a pair. It uses the stored transcript scores before rounding the result. The last three columns give differences in points.

There was one prompt pair per language. The wording, script and sometimes word order change together. These synthetic examples cannot tell us which speaking style people understand better. No human listeners were tested.

### Listen to each pair

Each link opens the matching recording and both transcripts. Quiet time is the percentage of the recording outside its active span. Scores appear in Saaras / Dictate order.

| Language | Mixed variant | Quiet time, native / mixed | Native scores | Mixed scores | Recordings |
| --- | --- | ---: | ---: | ---: | --- |
| Hindi (`hi`) | Hinglish | 4.5% / 4.0% | 96.9 / 96.9 | 95.7 / 95.7 | [Native](https://xibbax.github.io/GullyLingo/?scene=report&listen=hi-native) · [Mixed](https://xibbax.github.io/GullyLingo/?scene=report&listen=hi-codemix) |
| Kannada (`kn`) | Kanglish | 2.1% / 4.3% | 67.5 / 61.9 | 68.6 / 68.6 | [Native](https://xibbax.github.io/GullyLingo/?scene=report&listen=kn-native) · [Mixed](https://xibbax.github.io/GullyLingo/?scene=report&listen=kn-codemix) |
| Tamil (`ta`) | Tanglish | 2.9% / 3.3% | 88.3 / 75.2 | 91.5 / 82.9 | [Native](https://xibbax.github.io/GullyLingo/?scene=report&listen=ta-native) · [Mixed](https://xibbax.github.io/GullyLingo/?scene=report&listen=ta-codemix) |
| Gujarati (`gu`) | Gujlish | 4.6% / 4.0% | 92.4 / 93.1 | 94.4 / 94.7 | [Native](https://xibbax.github.io/GullyLingo/?scene=report&listen=gu-native) · [Mixed](https://xibbax.github.io/GullyLingo/?scene=report&listen=gu-codemix) |
| Marathi (`mr`) | Marathi-Eng | 4.5% / 2.9% | 79.2 / 79.2 | 81.3 / 80.8 | [Native](https://xibbax.github.io/GullyLingo/?scene=report&listen=mr-native) · [Mixed](https://xibbax.github.io/GullyLingo/?scene=report&listen=mr-codemix) |
| Malayalam (`ml`) | Manglish | 3.9% / 4.2% | 60.2 / 60.2 | 78.1 / 77.5 | [Native](https://xibbax.github.io/GullyLingo/?scene=report&listen=ml-native) · [Mixed](https://xibbax.github.io/GullyLingo/?scene=report&listen=ml-codemix) |
| Telugu (`te`) | Tenglish | 5.0% / 5.0% | 89.3 / 89.3 | 91.8 / 91.8 | [Native](https://xibbax.github.io/GullyLingo/?scene=report&listen=te-native) · [Mixed](https://xibbax.github.io/GullyLingo/?scene=report&listen=te-codemix) |
| Bengali (`bn`) | Benglish | 5.1% / 3.7% | 81.8 / 81.8 | 62.9 / 68.2 | [Native](https://xibbax.github.io/GullyLingo/?scene=report&listen=bn-native) · [Mixed](https://xibbax.github.io/GullyLingo/?scene=report&listen=bn-codemix) |
| Punjabi (`pa`) | Punglish | 5.4% / 5.4% | 75.8 / 84.7 | 82.9 / 78.8 | [Native](https://xibbax.github.io/GullyLingo/?scene=report&listen=pa-native) · [Mixed](https://xibbax.github.io/GullyLingo/?scene=report&listen=pa-codemix) |
| Odia (`od`) | Odia-Eng | 2.2% / 3.4% | 79.5 / 89.7 | 79.5 / 82.5 | [Native](https://xibbax.github.io/GullyLingo/?scene=report&listen=od-native) · [Mixed](https://xibbax.github.io/GullyLingo/?scene=report&listen=od-codemix) |

### Where the wording changed

- In the [mixed Bengali recording](https://xibbax.github.io/GullyLingo/?scene=report&listen=bn-codemix), Saaras returned `en-IN` and “Sugar Comb”. Dictate used Bengali script and wrote “কম্ব”. Both transcripts deserve review. The scores were 62.9 and 68.2, respectively.
- In the [mixed Marathi example](https://xibbax.github.io/GullyLingo/?scene=report&listen=mr-codemix), Saaras labelled the line `hi-IN` and wrote “जवल”. Text-LID returned no script code. Dictate wrote “जवळ”. Text-LID returned `Deva`.

### What Mayura translated

Mayura received just the ten original native-script texts in a [separate translation check](server/run-field-study.mjs). The input bypassed both recognisers. In [Marathi](https://xibbax.github.io/GullyLingo/?scene=report&listen=mr-native), “मीटरने चला” asks for a metered ride. The English translation said “take the metro”. In [Telugu](https://xibbax.github.io/GullyLingo/?scene=report&listen=te-native), “మీటర్ వేయండి” became “stop the metro”. These changes were already present when starting from clean text.

In the Tamil pharmacy dialogue, the translation turned a confirmation question into a statement and rendered “அண்ணா” as “Beta”. The Gujarati, Bengali and Punjabi tea orders became “give me a cutting” with no mention of tea. The lesson keeps its own meaning alongside the translation.

### How long the short questions took

The remaining 24 recordings used a short sugar question in each of four languages, with one take per combination of three pace settings (0.85, 1 and 1.15) and two pitch settings (0 and +0.065). Quiet time outside the active span ranged from 10.9% to 58.3% in Hindi, 11.3% to 45.3% in Malayalam, 7.5% to 13.3% in Gujarati and 5.0% to 13.6% in Tamil. The two sets of ten longer prompts each averaged about 4.0%.

In the [Hindi take at pace 1 and pitch +0.065](https://xibbax.github.io/GullyLingo/?scene=report&listen=hi-p100-t65), the file lasted 2,378 ms and the active span lasted 992 ms. Of the 1,386 ms outside the span, 1,366 ms came after it. Keeping the final 120 ms beside the voice lets the reply start 1,246 ms earlier. [The listening study](docs/LISTENING_STUDY.md) explains how the replay preserves the speech and every internal pause.

## Reproduce

Run these checks on the [published study data](src/field-study.json) and included audio with Node.js 22.12 or newer. They need no account or synthesis calls.

~~~sh
npm ci
npm run check:study
node --test tests/study.test.mjs tests/paired-study.test.mjs
~~~

For the independent lesson recordings, `npm run check:pocket -- --public` downloads about 41 MB and checks the [360 files and 180 timed replays](docs/PRACTICE_TIMING.md#reproduce-the-result). After a [local setup](README.md#run-locally-byok--live-server-mode), `npm run benchmark` inspects Hindi prompts already in the local audio cache. It does not recreate the earlier fixed-pitch experiment.

To collect a new sample with your own keys, see the [study instructions](docs/LISTENING_STUDY.md#reproduce-the-check). A fresh run can use credits and produce different results. The [interactive report](https://xibbax.github.io/GullyLingo/?scene=report) lets you download the published JSON and Markdown without starting a new run.
