# What changes when Mohan speaks faster?

**Ibrahim Sultan · GullyLingo · 25 December 2026 · Mumbai**

On the sugar question, the higher pace setting gave a **121 ms longer audio file**. That matters when a learner taps a button to slow a phrase down. GullyLingo now changes playback speed on the device, so the learner hears the same clip at 0.85×, 1× or 1.15× without paying for a new synthesis. The two voice presets still use separate generations from Sarvam's latest TTS model.

## Six clips, three matched pairs

Each pair has identical Hindi text, speaker and file format. Textbook requests pace 0.88 and pitch 0. Street requests pace 1.04 and pitch 0.065. All clips were mono, 16-bit PCM, 22,050 Hz. One generation per condition. Durations below are milliseconds rounded to the nearest integer, at normal playback.

| Spoken prompt | Textbook | Street | Street minus Textbook | Textbook signal span | Street signal span |
|---|---:|---:|---:|---:|---:|
| बताइए, क्या लेंगे? | 1,701 | 1,691 | −10 | 1,483 | 1,543 |
| चीनी कितनी डालूँ? | 1,704 | 1,825 | +121 | 1,493 | 852 |
| ये लीजिए, आपकी चाय। | 2,067 | 1,920 | −147 | 1,884 | 1,794 |

**What the second pair tells us.** The Street file has 973 ms outside the signal span under the threshold below, compared with 211 ms for Textbook. Shorter audible activity and a longer file can coexist. Wait for playback to end before scoring a response, or let the learner interrupt. No timed penalty is applied here.

**What this cannot establish.** A quiet syllable might fall below the threshold. A pause inside the span still counts. Two parameters change together. These six clips cannot establish a general model defect, intelligibility rank, preferred accent or a causal effect of pace alone. No human preference data is reported.

## Does that pattern hold across the stall?

In **9 of 30 pairs** the Street file ran longer. The clearest example was Malayalam’s first prompt, which took an extra 390 ms. In Odia the last prompt was 546 ms shorter. Each cell below gives **Textbook / Street** in milliseconds, rounded from the two WAV files served by the [playable site](https://xibbax.github.io/GullyLingo/). The Hindi row reuses the six recordings above. Each prompt pair holds text and speaker fixed within a language. The wording differs across languages. Comparing raw durations across languages would conflate the writing with the delivery.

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

## Can a coach understand a line that was transcribed differently?

I sent the 30 spoken **learner examples** to Saaras with language detection on, then sent each transcript to Sarvam 105B with that turn’s goal. All 30 passed the intent check. One Gujarati example, **એક કટિંગ ચા આપો.**, came back as **एक कटिंग चापो।**. It changed script and merged words, yet the coach accepted it. [Try it](https://xibbax.github.io/GullyLingo/?speak=gu&hints=en) by choosing the first phrase and opening **What did Saaras hear in this example?**

That’s why you get to check what the microphone heard in the server version and why the original phrase stays visible in both versions. These were clean synthetic examples with expected answers in the coaching prompt. This test measured agreement on positive examples. It cannot tell us how often the app will accept a wrong answer or understand a real person in street noise.

For this run, the median time from request start to the transcribed text was 126.5 ms. From there to the coach’s verdict the median was 250 ms. These sequential calls reused a Node process on the development machine. No microphone capture time or browser rendering was included.

## Reproduce with your own authorized access

1. [Configure the server](README.md#server-setup) and play both deliveries at each prompt, or use Voice comparison after finishing the lesson. Uncached requests may incur charges. The main source branch excludes all cached audio. The static site has only the scripted clips.
2. Run `npm run benchmark`. The [measurement code](server/benchmark.mjs) reads only the six expected local files. A missing clip is reported without a network request. The exact outputs can vary between generations.
3. File duration is PCM sample count divided by sample rate. Signal span runs from the beginning of the first to the end of the last qualifying window. Windows are approximately 10 ms, with a root-mean-square threshold of −40 dBFS. The method does not transcribe speech.
4. The app shows file durations once both playbacks finish. Compare your own listening experience with the measurements. Optional copied notes contain only the scripted prompt, durations and choice.
5. For all ten languages, run `npm run voices` and then [`npm run check-examples`](server/check-examples.mjs). On an empty cache this can make up to 120 synthesis, 30 transcription and 30 coaching calls. The second command checks the example WAVs only. Review the private report before changing the [curated cues](src/examples.json). A fresh generation may differ.

## Next test and product request

For each prompt, hold pitch constant, change only pace and repeat each setting five times. Compare endpoint padding, spoken span, total duration and words recognized. Counterbalance listening order for volunteers and count first-attempt understanding separately from preference. Keep recorder access optional.

A first and last speech sample marker, or a documented way to control leading and trailing silence, would make it easier to synchronize a character’s turn with the audio. A model could then finish a phrase naturally while the learner starts answering.
