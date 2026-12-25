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

## Reproduce with your own authorized access

1. [Configure the server](README.md#server-setup) and play both deliveries at each prompt, or use Voice comparison after finishing the lesson. Uncached requests may incur charges. Cached audio is intentionally absent from the repository.
2. Run `npm run benchmark`. The [measurement code](server/benchmark.mjs) reads only the six expected local files. A missing clip is reported without a network request. The exact outputs can vary between generations.
3. File duration is PCM sample count divided by sample rate. Signal span runs from the beginning of the first to the end of the last qualifying window. Windows are approximately 10 ms, with a root-mean-square threshold of −40 dBFS. The method does not transcribe speech.
4. The app shows file durations once both playbacks finish. Compare your own listening experience with the measurements. Optional copied notes contain only the scripted prompt, durations and choice.

## Next test and product request

For each prompt, hold pitch constant, change only pace and repeat each setting five times. Compare endpoint padding, spoken span, total duration and words recognized. Counterbalance listening order for volunteers and count first-attempt understanding separately from preference. Keep recorder access optional.

A first and last speech sample marker, or a documented way to control leading and trailing silence, would make it easier to synchronize a character’s turn with the audio. A model could then finish a phrase naturally while the learner starts answering.
