# Where did that second go?

A chai seller asks “चीनी कितनी डालूँ?” How much sugar? In one Hindi recording, the question takes 2,378 ms to play. The interval from the first active window to the last lasts 992 ms. That leaves 20 ms before speech and 1,366 ms afterwards.

**[Hear the exchange](https://xibbax.github.io/GullyLingo/?scene=report&listen=hi-p100-t65)**. Choose **Play original** and then **Shorter pause**. The reply “चीनी थोड़ी कम रखिए।” starts 1,246 ms sooner in the second replay. Play both at the same volume. The entire reply is identical. In this Hindi comparison only the end of the question changes.

[Original WAV](../public/practice/study/hi-p100-t65.wav) · [Separate reply](../public/voices/hi-1-model-clear.wav) · [Timing and playback code](../src/study-audio.js)

## What you can hear

| Recording | Listen for | Effect on the exercise |
| --- | --- | --- |
| [Hindi, 1×, pitch +0.065](https://xibbax.github.io/GullyLingo/?scene=report&listen=hi-p100-t65) | A long wait after the question | Keep the final 120 ms beside the voice and skip 1,246 ms at the tail in the preview. |
| [Malayalam, 0.85×, pitch 0](https://xibbax.github.io/GullyLingo/?scene=report&listen=ml-p85-t0) | A delay before the first word | Skip 491 ms at the start. A rule that only trims the end would miss this. |
| [Gujarati, 1.15×, pitch 0](https://xibbax.github.io/GullyLingo/?scene=report&listen=gu-p115-t0) | Little quiet time on either edge | Only the original plays. Neither edge qualifies. |
| [Bengali mixed phrase](https://xibbax.github.io/GullyLingo/?scene=report&listen=bn-codemix) | The learner asks for less sugar | Saaras heard “Sugar Comb”. Dictate recovered the script but still wrote “কম্ব”. Both readings deserve review. |
| [Marathi native phrase](https://xibbax.github.io/GullyLingo/?scene=report&listen=mr-native) | The speaker asks the driver to use the meter and stop near the metro station | Mayura translated the meter request as “take the metro”. A translation alone would teach the wrong action. |

Try another language in the recording selector. For the two longer prompts per language, **Native script** and **Mixed** are different inputs. Each transcript pair belongs to the selected audio. The English back-translation belongs to the native-script text alone. In live practice, you can correct the words that the coach receives.

## Does the mixed line score higher?

[Try leaving out Malayalam](https://xibbax.github.io/GullyLingo/?scene=report&compare=ml-saaras). Choose **Open native clip** or **Open mixed clip** to hear the two recordings. Use **Transcripts** to switch between Saaras and Dictate. **Leave out** changes which pair is omitted from the second average. It keeps all ten pairs in the first.

Prism answered two questions about each transcript. First, it chose one of four meanings. All 40 recorded decisions matched the requested intent, including the Bengali line with “Sugar Comb”. But all ten prompts used a predictable target for each scene. [A rule that ignored the transcript also got 40/40](PRISM_CONTROL.md). Those choices alone tell us little about understanding.

In a separate question, Prism estimated whether a vendor would understand each transcript on the first try. That score can be low even when the chosen meaning is right. It does not grade pronunciation or compare the transcript word for word with the input.

| Transcript source | Native mean | Mixed mean | Mixed minus native | Without Malayalam | Without Bengali |
| --- | ---: | ---: | ---: | ---: | ---: |
| Saaras | 81.09 | 82.67 | +1.58 | −0.23 | +3.86 |
| Dictate | 81.20 | 82.15 | +0.95 | −0.87 | +2.57 |

Each row uses the stored first-try estimates on a 0 to 100 scale. For each language, subtract the native-script score from the mixed score. Average the ten differences with equal weights, then repeat with nine. The final three columns give differences in points. [The calculation](../src/paired-study.js) uses each transcript’s saved value before rounding the displayed means.

The [Malayalam pair](https://xibbax.github.io/GullyLingo/?scene=report&compare=ml-dictate) lifts both mean differences from below zero to above it. The [Bengali pair](https://xibbax.github.io/GullyLingo/?scene=report&compare=bn-saaras) pulls both down. On the Bengali Saaras transcripts, the estimate fell from 81.8 to 62.9. Listen to the [native line](https://xibbax.github.io/GullyLingo/?scene=report&listen=bn-native) and [mixed line](https://xibbax.github.io/GullyLingo/?scene=report&listen=bn-codemix) before reading the transcripts. There is only one pair per language. The wording and writing system can change together, so these examples cannot isolate a language effect or establish a general advantage for mixing languages.

## Where did the meter go?

The [Marathi example](https://xibbax.github.io/GullyLingo/?scene=report&listen=mr-native) makes it possible to separate a translation error from a hearing error. The original line reads “दादा, मीटरने चला, मेट्रो स्टेशनजवळ थांबवा.” The rider wants a metered fare and a stop near the metro. Mayura returned “Dada, please take the metro and stop it near the metro station.”

The [collection script](../server/run-field-study.mjs) sent that written line straight to Mayura. It ran this check once per language on the original native-script text. No recognition step intervened. That is why the app shows this translation only with the native recording. Keep the two actions distinct when teaching the [meter exchange](https://xibbax.github.io/GullyLingo/?scene=auto&speak=mr&hints=en).

## How the samples were made

On 25 December 2026 I synthesised 44 clips with Sarvam’s latest TTS model. They are synthetic examples of language practice. No human participants were assessed.

- **20 longer prompts** pair a native-script line with a mixed-language request in ten languages. Pace was 1.04× and pitch was +0.065. Saaras and Dictate each transcribed the same sound. The pipeline recorded language identification and Sarvam Prism intent estimates for both transcripts. Mayura translated each native-script input into English.
- **24 short questions** use the same meaning in Hindi, Gujarati, Tamil and Malayalam. For each language I combined three pace settings (0.85×, 1× and 1.15×) with two pitch settings (0 and +0.065). Each setting has a single recorded take.
- **Four replies** come from the existing chai lessons. They give the timing comparison a clear endpoint. They are separate from the 44 measured clips.

The earlier [fixed-pitch experiment](../BENCHMARK.md) and the 90 scene pairs are separate recordings. Synthesis runs can differ at the same settings. The fixed-pitch Hindi example in that earlier run showed a monotonic change in span. The Hindi sweep here did not. A single run cannot establish that a change in pitch or pace always causes a particular delay.

## What the numbers mean

The original files are mono PCM16 at 22,050 Hz. For each clip, take successive blocks of 221 samples (about 10 ms). An active block has root mean square amplitude at least 1% of full scale, or −40 dBFS. Measure from the first active block’s start to the end of the last. That interval includes pauses. Soft sounds can fall below the threshold.

| Language | Range of time outside the active span across six questions |
| --- | ---: |
| Hindi | 10.9% to 58.3% |
| Gujarati | 7.5% to 13.3% |
| Tamil | 5.0% to 13.6% |
| Malayalam | 11.3% to 45.3% |

The 20 longer recordings averaged about 4.0% outside the span. The listening preview considers each edge separately. A cut requires at least 250 ms of quiet time and leaves 120 ms next to the voice. Any peak above −48 dBFS in the proposed cut cancels that cut. Nine questions qualified. The other 35 recordings keep their entire duration.

The browser joins the selected question and a saved reply into one in-memory WAV at playback speed 1×. This avoids timing the gap with a JavaScript timer. Both versions include the same samples inside the question, the same internal pauses and the full response. There is no new synthesis, API call, gain change or time stretching. The original files stay unchanged. This comparison measures audio duration. It says nothing about network latency or how quickly a person would answer.

## What a learner can do with it

[Choose your own pause in Pocket](https://xibbax.github.io/GullyLingo/?scene=pocket&city=mumbai&practice=recall). The exercise hides the example until your turn is over. A [separate check of the 360 lesson files](PRACTICE_TIMING.md) found a 983 ms gap when the Hindi sugar question and answer in the Mumbai pack are joined. Pocket uses the street recording for that question. The comparison above uses a specific study take.

## Reproduce the check

With Node.js 22.12 or later, these checks read the public files in this repository. No environment file, API key or speech credits are needed.

~~~sh
npm run check:study
node --test tests/study.test.mjs tests/paired-study.test.mjs
~~~

1. Match each row of the [recorded study](../src/field-study.json) to a WAV. For example, `hi-p100-t65` means Hindi at pace 1.00 and pitch +0.065. The [index](../src/study-index.json) lists full SHA-256 fingerprints and both edge lengths.
2. Recompute the active span using the [browser measurement](../src/waveform.js) and [independent Node reader](../server/benchmark.mjs). The check compares durations with the original rows, including rounding to milliseconds.
3. The tests compare the actual retained PCM bytes and the entire reply for all 24 questions. They also check malformed files, a distinct peak inside a quiet region and a pause in the middle of a phrase.
4. [The comparison tests](../tests/paired-study.test.mjs) independently drop each pair in turn, verify the two means and reject incomplete input. The downloadable report links to both original recordings for every pair.

For a new run with your own account, see [local setup](../README.md#run-locally-byok--live-server-mode). Running `npm run field-study` writes measurements under `.private/study-runs/`. It can reuse locally cached study WAVs, but still calls the transcription, language, evaluation and translation services. For new synthesis without cached audio, use `npm run field-study -- --fresh`. These collection commands may consume credits. Neither overwrites the published sample.

Built and measured by [Ibrahim Sultan](https://ibrahimsultan.com/about) for the Sarvam Year-End Hackathon, Beta Testers track.
