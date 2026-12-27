# Has the driver named a price?

**[Choose when to answer Ravi](https://xibbax.github.io/GullyLingo/?scene=turn&speak=mr).** Mark a place in the recording, then hear the reply start there. Or choose **Hear both timings** to compare speaking in the pause with waiting for the price. [See the playback method and the separate 60-pair timer test](TURN_CUTOFF.md).

[Try the exercise](https://xibbax.github.io/GullyLingo/?scene=fare&speak=mr) · [Watch the 33-second Marathi film](https://xibbax.github.io/GullyLingo/watch/fare/) · [Compare Kannada with Hindi hints](https://xibbax.github.io/GullyLingo/?scene=fare&speak=kn&hints=hi)

Listen to the [Marathi driver](https://xibbax.github.io/GullyLingo/voices/auto-mr-1-line-street.wav) in Pune’s fourth Pocket exchange. After **ट्रॅफिक खूप आहे** (*Traffic khoop aahe*, “Traffic is heavy”), the recording contains 459 ms of digital silence. The price comes next. **मीटरवर वीस रुपये जादा द्या** (*Metervar vees rupaye jaada dya*) means “Pay ₹20 extra on the meter.” Listen for *vees*, twenty.

A hypothetical rule that stops after 350 ms of zeros here would miss the surcharge. [Pocket](../src/components/PocketRecall.tsx) follows the audio clock to the measured end of the prompt. The separate [voice recorder](../src/local-take.js) lets learners finish a take themselves and limits capture to eight seconds. Neither uses this silence rule.

## Try it in your language

At the auto stand choose **Catch the fare after Ravi’s pause**. Play the opening using the speaker next to Ravi’s words. Select **No price yet**. Play the full request, then choose **Replay the last part**. Look for the word for twenty and the phrase that makes it an extra charge. **Practise with Ravi** leaves two seconds to begin your reply. The app plays one example after the gap. No microphone is needed.

| Language | Twenty | Listen for |
|---|---|---|
| [Hindi](https://xibbax.github.io/GullyLingo/?scene=fare&speak=hi) | बीस · bees | meter ke upar |
| [Marathi](https://xibbax.github.io/GullyLingo/?scene=fare&speak=mr) | वीस · vees | metervar … jaada |
| [Tamil](https://xibbax.github.io/GullyLingo/?scene=fare&speak=ta) | இருபது · irubadhu | meter mela |
| [Kannada](https://xibbax.github.io/GullyLingo/?scene=fare&speak=kn) | ಇಪ್ಪತ್ತು · ippattu | meter mele … extra |
| [Telugu](https://xibbax.github.io/GullyLingo/?scene=fare&speak=te) | ఇరవై · iravai | meter meeda … extra |
| [Malayalam](https://xibbax.github.io/GullyLingo/?scene=fare&speak=ml) | ഇരുപത് · irupathu | meterinu mukalil |
| [Bengali](https://xibbax.github.io/GullyLingo/?scene=fare&speak=bn) | কুড়ি · kuri | meterer opor |
| [Gujarati](https://xibbax.github.io/GullyLingo/?scene=fare&speak=gu) | વીસ · vees | meter upar |
| [Punjabi](https://xibbax.github.io/GullyLingo/?scene=fare&speak=pa) | ਵੀਹ · veeh | meter ton uppar |
| [Odia](https://xibbax.github.io/GullyLingo/?scene=fare&speak=od) | କୋଡ଼ିଏ · kodie | meter upare … adhika |

Ravi says “twenty extra” in Kannada. The currency is implicit. The text follows the lesson’s Roman spelling, which can sound different when spoken quickly. The prices belong to a fictional practice dialogue.

For offline audio, open **Get the offline pack** and save all three scenes in the chosen city. A complete city includes both originals even if the fare dialogue is outside its six quick exchanges. [The player](../src/components/FarePractice.tsx) checks each file against the lesson inventory and builds the two excerpts locally.

## Two kinds of excerpt

The [fare recordings](../src/internal-pause.js) all contain an internal pause longer than 100 ms. Five reach 350 ms and the preview ends there. For the other five, the preview plays to the end of the shorter pause. Those five illustrate a phrase break only. Each second excerpt starts 100 ms before the pause ends. No speech is sped up or faded.

| First excerpt ends at | Recording and pause length in ms, rounded |
|---|---|
| 350 ms of silence | Hindi 511, Marathi 459, Malayalam 436, Bengali 384, Odia 356 |
| End of a shorter pause | Tamil 263, Punjabi 253, Gujarati 229, Kannada 175, Telugu 145 |

## What we measured

[The check](../scripts/check-internal-pauses.mjs) finds the longest uninterrupted run of zero samples with at least 20 complete active windows on each side. Windows contain 221 frames at 22,050 Hz and count at −40 dBFS RMS or above. They can be separated.

- **148 of 360** synthetic clips contain such a run lasting at least 350 ms. That covers 131 of 270 distinct written lines.
- **23 of 60** Pocket prompts meet that same threshold. In **28 of 60**, the internal run exceeds the uninterrupted zeros at the actual speaker change. The 350 ms between active spans can include faint sound. Requiring 50 active windows on each side reduces the latter count to 17.

In Pune, the internal run spans frames 24,398 to 34,515 (end excluded). The [preview](../src/internal-pause.js) ends after the first 7,718 consecutive zeros at frame 32,116. The clause starts at 32,310 with 100 ms of the original silence. Both keep the original samples. Pocket marks the turn at 69,173 and the reply at 76,891. Only 5,600 consecutive frames at the join are zero.

Run `npm run check:inside` against a local build or `npm run check:inside -- path/to/voices` offline. The check verifies the [inventory](lesson-timing.json), all ten original fare WAV digests, twenty excerpt sample ranges and 60 joins. The [tests](../tests/internal-pause.test.mjs) also check real recordings when `dist-site/voices` exists or `LESSON_VOICES_DIR` points to them.

A useful follow-up is to compare a speech system’s turn-end timestamps with the words after each pause. These counts do not measure human interruptions or live detection errors.
