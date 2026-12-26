# How long do you get to answer?

[Practise from memory in Mumbai](https://xibbax.github.io/GullyLingo/?scene=pocket&city=mumbai&practice=recall) · [Hear the Hindi timing comparison](https://xibbax.github.io/GullyLingo/?scene=report&listen=hi-p100-t65) · [Inspect all 60 pairs](lesson-timing.json)

One person needs to hear the exchange in quick succession. Another needs time to find the words. Two recordings played back to back give neither learner control over the pause.

## Try the exercise

1. Choose **Play exchange**. Listen to the tea seller, then ask for one cutting chai before the example plays. The example stays hidden during your turn.
2. Compare your reply in Devanagari, Roman script and English. Mark **I remembered** or **Review later**. Different wordings can work. This is a self-check.
3. For the sugar question, choose **5 seconds** or **Until I’m ready**. The latter plays the prompt alone. **Show reply** works without audio.
4. Finish six exchanges. Repeat just the ones you chose to review. Return to **Phrases** and save the city before losing signal.

The exercise never opens a microphone. It keeps the review list in memory for the current round. Switching cities, leaving the exercise or refreshing clears that list.

## Save a city for offline practice

Each pack has six prompts and six replies in one language. Fares and stops are part of the practice dialogue.

| City | Language | City | Language |
|---|---|---|---|
| [Bengaluru](https://xibbax.github.io/GullyLingo/?scene=pocket&city=bengaluru) | Kannada | [Ahmedabad](https://xibbax.github.io/GullyLingo/?scene=pocket&city=ahmedabad) | Gujarati |
| [Mumbai](https://xibbax.github.io/GullyLingo/?scene=pocket&city=mumbai) | Hindi | [Pune](https://xibbax.github.io/GullyLingo/?scene=pocket&city=pune) | Marathi |
| [Chennai](https://xibbax.github.io/GullyLingo/?scene=pocket&city=chennai) | Tamil | [Kochi](https://xibbax.github.io/GullyLingo/?scene=pocket&city=kochi) | Malayalam |
| [Hyderabad](https://xibbax.github.io/GullyLingo/?scene=pocket&city=hyderabad) | Telugu | [Amritsar](https://xibbax.github.io/GullyLingo/?scene=pocket&city=amritsar) | Punjabi |
| [Kolkata](https://xibbax.github.io/GullyLingo/?scene=pocket&city=kolkata) | Bengali | [Bhubaneswar](https://xibbax.github.io/GullyLingo/?scene=pocket&city=bhubaneswar) | Odia |

Open a city while connected. Choose **Save city pack offline** and wait for **12/12**. Turn off the network, reload the page, enable **Hear both sides** and play each exchange. You should hear the question followed by the reply.

An automated test ran the local Pages build in Chromium at 390 × 844 pixels and saved all ten packs. After an offline reload, the browser decoded all 120 expected WAVs and completed both sides of all 60 exchanges. The test used 4× playback to check the controls. The timings below come from the original audio samples.

## From a speech finding to a working change

The [44-clip study](LISTENING_STUDY.md) found long quiet edges on short synthetic questions. I checked for the same pattern in a separate set of 360 lesson clips from Sarvam’s latest TTS model. Each of the three scenes has three turns, ten languages and four recordings per turn. No new synthesis was needed.

| Measurement | Result |
|---|---:|
| Distinct lesson recordings | 360 |
| Clips with at least one edge eligible for shortening | 27 |
| Chai stall / auto stand / pharmacy | 26 / 0 / 1 |
| Total eligible audio across the library | 564,992 samples, about 25.62 seconds |
| Pocket prompt and reply pairs | 60 |
| Gap between active spans if joined as recorded | 84 to 1,412 ms |
| Pairs with a gap over 350 ms | 12 |
| Replays checked at three pauses per pair | 180 |

The 25.62 seconds describe the whole library. Each exercise uses just two recordings. For example, the Mumbai sugar exchange has a 983 ms gap when its files are joined. The Hyderabad tea order has a 1,412 ms gap. These figures exclude loading and playback startup. They describe these particular recordings and say nothing about how quickly a person can answer.

## How the pause works

[The mixer](../src/study-audio.js) reads mono 16-bit PCM at 22,050 samples per second. An active span starts with the first 10 ms window whose RMS reaches −40 dBFS and ends after the last such window. This is a signal measurement. A breath or background noise can cross the threshold.

- A short gap gets zero-valued samples between the files. No part of either clip is sped up.
- To shorten a long gap, each candidate edge must be at least 250 ms long. The mixer leaves 120 ms next to the active span and rejects a proposed cut if even one sample peaks above −48 dBFS. It cuts only the necessary amount, first from the end of the question and then, if necessary, from the start of the reply.
- If the requested pause is shorter than the protected audio, the protected audio wins. No original file is overwritten. Pauses inside each utterance stay intact.
- Playback uses one WAV in memory. The audio clock controls when the text is revealed. A browser can paint the text a little late. It cannot add a network delay between the voices.

0.35, 2 and 5 seconds are practice choices. There is no claim that one is universally natural or improves retention. The untimed option leaves the decision to the learner.

## Reproduce the result

From a clean checkout with Node.js 22.12 or newer, this check reads about 41 MB of public WAVs. It requires no API key or paid speech calls.

~~~sh
npm run check:pocket -- --public
node --test tests/offline.test.mjs tests/pocket-recall.test.mjs
~~~

For an [existing local build](../README.md#run-the-complete-public-demo), use `npm run check:pocket` to read `dist-site/voices/` offline. [The check](../scripts/check-pocket.mjs) compares the 360 recordings with the [committed report](lesson-timing.json) using a SHA-256 digest of their sorted file names and individual hashes. It reconstructs each of the 60 pairs with 350, 2,000 and 5,000 ms pauses. All 180 checks verify the gap to the nearest sample, every retained audio byte and the silence inserted between speakers.

Built and measured by [Ibrahim Sultan](https://ibrahimsultan.com/about) for the Beta Testers track.
