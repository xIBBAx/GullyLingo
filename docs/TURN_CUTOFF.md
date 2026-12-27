# Can a pause tell you when to reply?

**[Choose when to answer in Marathi](https://xibbax.github.io/GullyLingo/?scene=turn&speak=mr)** · [Try Kannada with Hindi hints](https://xibbax.github.io/GullyLingo/?scene=turn&speak=kn&hints=hi) · [Watch Your Turn](https://xibbax.github.io/GullyLingo/watch/turn/) · [Compare six timing rules](TURN_STUDY.md)

## Put a reply in the recording

You’ve asked Ravi to go by the meter. Select **Listen to Ravi**. Press the same button again when you would start speaking. Let him finish. **Play my timing** places an example reply at your tap. If you answered early, try **Play after the fare** and listen for the words you missed. The two voices come from the same files in both takes.

**Hear both timings** plays two examples back to back. First the passenger speaks halfway through the pause after “Traffic is heavy.” Then the passenger waits for the fare. **Read instead** lets you choose between the same two points in a transcript. Both paths work without a microphone. Take as long as you like to choose a written line.

The [player](../src/components/TurnPractice.tsx) reads the audio position when you press the button. Loading time does not count. Audio output and input devices can add latency. The app describes taps within 120 ms of the measured end as close to the end. Use the result to compare recordings. Device latency makes it unsuitable for scoring reaction time. After the two-second marking window, **Use a short pause** selects the second example instead of assigning an invented time to your tap.

The [mixer](../src/turn-audio.js) aligns the first measured active frame of the answer with the marked frame of the prompt. It keeps both files intact, including the quiet edges. For very early taps the whole mix shifts forward to make room for the start of the answer. Each input stays at half amplitude. The second example leaves 7,718 frames between the measured voices. The comparison places exactly one second of digital silence between the two complete takes.

Save the matching [city pack](https://xibbax.github.io/GullyLingo/?scene=pocket&city=pune) before disconnecting. Your tap and the temporary mixes stay in this tab. Changing the speaking language starts a new exercise.

## Replay your own reply

Choose **Use my voice** on the result screen. Only **Record my reply** asks for microphone access. After Ravi has finished, say one sentence with a short pause on either side. Press **Stop recording** within eight seconds or let it stop automatically. Replay the same sentence at your chosen point and at the alternative. Listen for the amount in Ravi’s voice.

The [recorder](../src/components/TurnRecording.tsx) decodes the take locally at 22,050 Hz. The [audio check](../src/private-reply.js) looks for the first clear sound in blocks of 221 samples. It rejects very quiet takes, clipping, abrupt edges and ambiguous starts. Where an outer margin is at least a quarter of a second long, it can drop quiet blocks while keeping at least 12 blocks beside the voice. It keeps every pause inside the reply. The two replays share that one prepared recording.

This is a listening exercise. A cough can set the starting point. A quiet first syllable can shift it later. The app does not identify the words, score pronunciation or measure how quickly you spoke. Record again or switch to the example at any time.

The recording stays in memory. Hiding the tab, leaving the exercise or choosing **Erase and use example** stops any active microphone, releases temporary audio links and clears the prepared reply. This exercise works without contacting the online speech coach.

### Check the mix

Run `npm run site:public` to build the site and run the checks. Repeat just this [sample comparison](../scripts/check-private-replies.mjs) with `npm run check:replies`. It uses the published audio and never opens a microphone.

The check kept the retained samples identical in all 90 clear example replies. For the ten fare replies, it tried eight conditions and three starting points per accepted take. The three points were the start of the file, the middle of the pause and 7,718 frames after Ravi’s last measured sound. All 20,925,336 output samples in 174 mixes matched the expected sum of the two aligned tracks divided by two, truncated toward zero.

| Test input | Accepted out of ten | Largest shift of the first active block |
| --- | ---: | ---: |
| Original mono | 10 | 0 ms |
| Same signal on both channels | 10 | 0 ms |
| Quiet padding | 10 | 1.59 ms |
| Padded at 0.8× with noise up to ±0.001 | 10 | 1.59 ms |
| Padded at 0.8× with noise up to ±0.004 | 0 | No clear start |
| Padded at −20 dB | 8 | 71.75 ms |
| Padded at −30 dB | 0 | Too quiet |
| Padded at 0.45× with two isolated peaks above full scale | 10 | 31.66 ms |

Each padded trial adds 700 ms before the recording and 600 ms after it. The shift compares the first measured block with the original after subtracting that padding. All inputs here are synthetic. Real rooms, devices and voices can behave differently.

## A separate timer test with 60 Pocket exchanges

The timer uses the Pocket recordings and the standard Pocket mix. Moving the selector does not change the exercise you just heard. The 60 prompts include six from each city. The fare request appears in six of those packs as a Pocket prompt. All ten packs also contain the full ride for practice.

Listen to the Pune fare question through the pause. The driver keeps speaking after 459 ms of consecutive zero samples. At the switch to the reply, that stretch lasts just 254 ms. Any fixed zero-count timer short enough to catch the switch also fires inside the question.

Try **180 ms** on the 60 Pocket exchanges. The timer reaches all 60 switches, but it also fires inside 34 prompts. That leaves 26 pairs where the timer waits through every eligible inner pause and still fires at the switch. At **350 ms** it fires inside 23 prompts and reaches none of the switches.

## What the timer measures

The [Pocket mixer](../src/study-audio.js) places the measured active spans 7,718 frames apart, the nearest whole frame to 350 ms at 22,050 Hz. Low-level sound can occupy part of that gap. The uninterrupted run of zero samples touching the join ranges from 4,055 to 6,926 frames (184 to 314 ms).

The [table](../src/turn-cutoff.json) names each street prompt and its model reply. All three lengths are in frames. `junction` measures the zeros touching the end of the retained prompt in the rendered exchange. `inside20` measures the longest uninterrupted zero run in the original prompt with at least 20 complete active windows on each side. Each 221-frame window counts when its RMS reaches −40 dBFS. The windows need not be consecutive. `inside50` repeats that check with 50 windows on each side. Zero in either field means no inner run qualified.

For one fixed threshold `T` in whole frames, a pair separates when **inside < T ≤ junction**. Equality triggers the timer. Each pair counts once. The same threshold applies to all 60 pairs.

| Active windows per side | No eligible inner run | Pairs inseparable at any threshold | Most pairs separated by one threshold | All tied thresholds in frames, inclusive |
| --- | ---: | ---: | ---: | --- |
| 20 | 5 | 28 | 26 of 60 | 3,870–4,055 and 4,107–4,113 |
| 50 | 20 | 17 | 39 of 60 | 3,870–4,055 |

The stricter guard excludes more inner pauses. At 350 ms it finds 16 prompts and zero joins. A prompt without a qualifying pause cannot trigger early under this rule. Restricting each calculation to prompts with a qualifying pause gives 21 of 55 and 19 of 40 respectively. Those subsets differ.

This is an offline comparison of exact zeros on these synthetic recordings. It uses the known join and looks ahead to check whether speech resumes. It cannot establish when a person intended to finish speaking or how a live voice system would behave.

## Reproduce the counts

Use Node 22.12 or later from the repository root. The first command checks the saved table against every whole-frame threshold up to 7,718 without downloading audio. No larger threshold can reach a join.

```sh
node --test tests/turn-cutoff.test.mjs tests/turn-audio.test.mjs
```

For a clean checkout, run `npm ci` and `npm run site:public` once with network access. The normal public build downloads the released audio and runs the check. For an offline rerun, use the existing `dist-site/voices` folder or pass a directory containing the same 360 WAVs as a positional argument.

```sh
node scripts/check-internal-pauses.mjs
node scripts/check-internal-pauses.mjs --print-cutoffs
npm run check:turn
```

The [Pocket checker](../scripts/check-internal-pauses.mjs) verifies the file names and SHA-256 digest of the collection, renders all 60 pairs, checks the active gaps and compares every measurement to the saved table. The second command prints a fresh table for inspection without replacing the saved file. The [calculation](../src/turn-cutoff.js) keeps all tied ranges, including the seven-frame interval a whole-millisecond slider would miss.

The [replay check](../scripts/check-turn-replays.mjs) verifies the 20 source WAVs, independently rebuilds seven reply placements in each language and compares every PCM sample. It also checks the two comparison takes and the one-second separator. For audio outside the normal build folder use `node scripts/check-turn-replays.mjs path/to/voices`.
