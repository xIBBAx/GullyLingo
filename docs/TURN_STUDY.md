# Can a second recording help a timer wait?

In Pune’s fare question, the driver pauses for 459 ms before asking for twenty extra. A timer that waits for 180 ms of zeros signals during that pause. A second recording of the same sentence gives the timer a clue about how much speech to expect. With that clue the signal comes 200 ms after the driver’s measured voice ends, with 150 ms left before the example reply.

**Keep the known playback timing for authored lessons.** This offline experiment asks what a player could do without the current recording’s duration. The proposed cue still fired up to 932 ms early. The [listening exercise](TURN_CUTOFF.md) uses its own timeline and never relies on this experimental signal to cut speech or assess a learner.

## Results on prepared recordings

Each row counts the first signal on the same 60 Pocket exchanges. The last column checks 30 additional street prompts without a prepared reply. Only early signals can be counted on those.

| Rule | Early | In the gap | Missed the gap | Early on the other 30 |
| --- | ---: | ---: | ---: | ---: |
| 180 ms of zeros | 35 | 25 | 0 | 17 |
| 350 ms of zeros | 24 | 0 | 36 | 10 |
| Fitted zero timer | 37 | 13 | 10 | 16 |
| Fitted quiet timer | 34 | 26 | 0 | 16 |
| Minimum active time, then quiet | 13 | 25 | 22 | 9 |
| Active time relative to a separate clear take, then quiet | **5** | **49** | **6** | **3** |

The last four rules use **27 separate fits** across nine primary scripts and three scenes. Each test prompt was excluded along with every prompt sharing its script **or** its scene. Hindi and Marathi were held out together. Each fit used 31 to 40 Pocket pairs. The 49 in-gap signals therefore describe a procedure with an extra input, the matching clear recording. They do not establish a universal setting.

Of the 34 early signals from the fitted quiet timer, 28 moved into the gap with the matching take. Of the 26 originally in the gap, 21 stayed there, four went missing and one fired early. All six Pocket fare questions landed in the gap. The other four fare prompts had no early signals.

## Where it fails

| Language | Early | In gap | Missed |
| --- | ---: | ---: | ---: |
| Bengali | 0 | 5 | 1 |
| Gujarati | 0 | 4 | 2 |
| Hindi | 0 | 5 | 1 |
| Kannada | 0 | 5 | 1 |
| Malayalam | 1 | 5 | 0 |
| Marathi | 0 | 6 | 0 |
| Odia | 1 | 4 | 1 |
| Punjabi | 2 | 4 | 0 |
| Tamil | 0 | 6 | 0 |
| Telugu | 1 | 5 | 0 |

The cue never reads the script. Each language contributes only six Pocket prompts and city selections differ. These counts cannot establish fairness across languages. In early / in-gap / missed order, tea gave 4 / 16 / 3, auto 1 / 16 / 0 and pharmacy 0 / 17 / 3.

- The Punjabi tea prompt `pa-0-line-street.wav` passed the activity minimum before an inner pause. The signal fired at frame 19,448, well before the measured end at 40,001.
- All six misses had too little measured activity to arm the timer. In `pharmacy-gu-1-line-street.wav` the clear take had 398 active windows. The required 80% rounded up to 319, while the street take supplied 237.

## What the timer sees

The [cue](../scripts/turn-study/cue.mjs) consumes signed 16-bit mono samples at 22,050 Hz in order. A complete 221-frame window is active at −40 dBFS RMS or above. Each rule requires at least one active window. The paired rule counts active windows in a separate clear take of the same line. It arms after the street take reaches a chosen fraction of that count, rounded up. Resumed activity resets the consecutive quiet count. The first cue stays fixed.

The detector sees no street-file duration, future samples from the stream, language, transcript or join position. The [evaluator](../scripts/turn-study/evaluate.mjs) supplies the recorded prompt, any inserted silence and the retained lead-in to the reply, following the Pocket mix. It alone knows the target interval. A cue before the prompt’s last active window ends is early. From that end up to, but excluding, the reply’s first active frame, it is in the gap. A later or absent cue misses. This interval spans 7,718 frames, the nearest whole frame to 350 ms. Changing the detector threshold leaves the scoring interval fixed.

The [timer shown in the exercise](TURN_CUTOFF.md) asks a different question. It compares two known zero runs and requires 20 active windows on **both** sides of an inner pause. A streaming timer cannot look ahead to check for resumed speech. For example, `kn-0-line-street.wav` contains 860 ms of zeros with just 11 active windows afterward. Counting that earlier signal explains why the 180 ms rule here reaches 25 gaps while the exercise shows 26.

## Fitting and limitations

The candidate grid, holdouts, cost and sensitivity checks were recorded locally before fitting the paired method. The Pocket pauses had already been examined. This was exploratory work without a public preregistration. All inputs are synthetic. The active-span target itself uses the same energy threshold as the proposed cue, which can favor energy-based rules. Real conversation timing, device delays and human learning remain untested.

- Zero timers tried 100, 140, 180, 220, 260, 300 and 350 ms. Quiet timers tried 8, 12, 16, 20, 24, 28 and 32 windows.
- Absolute minimums tried 0 through 180 active windows in steps of 20. Relative minimums tried 0%, 40%, 50%, 60%, 70%, 80%, 90% and 100%. Each minimum was crossed with every quiet wait.
- Training minimized twice the early count plus misses. Ties preferred fewer early signals, then less total wait inside the gap, then the listed order with minimum first. The paired fits selected 70% or 80% and 8, 12 or 20 quiet windows.
- At −44 and −36 dBFS for both takes, the original settings gave 6 / 48 / 6 and 6 / 47 / 7. Refitting with equal penalties gave 8 / 47 / 5.

Fitting all 60 proposed 70% and 20 quiet windows for a future trial. That fixed setting fired early on four of the 30 remaining street prompts. For an API that already has an alternate take, this could drive an optional hint. Keep speaking and recording controls independent of the hint. Test with new speakers and marked clause endings before letting it advance an interaction.

To try that setting, call `createCue({ reference: referenceActivity(clearSamples), percent: 70, wait: 20 })` once per line. Pass each decoded street-audio chunk to the returned function in order. It returns null while waiting, then the first cue frame. Discard the function when the line is cancelled or changed.

## Verify offline

Use Node 22.12 or later from the repository root. The [source-only tests](../tests/turn-study.test.mjs) check the saved table without downloading any WAVs.

```sh
node --test tests/turn-study.test.mjs
```

For a clean checkout, `npm ci` and `npm run site:public` restore the public release with network access. The commands below then work offline. To use an existing collection, pass its directory as the optional positional argument.

```sh
node scripts/turn-study/evaluate.mjs
node scripts/turn-study/evaluate.mjs --print
```

The first command verifies the name-sensitive SHA-256 digest of all 360 recordings, checks the 60 Pocket joins and both internal guards, and compares the fitted settings and cue frames with the [saved table](turn-study.json). The second prints a fresh table without writing files. A separate local NumPy implementation computed window energies and gaps between active blocks directly from original sample offsets. Its results agreed on all 540 primary cue decisions and the sensitivity counts. This was an implementation cross-check on the same data. The Node reproduction requires no Python packages.

Each row names a street prompt. `fold` links to its training count and settings. `clear` and `street` count complete active windows. `end` and `reply` bound the target interval. A null `reply` means only early cues were checked. The six method fields give first cue positions in consumed frames, or null if absent. In the Pune row `auto-mr-1-line-street.wav`, compare `zero180` at 28,367 with `matched` at 73,593 and the target interval from frame 69,173 through 76,890.
