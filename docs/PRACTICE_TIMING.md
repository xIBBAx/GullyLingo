# How long do you get to answer?

[Practise from memory in Mumbai](https://xibbax.github.io/GullyLingo/?scene=pocket&city=mumbai&practice=recall) · [Hear the Hindi timing comparison](https://xibbax.github.io/GullyLingo/?scene=report&listen=hi-p100-t65) · [Inspect all 60 pairs](lesson-timing.json)

One person needs to hear the exchange in quick succession. Another needs time to find the words. Two recordings played back to back give neither learner control over the pause.

## Listen first

[Try Tamil with Kannada hints in Chennai](https://xibbax.github.io/GullyLingo/?scene=pocket&city=chennai&practice=listen&hints=kn). Ravi quotes a flat fare in the first exchange. In the second he asks for extra money on top of the meter. Can you tell which offer you heard?

1. Choose **Play prompt**. The two meanings appear when the line finishes. You can also choose **Read prompt** at any time to see the line and both choices. **Meaning in** changes the language of the choices while the recording stays in Tamil.
2. Pick the meaning you heard or choose **Skip question**. Check the explanation. Try a reply before selecting **Show reply** or playing the exchange.
3. Mark **I remembered** or **Review later**. At the end, compare the number of meanings you matched with the number of replies you remembered. The first counts correct selections. The second is your own assessment.

Missed or skipped meanings return for review along with any replies you flagged. An exchange that meets both conditions appears once. [The review code](../src/listen-first.js) keeps those counts separate. You can complete this exercise by reading and use the same controls with a saved pack offline.

## Start in a language you know

You’re in Chennai. You want to ask the driver to use the meter. [Hear the request in Kannada](https://xibbax.github.io/GullyLingo/?scene=pocket&city=chennai&practice=reply&hints=kn), then try it in Tamil.

1. Press **Play both**. The first recording says what you want to say. The second gives you an example in Tamil. Both use the learner’s part of the same scene and turn.
2. Choose a longer pause or **Until I’m ready**. You can also read the Kannada line, take your time and choose **Show Tamil**. Both scripts have a Roman reading.
3. Mark the requests you’d like to repeat. Return to **Phrases** to choose another city and set **Hints in**. Try [Hindi to Marathi in Pune](https://xibbax.github.io/GullyLingo/?scene=pocket&city=pune&practice=reply&hints=hi). English offers text guidance. Choosing the city’s own language keeps the regular question and reply.

Each of ten spoken languages pairs with nine others. The six requests in each direction give 540 paired exercises. They reuse the recorded examples. The app does no live translation or pronunciation scoring in this round.

## Try the exercise

[Open the Mumbai memory round](https://xibbax.github.io/GullyLingo/?scene=pocket&city=mumbai&practice=recall) to go straight to your reply without the meaning question.

1. Choose **Play exchange**. Listen to the tea seller, then ask for one cutting chai before the example plays. The example stays hidden during your turn.
2. Compare your reply in Devanagari, Roman script and English. Mark **I remembered** or **Review later**. Different wordings can work. This is a self-check.
3. For the sugar question, choose **5 seconds** or **Until I’m ready**. The latter plays the prompt alone. **Show reply** works without audio.
4. Finish six exchanges. Repeat just the ones you chose to review. Return to **Phrases** and save the city before losing signal.

The exercise never opens a microphone. It keeps the review list in memory for the current round. Switching cities, leaving the exercise or refreshing clears that list.

## Save a city for offline practice

Each pack starts with six prompts and six replies in one language. Saving also includes the remaining recordings needed to play all three scenes in that language. Fares and stops are part of the practice dialogue.

| City | Language | City | Language |
|---|---|---|---|
| [Bengaluru](https://xibbax.github.io/GullyLingo/?scene=pocket&city=bengaluru) | Kannada | [Ahmedabad](https://xibbax.github.io/GullyLingo/?scene=pocket&city=ahmedabad) | Gujarati |
| [Mumbai](https://xibbax.github.io/GullyLingo/?scene=pocket&city=mumbai) | Hindi | [Pune](https://xibbax.github.io/GullyLingo/?scene=pocket&city=pune) | Marathi |
| [Chennai](https://xibbax.github.io/GullyLingo/?scene=pocket&city=chennai) | Tamil | [Kochi](https://xibbax.github.io/GullyLingo/?scene=pocket&city=kochi) | Malayalam |
| [Hyderabad](https://xibbax.github.io/GullyLingo/?scene=pocket&city=hyderabad) | Telugu | [Amritsar](https://xibbax.github.io/GullyLingo/?scene=pocket&city=amritsar) | Punjabi |
| [Kolkata](https://xibbax.github.io/GullyLingo/?scene=pocket&city=kolkata) | Bengali | [Bhubaneswar](https://xibbax.github.io/GullyLingo/?scene=pocket&city=bhubaneswar) | Odia |

Open a city while connected and choose **Save city pack offline**. The app shows the full audio size before the download. A complete pack contains **35 recordings**, or **41** with a different Indian language selected for hints. The six Pocket conversations download first, followed by six familiar replies if selected, then 23 more recordings for full scenes. The three scenes use nine prompts in two deliveries, nine model replies and eight spoken confirmations. When the learner asks Meera to confirm the words they heard, the app replays the learner’s question.

For [Chennai with Kannada hints](https://xibbax.github.io/GullyLingo/?scene=pocket&city=chennai&hints=kn), wait for **Saved offline (41/41 clips)**. Turn off the network, reopen the app and enable **Hear both sides** to hear a Tamil question and reply. Choose **Kannada to Tamil** for a familiar prompt instead. Switch to **Auto** to hear the driver in both Street and Textbook delivery. The videos stay online. Offline scenes use still artwork where available.

The [Pune film](https://xibbax.github.io/GullyLingo/watch/pune/) shows an earlier 18-clip pack. Those recordings still work. With version 4.4, **Add scene audio** brings an older complete pack up to date without fetching its existing files again. A second city in a language already used for hints can share those recordings.

### If a download stops

Reconnect and resume. The [download code](../src/components/pocketOffline.ts) requests up to four files at a time. It verifies each WAV by byte count and SHA-256 against the [lesson inventory](../src/lesson-integrity.json). Only missing or damaged files need downloading again. An interrupted download can leave working phrases on the device. A partial count means the full scene may still need a connection.

Open the app from its home screen or the plain [Pocket shortcut](https://xibbax.github.io/GullyLingo/?scene=pocket) while offline. It looks for the preferred city’s six complete exchanges first, then another saved city. It restores that city’s last saved hint language when all six replies are available. A link naming a city, language or exercise takes priority. If that city is incomplete, you can still read its phrases or switch to a fully saved city when one is available. Clearing browser storage can remove saved audio.

An automated test ran the local Pages build in Chromium at 390 × 844 pixels and saved all ten packs. After an offline reload, the browser decoded all 120 expected WAVs and completed both sides of all 60 exchanges. The test used 4× playback to check the controls. The timings below come from the original audio samples.

You can also save a language from the opening lesson. Once it finishes, switch straight to the auto stand or pharmacy without reopening the app. Both scenes use the saved language. If you save a pair, opening **Pocket** from the home page or the installed shortcut brings back the familiar replies even while online. A link that already specifies a language, city, exercise or hints keeps those choices.

### Check the same order offline

With Chennai saved, open **Voice Lab → Transcripts** and choose **Play order**. Listen for *Oru chinna tea kodunga*. Compare the Tamil order with the two recognizers’ shared transcript. The player uses the first customer recording already in the pack.

Changing **Saved clip** or the language at the top changes both the exercise and its link. [Open this example with Tamil speech and Kannada hints](https://xibbax.github.io/GullyLingo/?scene=lab&panel=diagnostics&speak=ta&hints=kn). A reload keeps those settings. If you choose a language without a saved recording, the text comparison still works. Return to a saved language or reconnect and choose **Play order** again.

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

Try [reversing the two voices](VOICE_ORDER.md) or [comparing four replies by ear](https://xibbax.github.io/GullyLingo/?scene=pause).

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
node --test tests/offline.test.mjs tests/pocket-recall.test.mjs tests/listen-first.test.mjs tests/pocket-hints.test.mjs tests/familiar-reply.test.mjs
~~~

For an [existing local build](../README.md#run-the-complete-public-demo), use `npm run check:pocket` to read `dist-site/voices/` offline. [The check](../scripts/check-pocket.mjs) compares the 360 recordings with the [committed report](lesson-timing.json) using a SHA-256 digest of their sorted file names and individual hashes. It reconstructs each of the 60 pairs with 350, 2,000 and 5,000 ms pauses. All 180 checks verify the gap to the nearest sample, every retained audio byte and the silence inserted between speakers. The same check runs the three timings on all 540 paired exercises, another 1,620 comparisons. These counts measure how the audio fits together. They say nothing about a learner’s fluency.

[The listening tests](../tests/listen-first.test.mjs) check that the correct meaning appears exactly once and that a missed meaning and a flagged reply share one review slot. The [offline tests](../tests/offline.test.mjs) cover pack selection and explicit links.

Built and measured by [Ibrahim Sultan](https://ibrahimsultan.com/about) for the Beta Testers track.
