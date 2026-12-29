# Release checks

From 26 to 29 December 2026 in Mumbai I checked [the public app](https://xibbax.github.io/GullyLingo/) from a browser without a signed-in session. These are engineering checks. They measure loading, keyboard and screen layout behaviour, code paths and recorded sound. They do not establish how well people learn or how a particular phone will perform.

## One pen in 7.0

The street used to be a silver film with sheets of paper lying on it. Now it is one white sheet and a drawing. A shader draws the painted film live in blue ink, and only the person you talk to stays in colour. The words come first: they ask for blank paper, and the pen stops where they begin.

| Promise | Kept by |
| --- | --- |
| Every word can be read, at every size | `check-screens.py` reads the real pixels on 23 screens at seven sizes, `check-walk.py` at every stop before and after each tap, `check-layout.py` in all ten languages and at 200% text |
| No word lies on a face | On a wide page each place is set by hand and a test keeps the words off it. On any other page the painting is fitted into the paper the words leave free, from the hair to the hands. `tests/walk.test.mjs` tries the sizes |
| Nothing moves when an answer appears | `check-bill.py` measures the page before and after, down to 320 pixels |
| The street and all its lessons open without a connection | `check-offline.py` reloads them with the server switched off |
| There is one list of films | `src/stage/moods.js`. The app, the tests and the packaging read the same one, so none can ask for a film that does not exist |
| Effects need a reason | I took out the trail behind the pointer, the splash under a click, the tilt, the shaking rings and the nodding arrows. What still moves is the walk, the pen and the voice |

Six things I only found by looking at the pages with a real graphics card. The blank paper around Ravi’s voice wiped out the finger he points with. On a low laptop window the word चाय was cut by the edge of its own drawing. At the station the word stood behind the traveller’s face, because I had measured the box of the title and not its letters. When Document AI looked closer on a phone, the title covered Mohan’s forehead. The first scroll stopped for a tenth of a second, because the browser unpacked the next painting in the middle of it. Paintings are now unpacked beside the page, and at 1920 by 1080 no frame took longer than 34 milliseconds. And two films still had a stamp from the picture generator in one corner. I painted over it with the original paintings.

I have not tested 7.0 on a real phone, an iPhone or a Mac.

## Two words in 6.4

The name is written the way it is said: Gully Lingo. The tab, the link previews, every page, the captions and the documents use two words, and the kettle has more room between its two rows. Addresses, file names and saved progress keep the old spelling, so no link breaks and nobody loses a saved city pack.

## A Mohan you can talk to in 6.3

Until now Mohan only knew his script. In 6.3 you order in your own words and Sarvam 105B answers. A model that talks to strangers needs firmer rules than a recording.

| Promise | Kept by |
| --- | --- |
| Only a counter, a sentence and its meaning are accepted as an answer | `tests/stall-order.test.mjs` feeds it chatter, other shops and broken orders |
| His wrong sum reaches you unchanged, and the page keeps quiet until you decide | `tests/worker.test.mjs` sends a ₹30 sum for ₹20 of tea through the Worker. `check-walk.py` pays it and expects the pen |
| He is judged by what the learner hears | The amount is read from his sentence in ten languages, in words and in digits. A test rereads all 777 answers of [the study](ORDER_STUDY.md) |
| The numbers on the page are the numbers in the study | They are counted from the saved answers, and a test compares them with the text |
| It works without the live service | `check-walk.py` runs offline and gets the answers Mohan gave when I recorded him |
| Saved answers cost nothing | The Worker uses no budget for a line or a voice it already has |

My first count was wrong. It called a right sum wrong and missed three wrong ones, because it only looked at the turns where I had asked for the bill. I found that by reading every wrong sum myself.

The browser's own blue flash on a tap and its blue selection are gone since 6.2.1. One rule in the build decides that for every page.

## Words on paper in 6.2

The walk used to darken each painting so that white words could lie on it. The paintings are the best thing on the page and I was hiding them. In 6.2 nothing is darkened. Every word lies on paper, and each scroll and tap gets an answer from the thing you touched.

| Promise | Kept by |
| --- | --- |
| Every line can be read on its paper and no word lies on another | `check-screens.py` reads the real pixels on 23 screens at seven sizes. `check-walk.py` does the same at every stop, before and after each tap |
| A tap on the painting is about the part you tapped | `check-walk.py` taps the road and expects the sentence about the road |
| A glass you send back leaves the counter and the bill | The same script sends back two of twenty-one and expects ₹190 and two crossed lines |
| A line you listen to is punched, beside its own line | It taps the second line and looks for the hole there |
| The blank page lasts as long as Ravi’s silence | Both follow the clock of the recording, not a timer |
| Nothing depends on a pointer | The keyboard reaches all 59 controls on the walk. Everything a tap on the picture does also has a button |

Three things I only saw by looking. On phones the desktop navigation lay over the phone’s own after I deleted one rule too many. The kettle lost its paper on a small laptop and could not be seen against the tree. And the traveller lost half his face to a blur that was meant for the street behind him.

## The right word at the chemist in 6.1

I tested what happens to a person and an illness in translation, [2,420 answers in ten languages](CHEMIST_STUDY.md). The app had been sending a learner’s own sentences to the model that swapped illnesses. In 6.1 they go to the one that didn’t, with the speaker setting it needs, and a check reads every answer before it is spoken.

| Promise | Kept by |
| --- | --- |
| A line that names another illness or another relative is never spoken | `tests/careful-words.test.mjs` runs the check on the study’s own mistakes and on its right answers |
| The public Worker picks the model, the language and the speaker the same way | `tests/worker.test.mjs` reads the requests it would send. I also sent four sentences to the staged version before any visitor reached it |
| Our own spelling says the word | It is tested on the 220 lines already spelled by hand. Every one keeps its sounds and the letters match 92% of the time |
| The numbers on the page, in the charts and in the study are the same | They are counted from the saved answers. A test compares them with the written study |

## A street you walk down in 6.0

The home page used to end under the first lesson. Now you can keep walking. [The stops](STREET_WALK.md) each let you do something with a Sarvam product, and the credits at the end open all eleven. Mohan’s three orders play in ten languages instead of one. Every dropdown, tick and arrow is the app’s own.

| Local Pages build, phone at 1.6 Mbps, 150 ms delay and a 4x slower processor, median of five | 4.17 | 5.0 | 6.0 |
| --- | ---: | ---: | ---: |
| Street picture on the opening lesson | 3.08 s | 1.87 s | 1.96 s |
| Layout shift while it loads | 0.001 | 0.0005 | 0.0008 |

The walk, its shader and its recordings wait until the first screen has loaded and the browser is resting. Scrolling fetches them sooner.

| Chrome on a 144 Hz screen, 6.0.1 | Pointer moving | Walking the whole street | Longest frame |
| --- | ---: | ---: | ---: |
| Graphics built into the processor (Intel UHD), 1920 × 1080 | 111 frames a second | 82 | 83 ms |
| The same, 2560 × 1440 | 71 | 65 | 118 ms |
| GTX 1660 Ti, 2560 × 1440 | 145 | 129 | 49 ms |

I have not measured a phone. If the graphics are slow, if the reader asks for less motion or if data saving is on, the street uses still pictures.

### A slow computer told me I was wrong

6.0 went out with a promise that slow devices would get still pictures. Then I opened the public page on a machine with no graphics card. It drew two frames a second, and Mohan’s order took twice as long to play. The old rule counted slow frames. At that speed it needed about two minutes to count enough of them.

6.0.1 judges by the clock. That machine now gets the film before the first word is spoken. The street is also drawn in two passes, with the soft parts at half size. On built-in laptop graphics 6.0 had to shrink the picture to 1046 pixels and then gave up during the walk. 6.0.1 keeps all 1901.

### What the new checks caught

| Fault | What finds it now |
| --- | --- |
| The kettle turned white on its white sheet as soon as the street below had loaded | `check-screens.py` and `check-walk.py` read the real pixels behind every line of text and every logo, and want at least 3 to 1 |
| On a small laptop one tab lay under the language name. With large text the navigation lay on the lesson | The same scripts look for lines that lie on each other. They cover 23 screens at seven sizes, ten languages and every stop |
| A list closed the moment it opened, because the page was still finishing a scroll | `check-walk.py` picks from every list right after scrolling, at three sizes |
| A Kannada shop sign came apart and Malayalam letters sat too far apart after I had cut the fonts down | `python scripts/check-lettering.py` shapes every word with the original font and with ours. Any difference fails |
| Mohan jumped 30 pixels on phones when the film replaced the still picture | The stills are now cut from the film’s own frames |
| On phones the words beside Ravi’s pause fell on his voice, one under the other | `check-walk.py` measures them against the drawn voice, and looks for crossed words after every tap |
| “Just one”, in Punjabi, was heard as twenty-one | A recording for the bill is published only if Saaras writes down the right number |

`check-walk.py` also opens all eleven product credits, opens each stop from its link and walks the street with the keyboard alone.

In 6.1.1 the painting you are leaving is drawn at half size once it starts to blur past you. I timed the drawing alone at 1920 × 1080, 60 to 80 frames at a time, on the same built-in graphics.

| Work for one frame | 6.1 | 6.1.1 |
| --- | ---: | ---: |
| Standing at a stop | 5.9 ms | 5.1 ms |
| Between two paintings | 15.0 ms | 8.9 ms |

A 60 Hz screen allows 16.7 ms for everything on the page.

### Safari and Firefox had never seen the depth

I had only looked at the moving street in Chrome on Windows. When I opened it in WebKit, the engine inside Safari, and in Firefox, both quietly showed the plain film. One number in the shader was declared with two different precisions. Chrome on Windows forgives that. The other two refuse to link the program.

6.0.2 fixes it, and a unit test now fails if the two halves of a shader disagree. I opened the home page, the bill and every stop in both engines at 1440 and 390 pixels. Nothing scrolled sideways and no script failed. My WebKit build has no video codecs, so there I checked the still pictures and drew one painting through the lens by hand. I have not tested a real iPhone or a Mac.

## A silver street and a bill you can judge in 5.0

The most useful minute in the app was hard to reach. The opening lesson offered **Check Mohan’s bill** as one underlined link. Behind it, a learner had to compose a Hindi reply before hearing the price. [The new round](https://xibbax.github.io/GullyLingo/?scene=bill) starts with the question. One tap plays the saved order. The learner decides whether the price is right, and only then sees the bill, the cups and the word that changed them.

| Local Pages build, phone at 1.6 Mbps, 150 ms delay and a 4x slower processor, median of five | 4.17 | 5.0 |
| --- | ---: | ---: |
| Street picture on the opening lesson | 3.13 s | 1.87 s |
| Layout shift while it loads | 0.001 | 0.0005 |

These numbers come from one computer that imitates a slow phone. They are not measurements of real visitors.

### What the design promises, and what checks it

| Promise | Kept by |
| --- | --- |
| The first lesson is in the page before any script runs | It is rendered from the app’s own components when the site is packaged. A tap made early is remembered and answered |
| Every lesson starts on the same line and stands its object on the same shelf, in every state | `python scripts/check-layout.py` walks three lessons in ten languages, from 320 px to 3840 px and at 200% text |
| Changing words never moves what is around them | Alternatives share one cell. `python scripts/check-bill.py` fails if the bill or caption moves by more than a pixel |
| Every control has a name, and nothing scrolls sideways | `python scripts/check-screens.py` opens 22 screens at five sizes |
| Colours come from one file, and load order can’t change the look | `build/styles.mjs` stops the build. `tests/styles.test.mjs` proves that it does |

The checks cover the code. They say nothing about how quickly a person learns.

### Ravi’s pause

[The fare exercise](https://xibbax.github.io/GullyLingo/?scene=fare&speak=mr) now draws Ravi’s recorded voice with its real silence inside it. The gap uses the measured samples, so it is different in each of the ten languages. The rest of his sentence stays a plain line until the learner has listened past the pause.

### Pictures and film

The two glasses are an original model rendered in Blender. The fare meter and the tablet strip are lifted from the scene paintings. I tried modelling those as well, and the paintings were better.

The street loops were 720p. Large, dense screens now receive the same frames upscaled to 1440p with [Real-ESRGAN](https://github.com/xinntao/Real-ESRGAN), and phones get 1080 pixels across. They are upscaled copies, so no new detail was filmed. Every loop keeps its frame count. If a device drops more than 12% of frames over three seconds, the page returns to the smaller loop. The silver grade keeps true luminance, because the brighter mixes I compared also lightened everyone’s skin.

## Taking the first turn in 4.17

On the earlier [chai lesson](https://xibbax.github.io/GullyLingo/?scene=chai&speak=hi), I could play the order, the sugar request and the bill question in sequence. The counter still said **Turn 1 of 3**. Pressing the same reply button after the third preview sent the bill question while Mohan was asking what to serve.

**Play example** now lets you listen ahead. **All 3 lines** shows when to use each phrase. If you preview the bill, the primary button becomes **Back to turn 1**. Only **Use this reply** takes the turn with the printed line. The saved phrase check works on the device even with live coaching available.

Run `python scripts/check-first-turn.py` after `npm run site` with Python Playwright and Chromium installed. [The browser test](../scripts/check-first-turn.py) plays all three recordings at 390 pixels and returns during playback using the keyboard at 320 pixels. It checks the caption, the exact reply, the saved check and focus on the next prompt. It blocks external requests and fails on a POST.

In a separate local run I simulated an available coach and completed all three turns using the examples at three screen sizes. Each session made one readiness request and zero coaching requests. A typed version of the same phrase did reach the grading and dialogue routes. The test intercepted both requests before transmission. These checks establish which code ran. They cannot tell us how many new learners will finish a conversation.

### Saving while the first picture loads

I could still lose the auto stand picture on a quick save, even after the service worker took control. The browser had yet to report which picture it chose. The [offline check](../scripts/check-offline.py) holds the opening picture until a voice request starts, saves Hindi, goes offline and switches to the auto stand. It reproduced the blank scene on the earlier build. The recording downloads now run alongside a wait for the picture, with the same six-second limit for artwork. The test decodes the saved picture after the switch.

## First offline visit in 4.15.1

A saved pack played the driver’s voice offline but could leave his auto stand blank. The first service worker had signalled readiness before taking control of the page. A quick save in that interval skipped the other scenes’ pictures.

The picture request now waits for the worker to take control within the existing six-second limit. The recordings still save if the artwork fails. The [browser check](../scripts/check-offline.py) now decodes the driver’s poster after switching offline from Hindi and after reopening the Tamil listening exercise. Both paths failed on the 4.15 build and passed with the fix.

## Listening through the pause in 4.15

In the [fourth Pune question](https://xibbax.github.io/GullyLingo/?scene=pocket&city=pune&practice=listen), Ravi pauses before asking for ₹20 extra. In 4.14 an automated browser could choose the right meaning 253 ms into the line, before the second phrase began at about 1,565 ms. That tap cut off the rest of his voice.

Now the choices appear when the prompt ends or when the learner chooses **Read prompt**. Stopping, hiding the tab or interrupting the first playback leaves the question open. After a complete play, the learner can replay as often as needed. Skipping still adds the item to review.

### Keeping the saved language

In a fresh browser, save Hindi from the opening lesson, disconnect and switch to Auto. Previously, that opened an unsaved Kannada line. Another path kept all 41 Chennai clips on disk but dropped the Kannada practice option when reopening Pocket online.

| Automated check on the local Pages build | 4.14 | 4.15 |
| --- | ---: | ---: |
| Expected language, controls or playback at each step | 22/30 | 30/30 |
| Offline plays that advanced | 6/12 | 12/12 |

The playback observations are part of the same five journeys. In four more checks, the browser delayed looking up the saved Kannada replies. Choosing Marathi hints, changing city and leaving Pocket each took priority. When left alone, Pocket restored Chennai with all 41 clips. The tests used isolated Chromium profiles with external API calls blocked.

To reproduce the key cases, run `python scripts/check-offline.py` after [building the Pages site](../README.md). This optional check needs Python, Playwright and its Chromium browser installed separately. It serves `dist-site` on loopback and uses fresh, muted browser contexts. It checks the Hindi scene switch, a saved pair, an explicit English link and listening versus reading. No account or API key is needed.

## A second tap should stop the clip in 4.13

On the [opening screen](https://xibbax.github.io/GullyLingo/), I delayed the saved audio at 1366 × 768. With 4.12 a second tap near the lower edge of **Hear reply** sent the answer. Adding a loading message had moved **Reply to Mohan** under the same point. Choosing a different reply could also leave the original voice playing.

I held the recording back and replayed the same taps. In 4.13 the control keeps its position, says **Cancel** while loading and stops on a second tap. Selecting another phrase cancels the previous audio, including a response that arrives late. The local checks covered 11 cases, including narrow screens, 200% text, the vendor’s line and the outcome screen.

[First look](https://xibbax.github.io/GullyLingo/first-look/) is a separate, optional screen recording page for adult volunteers. It only loads the practice frame after permission, verification of the selected tab and a successful crop to the app. If the browser cannot do that, it offers manual instructions. Opening the normal lesson never requests screen access. A volunteer reviews a silent preview and decides whether to save and send a copy. The recorder has no upload endpoint.

The [automated privacy checks](../tests/first-look.test.mjs) use simulated media APIs. They cover consent, rejected sources, interruptions and clearing the preview. They cannot establish native screen-picker behaviour or what a person would do on their first visit.

## Clarifying the tea order in 4.12

I tested [the spoken replies](https://xibbax.github.io/GullyLingo/?scene=agent&tea=both) on the local build. After an unclear reply, listening to an example kept the learner’s exact draft. At 390 pixels, a second tap at the same position once selected a reply when the label changed from play to stop. Separate columns now keep the button bounds fixed. I replayed the same two taps and confirmed the order stayed open and the audio stopped.

The controls also stayed in place at 320 pixels and with text enlarged to 200%. A simulated audio failure left the written alternative available and put the error beside that example. The seven browser cases observed no write requests or microphone use. [The written reply evaluation](TEA_REPLIES.md) is a separate offline test.

## Comparing two fares in 4.11

In [Compare two fares](https://xibbax.github.io/GullyLingo/?scene=turn&check=offers&speak=mr), I checked both starting readings and both ways of ordering the recordings on the local build. I checked all ten scripts and moved the meter through seven prices in each. At ₹130, the two offers cost ₹150. At ₹120 and ₹140 the cheaper offer changes. The first answer stays visible.

An interrupted or hidden recording left the listening check unfinished. **Read both** still worked when the server returned an error. I installed Pune with Hindi hints, closed Chromium and reopened it offline. Both offers played from the saved pack and the Hindi explanations worked. [Run the price and recording tests](../tests/fare-offers.test.mjs) with `node --test tests/fare-offers.test.mjs`.

## Recording and replay in 4.10

- [4.10](https://github.com/xIBBAx/GullyLingo/commit/b036255cf712f31f9a4d0550b19fd26b73f254a8) added optional recording to [the reply exercise](https://xibbax.github.io/GullyLingo/?scene=turn&speak=mr). All 298 local tests passed. The clean checkout ran 297 because one test needs the restored audio collection. All 595 build files matched. The 33 files checked on the published site matched the release.
- On the published site I fed synthetic lesson audio into Chromium’s simulated microphone in Marathi at 390 pixels and Tamil at 320 pixels. The browser waited for **Record my reply** before asking for microphone access. In each language I played the same take twice, once during the pause and once after the price. I checked erasing, cancelling and keyboard focus. Both test tracks ended in each run and I observed no write requests. These checks used no personal microphone or human speaker.
- I saved Pune with Hindi hints from the published site, restarted Chromium offline and played both timings, a reply at a point I chose and the speaking cue. The saved pack kept its 41 recordings. I also checked [the Gujarati listening film](https://xibbax.github.io/GullyLingo/watch/aapo/) at 320, 390 and 1,440 pixels. None of those pages fetched the movie before play.

## Your Voice film on a local build

[Your Voice](https://xibbax.github.io/GullyLingo/watch/reply/) shows the 4.10 recording controls in 45 seconds. A simulated microphone supplies one synthetic Marathi reply. Listen for the ₹20 extra during the replay at 24.750 seconds and again at 32.292 seconds. [Your Turn](https://xibbax.github.io/GullyLingo/watch/turn/) uses the built-in reply and an automated tap.

I checked the new film page locally in Chromium at 320, 390 and 1,440 pixels. All six chapter links opened paused and the keyboard controls played each passage. The English and Marathi tracks each displayed the expected 20 cues. The transcript and self-check worked with scripts disabled. Two-line captions can cover part of the decorative heading on a small screen. The price and simulated microphone notice stayed visible. The Marathi instructions have not had an independent language review.

## Captioned orders and replay timing

- [4.7](https://github.com/xIBBAx/GullyLingo/commit/0a4c01d39719e1b14fcf8049924c22c4362021c0) added the two vertical films and [a grade report](AGENT_COVERAGE.md). All 251 local tests passed. The clean build matched all 584 files. I compared 107 files with the deployed site and tested both films at three widths. All ten chapter controls played the requested passage. English and Hindi each had 16 cues for the orders. English and Marathi each had 18 for the fare. Opening the pages did not load either movie before play.
- In the next local build, I saved Pune with Hindi hints, closed Chromium, reopened the same profile without a network and played the comparison, my marked reply and the speaking cue from the 41-clip pack. There were no write requests. All 70 independent [sample comparisons](TURN_CUTOFF.md) passed. The tests also cover native playback interruption, blocked audio, a retry and the written alternative. These are browser and recording checks, with no assessment of a learner’s pronunciation.

## Two-cup orders and the fare in 4.5 and 4.6

- [4.5](https://github.com/xIBBAx/GullyLingo/commit/afd861299bf8a9ff3d4f1b9499d18973b6f734d5) added two more reviewed simulations and a [printable worksheet](https://xibbax.github.io/GullyLingo/mohan/). All 223 local tests passed, including 68 order and agent tests. After an offline restart I played each customer and vendor line in the three cases and the suggested reply. I also tested replacing the learner’s line with a synthetic microphone input. The browser released all six test tracks and sent no recordings to the server.
- [4.6](https://github.com/xIBBAx/GullyLingo/commit/7b03d062825f8557f8617a48dc1e1122a0c3f669) added the [fare exercise](INTERNAL_PAUSES.md). At 320 pixels wide the practice cue and retry message could be out of view. The fix passed 120 keyboard focus checks. I checked the live app at 320, 390 and 1,440 pixels. All 233 local tests passed. The independent build matched all 574 files, and the 97 files sampled from the live site matched the release.

## Listening and offline scenes in 4.4

- [One small tea](VOICE_ORDER.md) uses the same two files in both directions. An independent render checks their original and adjusted PCM bytes, restores the original join and compares the two cue times with the browser mixer. Across 600 joins, the same 30 exceed 350 ms at −44, −40 and −36 dBFS.
- The [listening exercise](https://xibbax.github.io/GullyLingo/?scene=pause) has 12 possible schedules. I verified the 12 source recordings, four shared transcripts, all 96 A/B renders and 288 speech spans. Reading without sound finished the exercise with zero WAV requests at 11 browser sizes, from 280 to 1,440 pixels wide. The choices last until you leave or restart.
- [Tea in Pune](https://xibbax.github.io/GullyLingo/watch/pune/) has five chapters and three caption tracks of 17 cues each. I tested the chapter buttons by keyboard and touch, plus all five direct links. On Chromium playback and the transcript also worked with JavaScript off. Opening a chapter link did not fetch the movie before play.
- A 4.3 tab could turn blank after a release if the learner had never opened Pocket. The new service worker keeps one generation of older deferred scripts and styles for such tabs. In an isolated 4.3 upgrade I opened Pocket and Voice Lab offline after activation. Blocking a new CSS file during install left the older release playable. In separate tests with the worker disabled, a missing panel offered a manual reload in Chromium, Firefox and WebKit.
- I interrupted an upgrade from 12 to 35 saved recordings. The old six exchanges stayed playable and resuming fetched just the missing audio. An 18-clip bilingual pack added 23 files to reach 41. A same-length file with a changed sample failed verification. Retrying fetched only that recording. [The client inventory](../src/lesson-integrity.json) covers all 360 original WAVs. Browser storage and Web Crypto are required to save a verified pack.

- In ten clean Chromium profiles I checked all ten city packs. Across the three scenes the browser decoded the expected WAV for 900 manual actions and 150 automatic transitions. Three equal-length cache substitutions were refused and repaired with one download each. A separate new-process offline test replayed Chennai in Kannada and Tamil and Pune in Hindi and Marathi after clearing the ordinary HTTP cache. These checks used local files and browser playback events. They cannot evaluate accents or the physical audio output of a phone.

## Bilingual practice in 4.3

- I paired each [Pocket request](PRACTICE_TIMING.md#start-in-a-language-you-know) with the same scene and turn in the other nine languages. All 540 pairs passed the three audio timing checks. The 360 original files kept their hashes. These are mechanical checks. Native speakers may prefer other words.
- I interrupted one Kannada reply on a saved Chennai pack. Twelve Tamil clips and five Kannada replies still worked. Reconnecting requested the one missing recording. I reopened the exercise offline and compared the mixed waveform with the two original files and their two-second pause.
- In a local upgrade test with Street practice open, the new service worker sometimes requested all six saved practice recordings during activation. Waiting for the cache copy cut the extra requests from six to zero in WebKit WPE and Firefox. I verified the hashes and played the conversation with the server disconnected.
- In Chromium I repeated a tap on **Stop audio** as a long reply appeared at 320 and 390 pixels wide. The tap stopped playback and left the answer ungraded. Scrolling away during playback also held the new reading position. I checked the multilingual layout at ten viewport sizes and used the keyboard to reach long answers with enlarged text spacing.
- At 320 and 390 pixels I checked focus on 72 combinations of scene, language and viewport. With ordinary and increased text spacing the 1,440 keyboard actions kept the selected option visible. A separate 60 native and Roman submissions used simulated online status. All matched the selected hint locally, with no grading request.
- I replayed earlier turns after finishing a scene. The speaker and caption now follow the sound, including the two delivery styles. At the pharmacy I tested a simulated older response that still contained vendor audio. The app ignored it and played the recorded question instead.
- The [phrase tests](../tests/phrase-boundaries.test.mjs) cover unspaced commas in native and Roman text. They also reject number changes such as typing 1.00 for 100. Exact matches for a selected hint count as meaning only. At the pharmacy, the second listening check now replays the learner’s question. The [mocked Worker](../tests/worker.test.mjs) checks that a passing response to that turn cannot trigger a spoken instruction.

These tests used browser engines in a controlled environment. They do not cover physical handset audio, every OS or a live screen reader.

## Local browser checks for 4.2

- The [order exercise](STREET_PRACTICE.md#take-the-customers-part) plays four separately voiced excerpts. I tested recording with a synthetic microphone in Chromium. I decoded a tone sequence in the new line and checked that only the second passage used it. The other three passages used Mohan’s saved files.
- I tested denied permission, a late grant after cancellation, a missing audio file, a hidden tab, page exit and deleting a take during playback. The tests looked for stopped tracks, revoked temporary URLs and no outgoing recording requests. [Recorder tests](../tests/local-take.test.mjs) include the eight-second recording limit and a timeout if the encoder fails to finish.
- At widths of 320, 390 and 1,280 pixels I checked Meera’s [guided counter](STREET_PRACTICE.md#ask-meera-for-a-bill) in ten languages. All 90 replies to a shortcut, a Roman input or an English input stayed visible. The first reply and the next replies appeared under the same conversation log in Chromium’s accessibility tree. Speech on a physical screen reader remains untested.
- In isolated browser storage I closed the local server and opened ten offline pages through the installed service worker. Meera’s receipt and referral text worked without a connection. The [server and Worker tests](../tests/counter-dialogue.test.mjs) also check that this route skips dialogue and speech generation.

## Production 4.1

[Source e636af4](https://github.com/xIBBAx/GullyLingo/commit/e636af4118463aac588a848516271c50cdf77320) · [Pages 6d90e2a](https://github.com/xIBBAx/GullyLingo/commit/6d90e2a008ddd883b4b38ee5adc09e669996f72e) · [Deployment](https://github.com/xIBBAx/GullyLingo/actions/runs/52006785241)

- Interrupted the fifth Chennai clip, resumed with eight downloads left and compared all 47 cached files to the published release. The home and Pocket shortcuts both restored Tamil with Kannada hints. All six prompts played offline at each of three widths and four distinct missed or marked items returned for review.
- Checked the [paired speech explorer](LISTENING_STUDY.md#does-the-mixed-line-score-higher) across 60 language, recogniser and display combinations. The JSON and Markdown downloads matched across 320, 390 and 1,440 pixels.
- Compared the [film](https://xibbax.github.io/GullyLingo/watch/) download and all 69 caption cues with the release. The three subtitle files, chapters, four exercise destinations and the transcript with JavaScript disabled worked. The browser checks covered ten viewport sizes.

## Production 4.0

[Source a4402db](https://github.com/xIBBAx/GullyLingo/commit/a4402db8eee5e5f77946170766127c954ffa3117) · [Pages d1c2b23](https://github.com/xIBBAx/GullyLingo/commit/d1c2b23f0798184b0eeb66b591474681204a9303) · [Deployment](https://github.com/xIBBAx/GullyLingo/actions/runs/51998007033)

The public checks below used the 27 December release in Mumbai. The same runs appear under 26 December in UTC. They cover version 4.0. The later **Listen first** exercise and paired score controls have separate [practice](PRACTICE_TIMING.md#listen-first) and [study](LISTENING_STUDY.md#does-the-mixed-line-score-higher) checks.

### On the public site

- Compared 72 served files with the release build. All 72 matched byte for byte.
- Saved [Chennai](https://xibbax.github.io/GullyLingo/?scene=pocket&city=chennai&hints=kn) in Tamil with Kannada hints. A fresh offline launch reopened the right city and hint language. Twelve audio files and eight posters matched the release. The round covered six exchanges and repeated the two replies marked for review.
- Checked the audio prepared for all 60 [Pocket exchanges](PRACTICE_TIMING.md) at 0.35, 2 and 5 seconds. All 180 mixes matched. Twelve played to the end. The test stopped the other 168 after checking the audio in memory. This test used a simulated service status and sent no microphone input.
- Started playback 56 times across the 44 [study recordings](LISTENING_STUDY.md), including replays with shorter pauses. Four played to the end. Eight automated axe checks on timing and transcript views reported no violations.
- Verified the [one-minute film](https://xibbax.github.io/GullyLingo/watch/) at 0, [22](https://xibbax.github.io/GullyLingo/watch/?t=22) and [38 seconds](https://xibbax.github.io/GullyLingo/watch/?t=38). Checked the English, Hindi and Kannada caption tracks, the transcript, the download and the page without JavaScript.

### Before publication

A clean build from the release source passed 111 tests, type checking, the app and Worker builds and `npm run site:public`. All 551 files matched the prepared site. The comparison used Node.js 26.15.1.

A separate Chromium run against the local release candidate covered 212 views at ten window sizes, including 320 × 640 and 667 × 375. It exercised the guided conversation, tea correction, navigation and keyboard controls. All 301 assertions passed. The 40 automated axe checks reported no violations. These checks used a simulated offline service status. They do not test the availability of the live speech service.

## Production 3.2

[Source 1493946](https://github.com/xIBBAx/GullyLingo/commit/1493946b90e37f182bcd29faf527e56bccb46dc4) · [Pages 12c9667](https://github.com/xIBBAx/GullyLingo/commit/12c96676c276544dc3c42128f73a639ecab1b7fa) · [Deployment](https://github.com/xIBBAx/GullyLingo/actions/runs/51915028258)

- Walked through 52 browser states on desktop, tablet and phone. Ran 26 automated axe checks across those states. No reported violations or horizontal page overflow in the checked states.
- On the production Worker, the guided chai exercise accepted speech from a simulated Chromium microphone and returned only the tea order. The scanner extracted five item prices from a test menu. Entering ₹१० completed the ₹10 order.
- Saved the six city packs online, then exercised both sides of all 36 exchanges offline. All 72 recordings decoded. The city cover art remained available in landscape and portrait. The 18 video files and the full audio library stay outside the initial offline download.
- Checked Escape in dialogs and used browser touch emulation. These results still need follow-up with people using screen readers, real microphones and slower devices.

## Homepage loading

The only URL measured was the production homepage. The [eight earlier runs](lighthouse-3.2.json) and [six 4.0 runs](lighthouse-4.0.json) retain UTC times, screen emulation and throttling parameters from Lighthouse 13.9.1. Scores are out of 100. LCP is the time until the largest visible content appears. TBT is total blocking time, and CLS measures unexpected layout movement.

| Version and profile | Runs | Performance | Accessibility | Best practices | SEO | LCP | TBT | CLS | Bytes |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 3.1 mobile | 1 | 75 | 93 | 100 | 100 | 5.801 s | 212 ms | 0.0019 | 1,568,823 |
| 3.2 mobile | 3 | 98 | 100 | 100 | 100 | 1.661 s | 162 ms | 0.0008 | 999,601 |
| 4.0 mobile | 3 | 99 | 100 | 100 | 100 | 1.744 s | 87 ms | 0.0009 | 1,025,471 |
| 3.1 desktop | 1 | 92 | 93 | 100 | 100 | 0.799 s | 0 ms | 0.1722 | 3,292,277 |
| 3.2 desktop | 3 | 100 | 100 | 100 | 100 | 0.612 s | 1 ms | 0 | 2,640,244 |
| 4.0 desktop | 3 | 100 | 100 | 100 | 100 | 0.655 s | 0 ms | 0.0002 | 2,666,172 |

Each 3.2 and 4.0 value is the median of the three readings in its column. Mobile performance ranged from 90 to 99 in 3.2 and from 94 to 100 in 4.0. Median mobile blocking time fell by 75 ms while the largest content appeared 83 ms later. Version 3.1 has one reading per profile. These simulated results cannot establish real-user performance, accessibility certification or search ranking.

To repeat a run against the build currently served, use Lighthouse with a clean Chrome profile. Append `--preset=desktop` for desktop. Check the deployed revision first.

~~~sh
npx lighthouse@13.9.1 https://xibbax.github.io/GullyLingo/ --chrome-flags="--headless=new --disable-extensions --mute-audio" --only-categories=performance,accessibility,best-practices,seo --output=json --output-path=./home.json
~~~

## Check the study on a clone

Run `npm ci`, `npm run typecheck`, `npm test`, `npm run check:study`, `npm run build` and `npm start`. The checks and included example audio work without a Sarvam account. The [listening study](LISTENING_STUDY.md) explains the 44 original samples and four separate replies.
