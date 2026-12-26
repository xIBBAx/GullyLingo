# One small tea, two different waits

[Play Punjabi first](https://xibbax.github.io/GullyLingo/?scene=report&study=order), then [put Odia first](https://xibbax.github.io/GullyLingo/?scene=report&study=order&order=od-pa). The same two synthetic requests for one small tea leave **1,208 ms** between voices in one order and **150 ms** in reverse. This is one pair of recordings used twice. The delay comes from joining the first file’s quiet end to the second file’s quiet start.

Someone practising a sentence in a second language needs time to recall it. If we just join two sound files, the language order sets much of that time. Pocket now lets the learner choose it. Compare **Play original** with **Play practice** and use **Swap order**. The chart and the audio share the same clock in both directions. The measurements exclude loading time.

## Source recordings

| Language and lesson text | Roman reading | Original WAV | Bytes | Frames |
|---|---|---|---:|---:|
| Punjabi · ਇੱਕ ਛੋਟੀ ਚਾਹ ਦਿਓ ਜੀ। | Ikk chhoti chaah deo ji. | [pa-0-model-clear.wav](https://xibbax.github.io/GullyLingo/voices/pa-0-model-clear.wav) | 111,210 | 55,583 |
| Odia · ଗୋଟେ ଛୋଟ ଚା ଦିଅନ୍ତୁ। | Gote chhota cha diantu. | [od-0-model-clear.wav](https://xibbax.github.io/GullyLingo/voices/od-0-model-clear.wav) | 87,122 | 43,539 |

These are the learner’s first tea lines in [the lesson source](https://github.com/xIBBAx/GullyLingo/blob/32373f6718c2789e6fd27578c0f0aed890f8340a/src/languages.js#L44-L50). Choose **Play both** at the preset 0.35 seconds in [Bhubaneswar](https://xibbax.github.io/GullyLingo/?scene=pocket&city=bhubaneswar&practice=reply&hints=pa&gap=350) or [Amritsar](https://xibbax.github.io/GullyLingo/?scene=pocket&city=amritsar&practice=reply&hints=od&gap=350) for the adjusted examples.

## What changes

At 22,050 Hz mono PCM16 each frame is one sample. A 350 ms request rounds from 7,717.5 to 7,718 frames, or 350.023 ms. Times below run from the start of each rendered WAV to the end of the first active span and start of the next. Frame indices are exact. Display times are rounded.

| Direction | Output | First end in ms | Second start in ms | Gap in ms | Edit |
|---|---|---:|---:|---:|---|
| Punjabi → Odia | pa-od-raw.wav | 1,383.129 | 2,590.930 | 1,207.800 | None |
| Punjabi → Odia | pa-od-350.wav | 1,383.129 | 1,733.152 | 350.023 | Remove 18,914 zeros |
| Odia → Punjabi | od-pa-raw.wav | 1,834.150 | 1,984.580 | 150.431 | None |
| Odia → Punjabi | od-pa-350.wav | 1,834.150 | 2,184.172 | 350.023 | Insert 4,401 zeros |

The first gap contains 25,085 quiet samples at the end of the Punjabi file and 1,547 at the start of the Odia file. In reverse those numbers are 3,096 and 221. The spoken text is the same request. These examples use Sarvam’s latest TTS model and come from the 360 lesson recordings. The [44-clip study](LISTENING_STUDY.md) is a separate collection.

The verifier checks every edited sample and undoes each edit to recover the original joined PCM byte for byte. Neither recording changes speed or gain. Internal pauses are preserved. The exact-zero check here covers this pair alone.

## Sensitivity to the definition of activity

Each input starts its own grid of 221-frame windows. The span runs from the first window reaching the RMS threshold through the last. The app uses −40 dBFS. I held each edit fixed and applied two nearby thresholds to the source windows. No additional recordings or edits entered the comparison.

| Threshold | Punjabi → Odia raw / fixed edit, ms | Odia → Punjabi raw / fixed edit, ms |
|---|---:|---:|
| −44 dBFS | 1,167.710 / 309.932 | 150.431 / 350.023 |
| −40 dBFS | 1,207.800 / 350.023 | 150.431 / 350.023 |
| −36 dBFS | 1,227.846 / 370.068 | 180.499 / 380.091 |

The same direction always needs shortening, and the reverse always needs more time. The measured endpoints move with the threshold. A useful synthesis regression check would return or verify both edge offsets in samples. The two directions then test inserting and removing quiet time without changing words. These measurements cannot establish a listener’s preferred pause.

## How much comes from reusing a recording?

Of 540 familiar-to-local joins, **18** exceed 350 ms before editing. Nine start with the same Punjabi request for tea. Nine end with the same Telugu request for less sugar. Counting each pairing as a new failure would make the problem look more widespread. In a further 60 vendor-to-learner joins, 12 exceed 350 ms. The same 30 joins exceed the threshold at all three activity settings.

The [Pocket check](../scripts/check-pocket.mjs) merges overlapping cuts on each file edge. At the default setting it finds 218,254 distinct samples removed across 13 edges. Of these, 86 have absolute amplitude one on the 16-bit scale, all from the Telugu file. The others are exactly zero. This is why the two-file example above checks for zeros independently.

**A useful model check** would report the leading and trailing offsets for each utterance in samples, with the activity rule. A developer could then distinguish a long end pause from a slow network response, compare both playback orders and leave thinking time under the learner’s control.

## Try it without looking at the answer

[Which reply starts later?](https://xibbax.github.io/GullyLingo/?scene=pause) uses four three-line orders. In each, Mohan’s two lines and the overall duration stay fixed. A change, if present, moves exactly zero-valued samples from before the customer to after them. Each version uses the same three recordings within its pair. This is a listening exercise. No one’s answers are uploaded, retained or used to claim a preferred pause.

<details>
<summary>Show timings and controls</summary>

| Item | Request | Original wait in ms | Comparison wait in ms | Zero samples moved |
|---|---|---:|---:|---:|
| Hindi | Less sugar | 983 | 350 | 13,964 |
| Tamil | One small tea | 1,147 | 350 | 17,584 |
| Gujarati | Ask the price | 1,107 | 350 | 16,700 |
| Bengali | Less sugar | 132 | 132 | 0 |

The Hindi warm-up gives feedback immediately. In the next three items one comparison is unchanged and the longer reply gap appears on each side once. Twelve schedules vary the order and A/B placement. **Read timings** gives a text-only path with no audio requests. Listening requires both takes to finish before choosing. **Unsure** and **Skip pair** carry no penalty. The final table shows the gaps and the local choices.

[Source recordings and spans](../src/pause-recordings.json) · [Trial logic](../src/pause-trial.js) · [Playback and reading tests](../tests/pause-trial.test.mjs)

</details>

## Reproduce offline

Use Node.js and an existing Pages build with both WAVs under `dist-site/voices`. Run from the repository root after [building the public demo](../README.md#run-the-complete-public-demo).

~~~sh
node scripts/check-reversed-pair.mjs --expect src/reversed-pair.json
npm run check:order -- --render audition-new
npm run check:pocket
npm run check:pause
~~~

The first check uses only Node built-ins. The second also compares the independently rendered WAV bytes and cues with the [app mixer](https://github.com/xIBBAx/GullyLingo/blob/32373f6718c2789e6fd27578c0f0aed890f8340a/src/study-audio.js#L84-L104) and writes four files to a new directory. Both checks pin the source hashes. The [measurement record](../src/reversed-pair.json) includes the filenames, exact frames, bytes, SHA-256 digests and sensitivity results. Omit `--expect` to print JSON or use `--save new-record.json` to create a new file.

The third command verifies the 60 vendor joins and the 540 bilingual joins, checks every retained sample at three target gaps and measures sensitivity to the activity threshold. The fourth checks 12 source files, four shared transcripts, all 96 rendered takes and 288 speech spans across the 12 schedules.
