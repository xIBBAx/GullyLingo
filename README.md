# Gully Lingo

<picture><source media="(prefers-color-scheme: dark)" srcset="docs/logo-light.svg"><img src="docs/logo.svg" width="150" alt="Gully Lingo, lettered in the shape of a tea kettle"></picture>

Learn to order tea, take an auto and buy medicine in ten Indian languages. **[Walk down the street](https://gullylingo.ibrahimsultan.com/)**. You don’t need an account or a microphone. The same street is also at [xibbax.github.io/GullyLingo](https://xibbax.github.io/GullyLingo/).

| Start here | In the first minute |
|---|---|
| **[Did Mohan get the bill right?](https://gullylingo.ibrahimsultan.com/?scene=bill)** | Hear one tea order. Decide if his price is right. Try it in [any of ten languages](docs/BILL_VOICES.md). |
| **[Now you order](https://gullylingo.ibrahimsultan.com/?at=order)** | Order tea from a live Mohan in your own words, in any language. Check his sum before you pay. He gets some wrong. |
| **[One word went wrong](https://gullylingo.ibrahimsultan.com/?at=meera)** | Sarvam turned a son into a daughter. Find the word before the chemist hears it. |
| **[Say anything](https://gullylingo.ibrahimsultan.com/?at=say)** | Write what you need, or say it in your language. Hear it in another one. Say it back and read what Sarvam heard. |
| **[We asked for one tea](https://gullylingo.ibrahimsultan.com/?at=heard)** | Listen to a Punjabi order for one tea. Two of Sarvam’s listening models wrote twenty-one. |
| **[What does Sarvam see?](https://gullylingo.ibrahimsultan.com/?at=sight)** | Document AI reads bills. I showed it a painting. |
| **[Watch the 1:54 demo](https://gullylingo.ibrahimsultan.com/watch/listen/)** | Pause for two questions and work out both prices. Captions in English, Hindi and Marathi. [Transcript](https://gullylingo.ibrahimsultan.com/watch/listen/#transcript-text). |

[![A tea stall in Mumbai drawn in blue ink. Mohan pours chai behind the word चाय.](public/share.png)](https://gullylingo.ibrahimsultan.com/)

I’m [Ibrahim Sultan](https://ibrahimsultan.com/). I built Gully Lingo to rehearse the next thirty seconds of a conversation. Listen for the word that changes what you owe, then try a reply. You can speak, type or tap. This is my Beta Testers entry for the Sarvam Year-End Hackathon 2026.

## Walk down the street

The home page is one street. Mohan’s stall is at the top. Scroll and you pass Ravi’s auto and Meera’s counter on the way to the station. Every stop is something you do with a different part of Sarvam. [What happens at each stop, and how it was checked](docs/STREET_WALK.md).

The page is one white sheet and the street is a drawing on it. A shader draws the painted film live in blue ink, and only the person you are talking to stays in colour. Say a line and the street takes on some colour too. Scroll and you walk through it, with near things passing faster than far ones. Twenty-one teas can be sent back one by one. When Ravi goes quiet before the price, the page goes blank for exactly as long as he does. On a slow device, or if you ask for less motion, you get the same street as finished drawings.

## What testing turned up

| I found | Hear or read it |
|---|---|
| “My son has a fever” became “my daughter has a fever” in 9 of 10 languages. Sarvam Translate has a setting for who is speaking. Leave it out and it assumes a woman, then changes the people she talks about. Send the relative’s own gender and nothing changed in 160 sentences. | [Find the word](https://gullylingo.ibrahimsultan.com/?at=meera) · [How I tested it](docs/CHEMIST_STUDY.md) |
| Mayura, the older translation model, wrote constipation for loose motions in Tamil, Telugu and Kannada. Sarvam Translate named no wrong illness in 300 sentences, so **Say anything** now uses it and checks the answer. | [Both charts](https://gullylingo.ibrahimsultan.com/?scene=report&study=chemist) · [2,420 answers](docs/chemist-study.json) |
| Sarvam 105B keeps a tea order well but adds it up less well. 26 of 385 sums were wrong, 23 of them when the cups had different sugar. Sugar is free. | [Order and check him](https://gullylingo.ibrahimsultan.com/?at=order) · [777 answers](docs/ORDER_STUDY.md) |
| “Just one tea” in Punjabi became twenty-one in 4 of 6 takes, in both Saaras and Dictate. *Bas ikk* was right every time, so the lesson teaches that. | [Hear the order](https://gullylingo.ibrahimsultan.com/?at=heard) · [18 takes](src/one-or-twenty-one.json) |
| Mohan charged ₹10 for two ₹10 teas and still passed his test. Nobody had asked the test to check the price. | [Judge the bill](https://gullylingo.ibrahimsultan.com/?scene=bill) · [Which checks ran](docs/AGENT_COVERAGE.md) |
| Ravi is silent for 459 ms in the middle of a Marathi sentence. An app that stops listening after 350 ms would miss the ₹20 he adds. | [Hear the pause](https://gullylingo.ibrahimsultan.com/?at=silence) · [All ten recordings](docs/INTERNAL_PAUSES.md) |
| Document AI answers in English if you ask for Odia as `od-IN`, the code speech and translation use. It wants `or-IN`. | [How I asked](docs/STREET_WALK.md#what-sarvam-saw) |
| Transliteration kept every sound in 58 of 100 medicine questions. When a spelling says another word, the app spells the line itself, by rule. | [The check](docs/CHEMIST_STUDY.md#spelling-it-in-english-letters) |
| The same reply can start 1.25 seconds sooner without losing a word. The wait was silence at the edge of the recording. | [Hear both](https://gullylingo.ibrahimsultan.com/?scene=report&listen=hi-p100-t65) · [44 clips](docs/LISTENING_STUDY.md) |

These are small tests with synthetic voices. Each page says how many recordings it used and what they can’t show.

## How the eleven Sarvam products fit together

React and TypeScript render five environments from 17 desktop and mobile video plates. A WebGL shader gives them depth, focus and light. The moving scenes were generated with Google Flow and Kling from my direction, then upscaled and graded. The kettle mark started as my own lettering and was redrawn with ChatGPT. Still pictures cover missing media and slow devices. The public site uses a [Cloudflare Worker](worker/README.md) with server-side credentials, rate limits and a cache. The [local Node server](server/index.mjs) provides a development alternative.

~~~mermaid
flowchart TD
  Learner["Listen, tap, type or speak"] --> Scene["Guided scene or Voice Lab"]
  Scene -->|printed reply| Example["On-device phrase check and saved reply"]
  Scene -->|speech| Input["Saaras and Dictate"]
  Input --> Language["Mayura and script detection"]
  Language --> Coach["105B and Prism"]
  Coach --> Reply["Guided scene acknowledgement"]
  Scene -->|Mohan or Ravi| Dialogue["105B Conversations or a chai receipt"]
  Scene -->|Meera| Counter["Local bill request in ten languages"]
  Dialogue --> Speech
  Reply --> Speech["Sarvam speech synthesis"]
  Scene -->|menu| Scan["Document AI and Mayura"]
  Scene -->|errand| Drill["Cowork managed agent"]
  Scene -->|study| Study["Token Factory notes and embeddings"]
  Test["Voice Agents Tests API"] -->|reviewed excerpts| Repair["Three Hindi orders and a two-check follow-up"]
  Repair -->|optional| Replay["Local recording between Mohan’s replies"]
  Studio["Content Studio export"] -->|Hindi and Tamil| Dub["Compare the original and the dub"]
  Scene --> Repair
  Scene --> Saved["Pocket audio in browser storage"]
~~~

| # | Sarvam product | Endpoint and model | What it does in Gully Lingo | Try it | Code |
|---:|---|---|---|---|---|
| 1 | **Text to Speech** *(Sarvam’s latest TTS model)* | `POST /text-to-speech` | Speaks vendor prompts in **Textbook** vs. **Street** prosody deliveries + learner examples across 3 scenes × 10 languages (360 verified WAVs) + live custom A/B bench | [Every street has a word for it](https://gullylingo.ibrahimsultan.com/?at=signs) | [server/sarvam.mjs](server/sarvam.mjs), [worker/index.mjs](worker/index.mjs) |
| 2 | **Saaras** | `POST /speech-to-text` (`saaras:v4`) | Live learner speech transcription + 30-example Transcript-vs-Intent diagnostic | [Read what it heard](https://gullylingo.ibrahimsultan.com/?scene=lab&panel=diagnostics&speak=gu) | [server/sarvam.mjs](server/sarvam.mjs), [server/check-examples.mjs](server/check-examples.mjs) |
| 3 | **Sarvam 105B** | `POST /v2/chat/completions` (`sarvam-105b`) | Checks the meaning of a typed or transcribed reply. The coach sees text and does not score pronunciation. | [Reply to Mohan](https://gullylingo.ibrahimsultan.com/?scene=chai) | [server/sarvam.mjs](server/sarvam.mjs), [worker/index.mjs](worker/index.mjs) |
| 4 | **Mayura / Sarvam Translate** | `POST /translate`, `/transliterate`, `/text-lid` | Independent home-language hints (`mayura:v1`), spoken Romanization guides, and automated script-mismatch detection (`Text-LID`) | [Say anything](https://gullylingo.ibrahimsultan.com/?at=say) | [server/sarvam.mjs](server/sarvam.mjs), [server/translate.mjs](server/translate.mjs) |
| 5 | **Sarvam Prism** | `POST /v2/systemone` (`sarvam-prism`) | Model-estimated intent probabilities (`choice`), 5-level street politeness (`score`), comprehension check (`noul`), and confidence for the submitted reply | [Reply to Mohan](https://gullylingo.ibrahimsultan.com/?scene=chai) | [server/sarvam.mjs](server/sarvam.mjs), [src/diagnostics.json](src/diagnostics.json) |
| 6 | **Dictate** | `POST /v2/dictate` (`dictate-v1`) | Scene-specific vocabulary supplies a second transcription for comparison | [Compare the two](https://gullylingo.ibrahimsultan.com/?scene=lab&panel=diagnostics&speak=gu) | [server/sarvam.mjs](server/sarvam.mjs), [src/scenes.js](src/scenes.js) |
| 7 | **Token Factory** | `POST /v2/chat/completions` (`gemma4`), `/v2/embeddings` (`embeddinggemma-2`) | Grounded regional street etiquette notes (`gemma4`) + 768-dim cosine phrase similarity (`embeddinggemma-2`) | [Say it back](https://gullylingo.ibrahimsultan.com/?at=say) | [server/sarvam.mjs](server/sarvam.mjs), [worker/index.mjs](worker/index.mjs) |
| 8 | **Document AI** | `POST /doc-ai/v1/job/parse` | Order from a saved menu, check a fare or practise reading prices from an uploaded board. Only the saved food menu supplies names for spoken orders. | [Show it a menu](https://gullylingo.ibrahimsultan.com/?scene=scanner) | [server/sarvam.mjs](server/sarvam.mjs), [src/components/MenuScannerModal.tsx](src/components/MenuScannerModal.tsx) |
| 9 | **Voice Agents** | Samvaad Tests API · `POST` suite and run, `GET` each case | Check what Mohan quoted in three simulated Hindi orders. Compare a fourth conversation using both checks from the worksheet. The browser uses reviewed dialogue and saved audio. | [Check his bill](https://gullylingo.ibrahimsultan.com/?scene=bill) | [API client](server/samvaad-tests.mjs), [two-cup tests](server/mohan-contrast.mjs), [first test](server/voice-agent.mjs), [worksheet trial](server/worksheet-trial.mjs), [evidence](docs/AGENT_COVERAGE.md) |
| 10 | **Content Studio** | Dubbing jobs, audio export | Play the original Hindi invitation and the completed Tamil audio side by side. | [Hear both versions](https://gullylingo.ibrahimsultan.com/?scene=lab&panel=dubbing&speak=hi) | [Dubbing client](server/sarvam.mjs), [export](public/practice/chai-dub-ta.wav) |
| 11 | **Cowork** | Managed Agents conversations and streamed responses | A deployed agent turns a city, language and errand into three spoken steps. Chennai and Bengaluru examples are included. | [Rehearse an errand](https://gullylingo.ibrahimsultan.com/?scene=agent&panel=city&speak=ta) | [Live route](worker/index.mjs), [practice](src/components/CityPractice.tsx) |

## Run the complete public demo

With Node.js 22.12 or newer and an internet connection, build the site with all 360 published recordings. This downloads about 41 MB of audio, verifies it against the [release fingerprints](docs/lesson-timing.json) and packages the offline app. No keys, private files or synthesis calls are required for the build.

~~~sh
npm ci
npm run site:public
npm run preview:site
~~~

Open [the Mumbai exercise](http://127.0.0.1:4173/?scene=pocket&city=mumbai&practice=recall). Use **Back to phrases** and **Save city pack offline** before disconnecting. When a connection is available, the Pages build can also reach the public Worker for live features. The memory exercise uses the recorded clips.

## Run locally (BYOK / live server mode)

Install **Node.js 22.12+** with npm, then run from the repository root:

~~~sh
npm ci
npm run build
npm start
~~~

Open **[http://127.0.0.1:4173/](http://127.0.0.1:4173/)**. Without credentials you can tap through guided practice, hear all 44 study recordings, play the Hindi and Tamil exercise and use both saved drills. The full scene library is hosted in the [public release](https://gullylingo.ibrahimsultan.com/).

For live calls, add the appropriate credentials to the ignored file `.private/.env.local` or set `SARVAM_ENV_FILE` to its absolute path. Restart `npm start`. Use your own deployed Cowork agent ID if you want custom drills. The included Voice Agents exercises and Content Studio export require no live key.

| Server environment variable | Value / notes |
|---|---|
| `SARVAM_API_KEY` | Your own Sarvam API subscription key (never exposed to browser or Vite) |
| `SARVAM_TTS_MODEL` | Compatible Sarvam speech synthesis model supporting the 10 languages, WAV, pace, and pitch |
| `SARVAM_TTS_SPEAKER` | Speaker supported by your configured speech model |
| `SARVAM_STT_MODEL` | `saaras:v4` |
| `SARVAM_LLM_MODEL` | `sarvam-105b` |
| `SARVAM_PRISM_MODEL` | Optional override (defaults to `sarvam-prism`) |
| `SARVAM_DICTATE_MODEL` | Optional override (defaults to `dictate-v1`) |
| `SARVAM_OPEN_MODEL` | Optional Token Factory override (defaults to `gemma4`) |
| `SARVAM_AGENT_MODEL` | Optional conversation model override (defaults to `sarvam-105b-conversations`) |
| `SARVAM_COWORK_AGENT_ID` | ID of a Cowork managed agent accessible to your key |
| `PUBLIC_ORIGIN` | Optional HTTPS origin for canonical/OG URLs |

## One tea or one of two?

[Start at the stall](https://gullylingo.ibrahimsultan.com/?scene=agent&tea=both). Select **Hear Mohan**. Say the phrase to yourself and tap **Dono mein cheeni kam.** Each cup costs ₹10. Pick what you owe, then play the exchange. The last voice shows how to question a price politely.

| Listen for | What changes | Bill due | Mohan said |
|---|---|---:|---:|
| [एक ही · Ek hi](https://gullylingo.ibrahimsultan.com/?scene=agent&speak=hi) | Only one tea | ₹10 | ₹10 |
| [एक में · Ek mein](https://gullylingo.ibrahimsultan.com/?scene=agent&tea=split) | Less sugar in one of two teas | ₹20 | ₹20 |
| [दोनों में · Dono mein](https://gullylingo.ibrahimsultan.com/?scene=agent&tea=both) | Less sugar in both teas | ₹20 | ₹10 |

These are three text simulations with the same [Sarvam Voice Agents vendor](docs/STREET_PRACTICE.md#what-samvaad-reported). The last test graded sweetness alone, so it passed. An independent menu check caught the wrong total. The app keeps the actual quote and adds a clearly labelled follow-up. I voiced the excerpts separately with Sarvam’s latest speech model.

**[Try your own wording](https://gullylingo.ibrahimsultan.com/?scene=agent&tea=split).** Type `ek cutting chai mein cheeni kam`. The word *mein* (in) keeps two teas and changes the sugar in just one. If the app needs more detail, select **Compare spoken replies**. You can listen to all three examples before choosing one or rewriting your reply. The text stays on your device.

I [tested the local checker](docs/TEA_REPLIES.md) on unfamiliar written phrases. The original recognised 4 of 51 complete orders. The first revision recognised 24. Both asked for clarification on all 17 ambiguous or incompatible requests. These are synthetic examples. The [full table](docs/tea-replies.json) includes the misses and the five exclusions.

[Reproduce the comparison](docs/AGENT_COVERAGE.md) with `npm run check:coverage`. Across the three simulations Samvaad returned grades for **three of five requested checks**. Two requested checks in the first conversation had no grade. The last conversation never requested a price check. Those are different gaps, and each calls for a different fix.

**[Try the listening worksheet](https://gullylingo.ibrahimsultan.com/mohan/)** in English and Hindi. Enter the price you heard separately from the price you worked out. Check your answers on this device or print a copy. [See the test cases and audio](docs/MOHAN_HANDOUT.md).

Open **Show answer key** and expand **For teachers**. Try checking only the sugar request in B and C, then add the price. The worksheet compares the two replies locally. You can download a new, unrun Case C test draft with the checks you chose.

**[See both checks run](https://gullylingo.ibrahimsultan.com/mohan/#retest)**. I used that draft in a fresh conversation with the same agent. This time Mohan confirmed less sugar in both cups and quoted ₹20. [Both checks passed](docs/AGENT_COVERAGE.md#the-two-check-follow-up). The dialogue changed too, so we can’t credit the extra check for the different answer.

## Can the right price depend on one word?

“Bas ek cup, meetha kam rakhiyo” asks for just **one** tea with less sugar. Sarvam Prism picked two with 0.867 confidence. I checked because [a rule that ignored the transcript could match all 40 targets](docs/PRISM_CONTROL.md) in my earlier study.

I kept the scene fixed and changed only the request. Prism recognised 11 of 12 complete orders and asked for clarification on three of four other replies. The local checker recognised nine and asked again on all four. These are 16 synthetic texts, already seen during local development. [See every disagreement, the original choices and the offline scoring command](docs/TEA_INTENTS.md).

## Which ride costs less?

**[Compare two fares in Marathi](https://gullylingo.ibrahimsultan.com/?scene=turn&check=offers&speak=mr)** or [try Tamil with Kannada hints](https://gullylingo.ibrahimsultan.com/?scene=turn&check=offers&speak=ta&hints=kn). Play both offers and choose the cheaper ride. **Read both** lets you work from the script and its romanisation. After your pick, change the meter reading. Can you make the prices match?

Ravi quotes one flat price and one amount on top of the meter. The order of the two recordings and the opening meter reading vary independently. Your first answer stays put while you explore the arithmetic. [The tests](tests/fare-offers.test.mjs) check both orders, the break-even price and the recordings in all ten city packs. These are practice prices.

**[Did Ravi agree?](https://gullylingo.ibrahimsultan.com/?scene=turn&check=deal&speak=hi&meter=120)** The passenger asks to go by the meter. Listen to the last line, pick the agreement, then switch just that line. Did the passenger get a ride? The [two endings](docs/FARE_ENDINGS.md) take the same time to play in each language, so the player’s duration can’t give it away.

Missed the number in a long sentence? After comparing fares, choose **Hear ₹20** or **Hear ₹150**. The app replays the price in the original offer. In Kannada the short clip keeps *extra*, the word that changes the bill. [See the timing checks](docs/FARE_ENDINGS.md#finding-the-price-inside-a-longer-sentence) for all 40 recordings.

## Has the driver finished?

**[Choose when to answer Ravi](https://gullylingo.ibrahimsultan.com/?scene=turn&speak=mr).** Tap **Listen to Ravi** and tap again when you’d answer. Play your timing back with both voices. Did your reply cover up the price? **Hear both timings** compares the same recordings in one tap. **Read instead** lets you choose a place in the transcript at your own pace.

**Try your own voice.** After Ravi finishes, choose **Use my voice** and **Record my reply**. Say your line once. Listen to that same line at two different moments in the conversation. The [local mixer](docs/TURN_CUTOFF.md#replay-your-own-reply) places the first clear sound at each point. It works with a saved city pack offline. The app clears the recording when you leave the exercise or hide the tab.

Why make this a lesson? In [60 recorded Pocket exchanges](docs/TURN_CUTOFF.md), I compared the longest qualifying pause inside each line with the pause between speakers. A timer that counted only zero samples could find the switch without cutting the first line in at most **26 of 60** pairs with one fixed setting. Try 180 ms and 350 ms in **Can a timer find your turn?** This tests one rule on a specific set of synthetic recordings. It says nothing about recognition accuracy on a live call.

[Watch the 33-second film](https://gullylingo.ibrahimsultan.com/watch/fare/) or [listen to Ravi in Marathi](https://gullylingo.ibrahimsultan.com/?scene=fare&speak=mr). He says *Traffic khoop aahe* (“Traffic is heavy”) and pauses. Has he quoted a price yet? Hear the full sentence, then replay the last part. **वीस** (*vees*) means twenty. **जादा** (*jaada*) is the reason you’d pay it on top of the meter fare.

Choose **Practise with Ravi** and try the reply in the two-second gap. The screen follows the recording and cues you after the price. You can switch between ten languages and use another language for hints. [Try Kannada with Hindi hints](https://gullylingo.ibrahimsultan.com/?scene=fare&speak=kn&hints=hi).

In the Marathi recording, the silence inside Ravi’s sentence lasts **459 ms**. In the Kannada recording it lasts **175 ms**. [Five of these ten recordings](docs/INTERNAL_PAUSES.md) contain at least 350 ms of uninterrupted digital silence before the amount. Stopping on that much silence could lose the fare. Gully Lingo uses the measured end of the request. These timings describe individual clips.

I also tested a [cue that listens as the sentence plays](docs/TURN_STUDY.md). Can a different recording of the same line help a timer wait? Across 27 fits that held out both script and scene, the cue landed in 49 of 60 prepared gaps. A quiet timer alone reached 26. The new cue still fired early five times and missed six gaps. The app therefore keeps the known timing and plays the whole prompt, including its quiet tail.

## Which line keeps *aapo*?

[Hear a Gujarati tea order](https://gullylingo.ibrahimsultan.com/?scene=lab&panel=diagnostics&speak=gu). A customer says *Ek cutting cha aapo*. Saaras wrote “एक कटिंग चापो।” (*chaapo*). Dictate, given tea-stall vocabulary, wrote “એક કટિંગ ચા આપો.” (*cha aapo*). Which one keeps the polite ending separate?

The 105B coach understood the Saaras version as a tea order. Prism estimated first-try understanding at 32.4% for that transcript and 94.7% for the original Gujarati. These are model estimates for two texts. [See the saved comparison](BENCHMARK.md#3-when-the-gujarati-script-changed) or switch between ten recordings in **Transcripts**.

To try this offline, [save a city in Pocket](docs/PRACTICE_TIMING.md#save-a-city-for-offline-practice) and open **Voice Lab → Transcripts**. A saved Chennai lesson opens the Tamil order. **Saved clip** changes the practice language and the link together. You can switch to **Time your reply** in the same language.

## Short films

Each film has chapter links, selectable captions and a transcript. The videos load when you choose to play them.

| Film | What to listen for |
|---|---|
| [What did you hear?](https://gullylingo.ibrahimsultan.com/watch/listen/) · 1m 54s | Pause to check a tea bill and a meter fare before the answers appear. English, Hindi and Marathi captions. |
| [Gully Lingo in one minute](https://gullylingo.ibrahimsultan.com/watch/) | A changed order, a pause and an offline Kannada lesson |
| [Check the Bill](https://gullylingo.ibrahimsultan.com/watch/bill/) · 37s | Two Hindi orders with different sugar preferences and the same price due |
| [Can you hear aapo?](https://gullylingo.ibrahimsultan.com/watch/aapo/) · 32s | Two transcripts of one Gujarati order. Can you hear the polite ending and say it back? |
| [Your Turn](https://gullylingo.ibrahimsultan.com/watch/turn/) · 29s | The same reply twice. Does it drown out the price? |
| [Your Voice](https://gullylingo.ibrahimsultan.com/watch/reply/) · 45s | A simulated mic shows how you can time a reply, hear it twice and discard it. English and Marathi captions. |
| [The Fare](https://gullylingo.ibrahimsultan.com/watch/fare/) · 33s | A Marathi phrase that changes what you pay |
| [Tea in Pune](https://gullylingo.ibrahimsultan.com/watch/pune/) · 39s | Hear the order in Hindi, then try it in Marathi |
| [One Small Tea](https://gullylingo.ibrahimsultan.com/watch/order/) · 26s | Swap the Punjabi and Odia voices to hear the wait change |

## More ways to practise

**[Change the order in Hindi](https://gullylingo.ibrahimsultan.com/?scene=agent&speak=hi).** Listen to Mohan. Type `cheeni kam` for less sugar, then `ek hi` for just one. The order changes and the sugar preference stays. Pick the new bill. You can also give the two details in reverse order.

**[Hear yourself in the exchange](docs/STREET_PRACTICE.md#take-the-customers-part).** Once you get to ₹10, select **Play the exchange**. Then **Record my line** and say “Ek hi kar dijiye, cheeni kam.” Select **Play with my voice** to hear your line between Mohan’s question and his confirmation. This optional recording stays in the browser. You can delete it at any time.

**[Ask for the meter in Tamil](https://gullylingo.ibrahimsultan.com/?scene=pocket&city=chennai&practice=reply&hints=kn).** You know what you’d say in Kannada. Select **Play both** to hear it. Use the pause to try it in Tamil, then compare your answer with the recording. Take as long as you need with **Until I’m ready**. You can [save both voices](docs/PRACTICE_TIMING.md#start-in-a-language-you-know) before the ride.

**[Catch a change in the fare](https://gullylingo.ibrahimsultan.com/?scene=pocket&city=chennai&practice=listen&hints=kn)**. Choose **Play prompt** or **Read prompt**. Is Ravi offering a flat ₹150 or asking for ₹20 on top of the meter? Hear Tamil and pick the meaning in Kannada, English or one of nine other Indian languages. Then try replying before you hear the example. Missed meanings and replies you mark for review return once each.

**[What if you swap the voices?](https://gullylingo.ibrahimsultan.com/?scene=report&study=order)** Play Punjabi then Odia. Swap them and try again. The wait drops from 1,208 to 150 ms without changing either recording. [Test your ear](https://gullylingo.ibrahimsultan.com/?scene=pause) on four orders, or choose **Read timings** for the silent version. [Reproduce both experiments](docs/VOICE_ORDER.md).

**[Hear a pause disappear](https://gullylingo.ibrahimsultan.com/?scene=report&listen=hi-p100-t65)**. Choose **Play original**, then **Shorter pause**. The same reply starts 1,246 ms sooner. Now [try answering in two seconds](https://gullylingo.ibrahimsultan.com/?scene=pocket&city=mumbai&practice=recall). Choose **5 seconds** or **Until I’m ready** if you need more time.

[Check Mohan’s simulations](docs/STREET_PRACTICE.md#sarvam-voice-agents) · [Listen to the study](docs/LISTENING_STUDY.md) · [44-clip study data](src/field-study.json) · [Speech measurements](BENCHMARK.md) · [How the street films are made](docs/VIDEO_PLATES_WORKFLOW.md)

## What works where

- **Three scenes** cover a [Mumbai chai stall](https://gullylingo.ibrahimsultan.com/), [Bengaluru auto stand](https://gullylingo.ibrahimsultan.com/?scene=auto&speak=kn) and [fictional pharmacy](https://gullylingo.ibrahimsultan.com/?scene=pharmacy). They are speaking exercises. Prices and prescriptions are fictional. Ask a qualified professional for medical advice.
- **Ten spoken languages** are Hindi, Marathi, Tamil, Kannada, Telugu, Malayalam, Bengali, Gujarati, Punjabi and Odia. Choose hints independently. Reply options show the local script, a Roman reading and the same request in your chosen hint language. An exact typed match for that hint is checked locally and counts for meaning. You can listen to the target example and try again.
- **Online** features include live speech feedback, open dialogue with Mohan and Ravi, custom speech, uploaded menus and new city drills. **Use this reply** checks the printed example on your device. When live coaching is on, voice and free-text replies go to the Worker and relevant Sarvam services, with the exact hint exception above. Photos are re-encoded on the device before upload. PDF files retain their metadata. Keep private information out of both. Limits apply.
- **Offline** practice covers [ten cities](docs/PRACTICE_TIMING.md#save-a-city-for-offline-practice). Save a city in [Pocket](https://gullylingo.ibrahimsultan.com/?scene=pocket) for six exchanges and all three scenes. Each pack includes 35 recordings, or 41 if you choose another Indian language under **Hints in**. That gives you 90 directions between ten languages. The app also tries to save one optional ride ending. It counts separately from the core recordings. Saved packs reopen without a connection. Videos stay online.
- **[Rehearse a Chennai errand](https://gullylingo.ibrahimsultan.com/?scene=agent&panel=city&speak=ta)** with three saved Cowork lines, or open the custom planner for your own situation. In **[Dubbing](https://gullylingo.ibrahimsultan.com/?scene=lab&panel=dubbing&speak=hi)**, select **Hear Hindi** and **Hear Tamil dub** to compare the original recording with the completed Content Studio export.
- **Street practice** and Dubbing can save 13 short audio clips (2.4 MB) on a visit. The worksheet saves seven of them (1.25 MB). Data Saver stops automatic downloads. Select **Save audio for all three cases** to include the four missing turns, even with Data Saver on. Wait for confirmation that all 11 clips are ready. Saving needs a service worker and enough local storage. Typed order checks and [Meera’s receipts](docs/STREET_PRACTICE.md#ask-meera-for-a-bill) run on the device.
- **Listen first** checks meaning against the written lesson. **Practise from memory** lets you judge your own replies. Both work in all ten saved packs. Scores last for the round. The app makes no judgement about pronunciation. [How the timing works](docs/PRACTICE_TIMING.md#how-the-pause-works).
- **Speech repair** lets the learner see the exact words the coach received. If the transcriptions differ, choose one or edit it before submitting the correction. Saved-phrase checks display no invented transcript or confidence score.

[Watch a 15-second Hindi voice comparison](https://gullylingo.ibrahimsultan.com/practice/voice-lab-hindi.mp4) · [Read the transcript and method](docs/VOICE_LAB_DEMO.md)

## What the speech study changed

[Hear the same reply arrive 1.25 seconds sooner](https://gullylingo.ibrahimsultan.com/?scene=report&listen=hi-p100-t65). Choose **Play original**, then **Shorter pause**. The second replay keeps every sample between the first and last active windows, including internal pauses. Only a long quiet edge changes. The reply is identical.

[Listen to the Bengali recording](https://gullylingo.ibrahimsultan.com/?scene=report&listen=bn-codemix) before reading what the recognisers returned. All 44 synthetic recordings are available on demand. You can [verify the original WAVs](docs/LISTENING_STUDY.md#reproduce-the-check) without a key.

- **Timing.** Twenty longer prompts averaged 4.0% padding around the active speech span. The six short Hindi takes ranged from 10.9% to 58.3%. One 2,378 ms clip contained only 992 ms between the first and last active windows. The app separates duration from this speech span.
- **In the app.** I checked another 360 lesson recordings. Across the 60 Pocket exchanges, the gap between voices ranged from 84 to 1,412 ms. The [recall exercise](https://gullylingo.ibrahimsultan.com/?scene=pocket&city=hyderabad&practice=recall) lets learners set the pause. [180 replay checks](docs/lesson-timing.json) verify that the speech stays intact.
- **Reused recordings.** Of 540 bilingual joins, 18 exceeded a 350 ms wait. Nine started with the same Punjabi line and nine ended with the same Telugu line. Those are two recurring edges. The [full check](docs/VOICE_ORDER.md#how-much-comes-from-reusing-a-recording) counts each removed sample once and tests three thresholds.
- **Code-switching.** [Leave one language out](https://gullylingo.ibrahimsultan.com/?scene=report&compare=ml-saaras). With all ten pairs, mixed prompts led by 1.58 points on Prism’s estimate of first-try understanding after Saaras. Without Malayalam the gap fell to −0.23 points. A single pair reverses the result. Each prompt was synthesised once, so these scores cannot establish how listeners would respond.
- **Repair.** In the mixed Bengali sample, Saaras returned a Latin-script transcript containing “Sugar Comb”. Dictate used Bengali script, but still needed review. The app shows both versions and lets the learner fix either one.
- **Translation.** Some meter requests came back as references to the metro. The lesson keeps its own English meaning beside the translation.
- **Odia.** Speech and translation use the language code `od-IN`. Dictate uses `or-IN`.

### What one live turn looked like

On 26 December I fed the Hindi example “एक कटिंग चाय प्लीज़।” into Chromium through a simulated microphone. Both live recognizers returned the same phrase. The earlier free-form acknowledgement added a sugar preference before the customer had chosen one. The [guided branch](src/vendor-dialogue.js) now takes its response from the current scene after the coach accepts the reply. Mohan said “जी, एक कटिंग।” The next turn asks about sugar.

That request took 3,711 ms from the browser, including 2,859 ms at the deployed Worker. The coach result was cached. These figures describe one synthetic test. Accent coverage, background noise and real-world comprehension need separate testing.

[Production performance and accessibility checks](docs/RELEASE_CHECKS.md) include individual lab runs and the test conditions.

### Earlier API samples (local Windows development machine, Dec 25–26, 2026)

| Product / Route | Observed Round-Trip Latency |
|---|---|
| Sarvam's latest TTS model (`/text-to-speech`, uncached / disk cache hit) | `621–1,314 ms` / `6 ms` |
| Saaras (`/speech-to-text`, 30-example median / WebM Opus) | `126.5 ms` / `415 ms` |
| Sarvam 105B (`/v2/chat/completions`, 30-example median) | `250 ms` |
| Sarvam Prism (`/v2/systemone`, calibrated 3-question forward pass) | `53–575 ms` (0 output tokens) |
| Dictate (`/v2/dictate`, 1.8–2.3 s WAV with custom vocabulary) | `596–610 ms` |
| Mayura (`/transliterate` & `/text-lid`) | `882–1,005 ms` |
| Token Factory (`gemma4` etiquette / `embeddinggemma-2` 768-dim) | `400 ms` |
| Six earlier vendor replies (`sarvam-105b-conversations`, before the guided counter) | `103–177 ms` |
| Document AI (`/doc-ai/v1/job/parse`, submit + poll + results) | `2,517–2,593 ms` |
| Cowork / Managed Agents (`sarvamclaw /v1/responses`, 3-step Bengaluru Kannada drill) | `~4,000 ms` (cached: `1 ms`) |

## Verification and release

[Release evidence](docs/RELEASE_CHECKS.md) covers browser widths, offline audio and performance. [The listening study](docs/LISTENING_STUDY.md) separates waveform measurements from model estimates.

For local development, `npm test`, `npm run typecheck` and `npm run build` need no paid calls. The release commands below have different prerequisites. The local release command `npm run site` expects the 360 render files in `.private/release-audio/`. Generating missing audio or study material with `npm run voices` or `npm run field-study` uses your Sarvam account and may consume credits.

~~~sh
npm test            # Runs all local automated unit, server & Cloudflare Worker tests (0 paid calls)
npm run check:bill  # Plays Mohan’s three orders in the browser, with and without sound
npm run check:walk  # Uses every stop on the street, by eye and by keyboard (needs Python Playwright)
npm run check:agent # Verifies the three orders, saved recordings, grades and independent bills
npm run check:study # Checks the 44 synthetic study clips and four saved replies offline
npm run check:pocket # Checks 360 files and 1,800 timed replays in dist-site
npm run check:order  # Reverses the two tea requests and recovers the original audio
npm run check:pause  # Checks every listening schedule and transcript
npm run check:inside # After a site build, checks internal pauses, 20 fare excerpts and 60 joins
npm run check:turn  # Compares 70 mixes and ten double takes with the original recordings
npm run check:cue   # Reproduces six cue rules on 90 recorded prompts
npm run check:coverage # Shows which of seven checks in four agent conversations received a verdict
node scripts/prism-control.mjs # Compares the 40 intent decisions with two rules that ignore the words
node scripts/tea-intents.mjs --score docs/tea-intent-answers.json # Rescores a single scene with 16 different replies
npm run check:integrity # Checks local WAVs against the client inventory
npm run benchmark   # Prints PCM clip duration & -40 dBFS active span for local Hindi clips
npm run field-study # Private collection with your own keys. May use credits.
npm run build       # Builds the Node server frontend bundle (dist/)
npm run build:worker # Bundles the zero-dependency Cloudflare Worker proxy (dist-worker/worker.mjs)
npm run site        # Builds the zero-key GitHub Pages release (dist-site/) with all 360 verified WAVs
~~~

## Craft and accessibility

[Project page](https://ibrahimsultan.com/projects/gullylingo) · [Earlier 28-second game tour](https://x.com/Ibrahimsultan__/status/2136692497296613812)

The type is [Anek](https://github.com/EkType/Anek) by Ek Type in Mumbai, one design drawn for Latin and every script here. The dropdowns, ticks and arrows are drawn with one pen, in the blue that marks the learner’s own words. [Design notes](DESIGN.md).

Keyboard controls, text alternatives, native dialogs, a button that holds the picture still and practice without a microphone support different ways to play. [How the paintings and films were made](docs/VIDEO_PLATES_WORKFLOW.md). Third-party notices cover [Anek](licenses/Anek-OFL.txt), [React](licenses/React-MIT.txt) and [Lenis](licenses/Lenis-MIT.txt), which makes the scrolling calm. The depth maps were made with [Depth Anything V2 Small](https://github.com/DepthAnything/Depth-Anything-V2) (Apache 2.0). The model itself is not part of this app.

Built solo with AI coding assistance by **[Ibrahim Sultan](https://ibrahimsultan.com/)** · [GitHub](https://github.com/xIBBAx) · [LinkedIn](https://www.linkedin.com/in/-ibrahim-sultan/) · [X](https://x.com/Ibrahimsultan__)
