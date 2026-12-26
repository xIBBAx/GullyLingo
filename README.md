# GullyLingo

[Play in your browser](https://xibbax.github.io/GullyLingo/) · [Watch the one-minute film](https://xibbax.github.io/GullyLingo/watch/) · [Read the study](https://xibbax.github.io/GullyLingo/?scene=report)

You know how to ask for tea. Can you change two cups to one, keep the sugar low and catch the price when the vendor answers?

I’m [Ibrahim Sultan](https://ibrahimsultan.com/). I built GullyLingo for the Beta Testers track of the Sarvam Year-End Hackathon 2026. It lets people rehearse the next thirty seconds of a conversation before they need it. Hear a line slowly and at street speed, try a reply, then see what the other person understood. No account or microphone is required for the guided rounds. A useful answer in another language can move the conversation forward. An offline meaning match invites you to try the local line and makes no claim about pronunciation.

![Mohan at the Mumbai chai stall with a Hindi practice line](public/share.png)

The [one-minute film](https://xibbax.github.io/GullyLingo/watch/) has English, Hindi and Kannada captions and a transcript. Jump to [the change of order](https://xibbax.github.io/GullyLingo/watch/?t=0), [two versions of the same exchange](https://xibbax.github.io/GullyLingo/watch/?t=22) or [the offline exercise](https://xibbax.github.io/GullyLingo/watch/?t=38). [Project page](https://ibrahimsultan.com/projects/gullylingo) · [Earlier 28-second game tour](https://x.com/Ibrahimsultan__/status/2136692497296613812)

## Try it in one minute

[Start a two-second challenge](https://xibbax.github.io/GullyLingo/?scene=pocket&city=mumbai&practice=recall). Press **Play exchange**. Ask for one cutting chai before the example appears. Want more time? Pick **5 seconds** or **Until I’m ready**. Mark the lines you want to revisit. The round works without a microphone.

1. [Correct a tea order in Hindi](https://xibbax.github.io/GullyLingo/?scene=agent&speak=hi). Listen to Mohan. Reply `ek hi`, then `cheeni kam`. Check how many teas he counts, how much sugar he adds and what he charges. The exercise comes from an actual **Sarvam Voice Agents** simulation.
2. On the same screen, choose **Chennai**. Rehearse the correction in Tamil, then use **Sarvam Cowork** to plan your own errand. Listen to the original Hindi line and the completed Tamil **Content Studio** dub.
3. [Ask for the meter in Kannada](https://xibbax.github.io/GullyLingo/?scene=auto&speak=kn&hints=en). Decline ₹150 and confirm the destination. Try a wrong reply and recover.
4. [Open Voice Lab](https://xibbax.github.io/GullyLingo/?scene=lab) to compare speech delivery, or [save a Pocket pack](https://xibbax.github.io/GullyLingo/?scene=pocket) before losing signal.

[Check Mohan’s simulation](docs/STREET_PRACTICE.md#sarvam-voice-agents) · [Listen to the study](docs/LISTENING_STUDY.md) · [44-clip study data](src/field-study.json) · [Speech measurements](BENCHMARK.md) · [Cinematic plates](docs/VIDEO_PLATES_WORKFLOW.md)

## What works where

- **Three scenes** cover a [Mumbai chai stall](https://xibbax.github.io/GullyLingo/), [Bengaluru auto stand](https://xibbax.github.io/GullyLingo/?scene=auto&speak=kn) and [fictional pharmacy](https://xibbax.github.io/GullyLingo/?scene=pharmacy). They are speaking exercises. Prices and prescriptions are fictional. Ask a qualified professional for medical advice.
- **Ten spoken languages** are Hindi, Marathi, Tamil, Kannada, Telugu, Malayalam, Bengali, Gujarati, Punjabi and Odia. Choose hints independently. Native script, Romanized lines and English meanings support different reading levels.
- **Online** features include microphone feedback, open-ended vendor dialogue, custom speech, uploaded menus and new city drills. Audio, text or an uploaded board is sent to the Worker and relevant Sarvam services. Photos are re-encoded on the device before upload. PDF files retain their metadata. Keep private information out of both. Limits apply.
- **Offline** practice covers [ten city packs](docs/PRACTICE_TIMING.md#save-a-city-for-offline-practice), one per language. Save a city in [Pocket](https://xibbax.github.io/GullyLingo/?scene=pocket) while connected. Each pack contains six exchanges and 12 clips. Turn on **Hear both sides** to hear the prompt and reply. Open the installed app without a connection and it will look for a complete saved pack. Links to specific scenes and cities still take priority. The full 360-clip library streams on demand. Videos stay out of the offline cache.
- **Street practice** saves six audio clips (1.1 MB) when you open it or Dubbing while online, if a service worker is active and Data Saver is off. The typed order works offline once the app is installed. The free-form vendor chat needs a connection.
- **Recall** works in every saved pack. Your self-checks last for the current round. Repeat just the replies you marked for review. [How the timing works](docs/PRACTICE_TIMING.md#how-the-pause-works).
- **Speech repair** lets the learner see the exact words the coach received. If the transcriptions differ, choose one or edit it before submitting the correction. Saved-phrase checks display no invented transcript or confidence score.

[Watch a 15-second Hindi voice comparison](https://xibbax.github.io/GullyLingo/practice/voice-lab-hindi.mp4) · [Read the transcript and method](docs/VOICE_LAB_DEMO.md)

## How the eleven Sarvam products fit together

React and TypeScript render five environments from 18 desktop and mobile video plates. Static artwork and a depth-rendered fallback cover missing media. The public site uses a [Cloudflare Worker](worker/README.md) with server-side credentials, rate limits and a cache. The [local Node server](server/index.mjs) provides a development alternative.

~~~mermaid
flowchart TD
  Learner["Listen, tap, type or speak"] --> Scene["Guided scene or Voice Lab"]
  Scene -->|speech| Input["Saaras and Dictate"]
  Input --> Language["Mayura and script detection"]
  Language --> Coach["105B and Prism"]
  Coach --> Reply["Guided scene acknowledgement"]
  Scene -->|open chat| Dialogue["105B Conversations or a scene receipt"]
  Dialogue --> Speech
  Reply --> Speech["Sarvam speech synthesis"]
  Scene -->|menu| Scan["Document AI and Mayura"]
  Scene -->|errand| Drill["Cowork managed agent"]
  Scene -->|study| Study["Token Factory notes and embeddings"]
  Test["Voice Agents simulation"] -->|saved dialogue| Repair["Order correction exercise"]
  Studio["Content Studio export"] -->|Hindi and Tamil| Repair
  Scene --> Repair
  Scene --> Saved["Pocket audio in browser storage"]
~~~

| # | Sarvam Product | Real Endpoint / Model | What it powers in GullyLingo | Code |
|---:|---|---|---|---|
| 1 | **Bulbul** *(Sarvam's latest TTS model)* | `POST /text-to-speech` | Speaks vendor prompts in **Textbook** vs. **Street** prosody deliveries + learner examples across 3 scenes × 10 languages (360 verified WAVs) + live custom A/B bench | [server/sarvam.mjs](server/sarvam.mjs), [worker/index.mjs](worker/index.mjs) |
| 2 | **Saaras** | `POST /speech-to-text` (`saaras:v4`) | Live learner speech transcription + 30-example Transcript-vs-Intent diagnostic | [server/sarvam.mjs](server/sarvam.mjs), [server/check-examples.mjs](server/check-examples.mjs) |
| 3 | **Sarvam 105B** | `POST /v2/chat/completions` (`sarvam-105b`) | Checks the meaning of a typed or transcribed reply. The coach sees text and does not score pronunciation. | [server/sarvam.mjs](server/sarvam.mjs), [worker/index.mjs](worker/index.mjs) |
| 4 | **Mayura / Sarvam Translate** | `POST /translate`, `/transliterate`, `/text-lid` | Independent home-language hints (`mayura:v1`), spoken Romanization guides, and automated script-mismatch detection (`Text-LID`) | [server/sarvam.mjs](server/sarvam.mjs), [server/translate.mjs](server/translate.mjs) |
| 5 | **Sarvam Prism** | `POST /v2/systemone` (`sarvam-prism`) | Model-estimated intent probabilities (`choice`), 5-level street politeness (`score`), comprehension check (`noul`), and confidence for the submitted reply | [server/sarvam.mjs](server/sarvam.mjs), [src/diagnostics.json](src/diagnostics.json) |
| 6 | **Dictate** | `POST /v2/dictate` (`dictate-v1`) | Scene-specific vocabulary supplies a second transcription for comparison | [server/sarvam.mjs](server/sarvam.mjs), [src/scenes.js](src/scenes.js) |
| 7 | **Token Factory** | `POST /v2/chat/completions` (`gemma4`), `/v2/embeddings` (`embeddinggemma-2`) | Grounded regional street etiquette notes (`gemma4`) + 768-dim cosine phrase similarity (`embeddinggemma-2`) | [server/sarvam.mjs](server/sarvam.mjs), [worker/index.mjs](worker/index.mjs) |
| 8 | **Document AI** | `POST /doc-ai/v1/job/parse` | Order from a saved menu, check a fare or practise reading prices from an uploaded board. Only the saved food menu supplies names for spoken orders. | [server/sarvam.mjs](server/sarvam.mjs), [src/components/MenuScannerModal.tsx](src/components/MenuScannerModal.tsx) |
| 9 | **Voice Agents** | Samvaad Tests API · `GET /api/evals/v1/…/test-suites/…/runs/…/test-cases/…` | Imports a completed Hindi simulation and checks the corrected bill against the actual turns before release. The browser replays reviewed excerpts. | [API client](server/voice-agent.mjs), [exercise](src/components/PracticeDesk.tsx), [evidence](docs/STREET_PRACTICE.md) |
| 10 | **Content Studio** | Dubbing jobs, audio export | Play the original Hindi invitation and the completed Tamil audio side by side. | [Dubbing client](server/sarvam.mjs), [export](public/practice/chai-dub-ta.wav) |
| 11 | **Cowork** | Managed Agents conversations and streamed responses | A deployed agent turns a city, language and errand into three spoken steps. Chennai and Bengaluru examples are included. | [Live route](worker/index.mjs), [practice](src/components/CityPractice.tsx) |

## What the speech study changed

[Hear the same reply arrive 1.25 seconds sooner](https://xibbax.github.io/GullyLingo/?scene=report&listen=hi-p100-t65). Choose **Play original**, then **Shorter pause**. The second replay keeps every sample between the first and last active windows, including internal pauses. Only a long quiet edge changes. The reply is identical.

[Listen to the Bengali recording](https://xibbax.github.io/GullyLingo/?scene=report&listen=bn-codemix) before reading what the recognisers returned. All 44 synthetic recordings are available on demand. You can [verify the original WAVs](docs/LISTENING_STUDY.md#reproduce-the-check) without a key.

- **Timing.** Twenty longer prompts averaged 4.0% padding around the active speech span. The six short Hindi takes ranged from 10.9% to 58.3%. One 2,378 ms clip contained only 992 ms between the first and last active windows. The app separates duration from this speech span.
- **In the app.** I checked another 360 lesson recordings. Across the 60 Pocket exchanges, the gap between voices ranged from 84 to 1,412 ms. The [recall exercise](https://xibbax.github.io/GullyLingo/?scene=pocket&city=hyderabad&practice=recall) lets learners set the pause. [180 replay checks](docs/lesson-timing.json) verify that the speech stays intact.
- **Code-switching.** In ten paired examples, average Prism understanding scores after Saaras were 82.7% for mixed-language phrases and 81.1% for native script. These are model scores on synthetic samples. They do not measure human comprehension.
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
| Open vendor dialogue (`sarvam-105b-conversations`) | `103–177 ms` |
| Document AI (`/doc-ai/v1/job/parse`, submit + poll + results) | `2,517–2,593 ms` |
| Cowork / Managed Agents (`sarvamclaw /v1/responses`, 3-step Bengaluru Kannada drill) | `~4,000 ms` (cached: `1 ms`) |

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

Open **[http://127.0.0.1:4173/](http://127.0.0.1:4173/)**. Without credentials you can tap through guided practice, hear all 44 study recordings, play the Hindi and Tamil exercise and use both saved drills. The full scene library is hosted in the [public release](https://xibbax.github.io/GullyLingo/).

For live calls, add the appropriate credentials to the ignored file `.private/.env.local` or set `SARVAM_ENV_FILE` to its absolute path. Restart `npm start`. Use your own deployed Cowork agent ID if you want custom drills. The included Voice Agents test and Content Studio export require no live key.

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

## Verification and release

For local development, `npm test`, `npm run typecheck` and `npm run build` need no paid calls. The release commands below have different prerequisites. The local release command `npm run site` expects the 360 render files in `.private/release-audio/`. Generating missing audio or study material with `npm run voices` or `npm run field-study` uses your Sarvam account and may consume credits.

~~~sh
npm test            # Runs all local automated unit, server & Cloudflare Worker tests (0 paid calls)
npm run check:study # Checks the 44 synthetic study clips and four saved replies offline
npm run check:pocket # Checks 360 files and 180 timed replays in a built dist-site directory
npm run benchmark   # Prints PCM clip duration & -40 dBFS active span for local Hindi clips
npm run field-study # Private collection with your own keys. May use credits.
npm run build       # Builds the Node server frontend bundle (dist/)
npm run build:worker # Bundles the zero-dependency Cloudflare Worker proxy (dist-worker/worker.mjs)
npm run site        # Builds the zero-key GitHub Pages release (dist-site/) with all 360 verified WAVs
~~~

## Craft and accessibility

The cinema views use Newsreader and Atkinson Hyperlegible Next. Keyboard controls, text alternatives, native dialogs, motion controls and microphone-free practice support different ways to play. Artwork and videos use the [documented production workflow](docs/VIDEO_PLATES_WORKFLOW.md). Third-party notices cover [Newsreader](licenses/Newsreader-OFL.txt), [Atkinson Hyperlegible Next](licenses/AtkinsonHyperlegibleNext-OFL.txt), [PixiJS](licenses/PixiJS-MIT.txt), [React](licenses/React-MIT.txt) and [GSAP](https://gsap.com/standard-license/).

Built solo with AI coding assistance by **[Ibrahim Sultan](https://ibrahimsultan.com/)** · [GitHub](https://github.com/xIBBAx) · [LinkedIn](https://www.linkedin.com/in/-ibrahim-sultan/) · [X](https://x.com/Ibrahimsultan__)
